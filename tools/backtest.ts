// Would the rain rule have kept laundry dry? Compares a year of forecasts with
// what four Philippine airports reported. Run: npm run backtest
//   same day:  the newest forecast before each hour, with its rain chance
//   day ahead: the forecast from 24 hours earlier; rain chances aren't archived
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MODELS, rainRisk, type Risk } from '../src/weather.ts';

const DIR = new URL('./cache/', import.meta.url).pathname;
const [FROM, TO] = ['2025-12-15', '2026-12-20'];
const AIRPORTS = { RPLL: ['Manila', 14.5069, 121.0042], RPVM: ['Cebu', 10.3083, 123.9784], RPMD: ['Davao', 7.1255, 125.6458], RPLC: ['Clark', 15.1667, 120.5667] } as const;
mkdirSync(DIR, { recursive: true });

async function cached(file: string, url: string): Promise<string> {
  if (!existsSync(DIR + file)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    writeFileSync(DIR + file, await r.text());
  }
  return readFileSync(DIR + file, 'utf8');
}

const H = 3600_000;
type Row = { half: number; place: string; rule: Risk; wet: boolean };
const rows: Record<'same day' | 'day ahead', Row[]> = { 'same day': [], 'day ahead': [] };

for (const [id, [place, lat, lon]] of Object.entries(AIRPORTS)) {
  const base = `latitude=${lat}&longitude=${lon}&models=best_match,${MODELS.join(',')}&timezone=UTC&start_date=${FROM}&end_date=${TO}`;
  const same = await cached(`hf_${id}.json`, `https://historical-forecast-api.open-meteo.com/v1/forecast?${base}&hourly=precipitation,precipitation_probability`);
  const ahead = await cached(`fc_${id}.json`, `https://previous-runs-api.open-meteo.com/v1/forecast?${base}&hourly=precipitation_previous_day1,precipitation_probability_previous_day1`);
  const [y1, m1, d1] = FROM.split('-'); const [y2, m2, d2] = TO.split('-');
  const csv = await cached(`ob_${id}.csv`, `https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=${id}&data=wxcodes&year1=${y1}&month1=${m1}&day1=${d1}&year2=${y2}&month2=${m2}&day2=${Number(d2) + 1}&tz=Etc/UTC&format=onlycomma&report_type=3&report_type=4`);
  // Reports in (h-1, h] describe the hour ending at h, as the forecasts do.
  const seen = new Map<number, boolean>();
  for (const line of csv.trim().split('\n').slice(1)) {
    const [, when, codes = ''] = line.split(',');
    const end = Math.ceil(Date.parse(when!.replace(' ', 'T') + ':00Z') / H) * H;
    seen.set(end, (seen.get(end) ?? false) || (/RA|DZ/.test(codes) && !codes.includes('VC')));
  }
  for (const [name, text, suffix] of [['same day', same, ''], ['day ahead', ahead, '_previous_day1']] as const) {
    const h = JSON.parse(text).hourly;
    const risk = new Map<number, Risk>();
    h.time.forEach((t: string, i: number) => {
      const models = MODELS.map((m) => h[`precipitation${suffix}_${m}`][i]);
      if (models.filter((m) => m !== null).length >= 3) risk.set(Date.parse(t + ':00Z'), rainRisk(h[`precipitation_probability${suffix}_best_match`][i], models));
    });
    for (const t of risk.keys()) {
      if (![8, 10, 12].includes((new Date(t).getUTCHours() + 8) % 24)) continue;
      // On the line for three hours, plus the app's one-hour margin.
      const w = [1, 2, 3, 4].map((n) => t + n * H);
      if (w.some((x) => !risk.has(x) || !seen.has(x))) continue;
      const r = w.map((x) => risk.get(x));
      rows[name].push({ half: Math.floor(t / 86400_000) % 2, place, wet: w.slice(0, 3).some((x) => seen.get(x)), rule: r.includes('rain') ? 'rain' : r.includes('chance') ? 'chance' : 'dry' });
    }
  }
}
const show = (label: string, all: Row[]) => {
  const pct = (a: number, b: number) => `${((100 * a) / Math.max(b, 1)).toFixed(1)}%`;
  const cells = (['dry', 'chance', 'rain'] as const).map((k) => {
    const x = all.filter((r) => r.rule === k);
    return `${k}: said ${pct(x.length, all.length).padStart(5)}, got wet ${pct(x.filter((r) => r.wet).length, x.length).padStart(5)}`;
  });
  console.log(`${label.padEnd(22)} n=${String(all.length).padEnd(5)} any ${pct(all.filter((r) => r.wet).length, all.length).padStart(5)} | ${cells.join(' | ')}`);
};
for (const [name, all] of Object.entries(rows)) {
  show(name, all);
  for (const half of [0, 1]) show(`  ${half ? 'odd' : 'even'} days`, all.filter((r) => r.half === half));
  for (const [p] of Object.values(AIRPORTS)) show(`  ${p}`, all.filter((r) => r.place === p));
}
