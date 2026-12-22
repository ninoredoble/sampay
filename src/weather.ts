// Live forecast from Open-Meteo. Nothing here is stored on a server: the
// visitor's browser asks for the forecast each time.

export const MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'jma_seamless', 'gem_seamless'] as const;

export type Risk = 'dry' | 'chance' | 'rain';

/** One clock hour, from `hour`:00 to `hour + 1`:00, Philippine time. */
export interface Hour {
  date: string; // 2026-12-22
  hour: number;
  temp: number; // °C
  humidity: number; // %
  wind: number; // m/s at 10 m
  sun: number; // W/m² on flat ground
  chance: number | null; // % chance of rain
  models: (number | null)[]; // mm of rain from each of MODELS
  risk: Risk;
}

/**
 * How likely rain is in one hour. The limits come from tools/backtest.ts, which
 * checks them against a year of airport weather reports.
 */
export function rainRisk(chance: number | null, models: (number | null)[]): Risk {
  const known = models.filter((mm): mm is number => mm !== null);
  const share = (limit: number) => (known.length ? known.filter((mm) => mm >= limit).length / known.length : 0);
  if ((chance ?? 0) >= 85 || share(0.3) >= (chance === null ? 0.6 : 0.8)) return 'rain';
  if ((chance ?? 0) >= 50 || share(0.1) >= 0.6) return 'chance';
  return 'dry';
}

export interface Place {
  name: string;
  area: string;
  lat: number;
  lon: number;
}

export interface Forecast {
  hours: Hour[];
  fetchedAt: number;
}

type Series = Record<string, (number | null)[]> & { time?: never };

export function forecastUrl(place: Place): string {
  const q = new URLSearchParams({
    // Two decimals is about 1 km: plenty for a forecast, vague enough for a home.
    latitude: place.lat.toFixed(2),
    longitude: place.lon.toFixed(2),
    hourly:
      'temperature_2m,relative_humidity_2m,wind_speed_10m,shortwave_radiation,precipitation,precipitation_probability',
    models: ['best_match', ...MODELS].join(','),
    wind_speed_unit: 'ms',
    timezone: 'Asia/Manila',
    forecast_days: '5',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

/**
 * Open-Meteo gives rain and sun for the hour BEFORE each time stamp, and
 * temperature, humidity and wind AT the time stamp. So the hour from 2 to 3 pm
 * uses the rain stamped 3 pm and the average of the 2 pm and 3 pm temperatures.
 */
export function parseForecast(json: unknown): Hour[] {
  const hourly = (json as { hourly?: { time: string[] } }).hourly;
  if (!hourly?.time?.length) throw new Error('The forecast came back empty.');
  const s = hourly as unknown as Series;
  const best = (name: string, i: number) => s[`${name}_best_match`]?.[i] ?? null;
  const out: Hour[] = [];
  for (let i = 0; i + 1 < hourly.time.length; i++) {
    const mean = (name: string) => {
      const a = best(name, i);
      const b = best(name, i + 1);
      return a === null || b === null ? null : (a + b) / 2;
    };
    const temp = mean('temperature_2m');
    const humidity = mean('relative_humidity_2m');
    const wind = mean('wind_speed_10m');
    const sun = best('shortwave_radiation', i + 1);
    const models = MODELS.map((m) => s[`precipitation_${m}`]?.[i + 1] ?? null);
    // An hour with holes in it is left out, never filled with a guess.
    if (temp === null || humidity === null || wind === null || sun === null) continue;
    if (models.filter((m) => m !== null).length < 3) continue;
    const chance = best('precipitation_probability', i + 1);
    const time = hourly.time[i]!;
    out.push({
      date: time.slice(0, 10),
      hour: Number(time.slice(11, 13)),
      temp, humidity, wind, sun, chance, models,
      risk: rainRisk(chance, models),
    });
  }
  if (!out.length) throw new Error('The forecast came back empty.');
  return out;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!res.ok) throw new Error(`The forecast service answered ${res.status}.`);
  return res.json();
}

export async function fetchForecast(place: Place): Promise<Forecast> {
  return { hours: parseForecast(await getJson(forecastUrl(place))), fetchedAt: Date.now() };
}

export async function findTowns(text: string): Promise<Place[]> {
  const q = new URLSearchParams({ name: text.replace(/\s+city$/i, ''), count: '50', language: 'en', countryCode: 'PH' });
  const json = (await getJson(`https://geocoding-api.open-meteo.com/v1/search?${q}`)) as {
    results?: { population?: number; name: string; latitude: number; longitude: number; admin1?: string; admin2?: string; country_code?: string; feature_code?: string }[];
  };
  return (json.results ?? [])
    .filter((r) => r.country_code === 'PH' && r.feature_code?.startsWith('PPL'))
    .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))
    .slice(0, 7)
    .map((r) => ({
      // GeoNames files Valencia City, Bukidnon under the name of a district.
      name: r.name === 'NIA Valencia' ? 'Valencia City' : r.name,
      area: (r.admin2 ?? r.admin1 ?? 'Philippines').replace(/^Province of /, ''),
      lat: r.latitude, lon: r.longitude }));
}

/** The clock in the Philippines, whatever the visitor's device is set to. */
export function manilaNow(ms = Date.now()): { date: string; time: number } {
  const d = new Date(ms + 8 * 3600_000); // UTC+8 all year, no daylight saving
  return { date: d.toISOString().slice(0, 10), time: d.getUTCHours() + d.getUTCMinutes() / 60 };
}
