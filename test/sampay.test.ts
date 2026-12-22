import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock, decide } from '../src/decide.ts';
import { dryTime, evaporation, FABRICS } from '../src/dry.ts';
import { manilaNow, MODELS, parseForecast, rainRisk, type Hour, type Risk } from '../src/weather.ts';

const [shirts, , jeans, towels] = FABRICS as [typeof FABRICS[0], typeof FABRICS[0], typeof FABRICS[0], typeof FABRICS[0]];
const SUN = [0, 0, 0, 0, 0, 0, 60, 230, 420, 600, 720, 800, 820, 760, 640, 470, 260, 80, 0, 0, 0, 0, 0, 0];
function day(date: string, risky: Record<number, Risk> = {}, over: Partial<Hour> = {}): Hour[] {
  return SUN.map((sun, hour) => ({ date, hour, temp: 30, humidity: 65, wind: 3, sun, chance: 0, models: [0, 0, 0, 0, 0], risk: risky[hour] ?? 'dry', ...over }));
}
const A = '2026-12-22', B = '2026-12-23';
const all = (r: Risk) => Object.fromEntries(SUN.map((_, h) => [h, r]));

test('rain and sun are read from the hour they belong to', () => {
  const time = ['2026-12-22T14:00', '2026-12-22T15:00', '2026-12-22T16:00'];
  const hourly: Record<string, unknown> = { time, temperature_2m_best_match: [30, 32, 28], relative_humidity_2m_best_match: [60, 70, 80], wind_speed_10m_best_match: [2, 4, 6], shortwave_radiation_best_match: [900, 500, 100], precipitation_probability_best_match: [1, 90, 2] };
  for (const m of MODELS) hourly[`precipitation_${m}`] = [0, 5, 0];
  const [two, three] = parseForecast({ hourly });
  // Rain stamped 15:00 fell from 2 to 3 pm.
  assert.deepEqual([two!.hour, two!.risk, two!.chance, two!.sun, two!.temp], [14, 'rain', 90, 500, 31]);
  assert.deepEqual([three!.hour, three!.risk], [15, 'dry']);
});
test('missing data is dropped, never treated as dry', () => {
  const hourly: Record<string, unknown> = { time: ['2026-12-22T14:00', '2026-12-22T15:00'], temperature_2m_best_match: [30, 30], relative_humidity_2m_best_match: [60, 60], wind_speed_10m_best_match: [2, 2], shortwave_radiation_best_match: [900, 500] };
  assert.throws(() => parseForecast({ hourly }));
  assert.throws(() => parseForecast({}));
});
test('rain risk', () => {
  assert.equal(rainRisk(0, [0, 0, 0, 0, 0]), 'dry');
  assert.equal(rainRisk(10, [0.2, 0.2, 0, 0, 0]), 'dry');
  assert.equal(rainRisk(10, [0.2, 0.2, 0.2, 0, 0]), 'chance');
  assert.equal(rainRisk(60, [0, 0, 0, 0, 0]), 'chance');
  assert.equal(rainRisk(60, [1, 1, 1, 0, 0]), 'chance');
  assert.equal(rainRisk(60, [1, 1, 1, 1, 0]), 'rain');
  assert.equal(rainRisk(90, [1, 0, 0, 0, 0]), 'rain');
});
test('Philippine time on any device', () => assert.deepEqual(manilaNow(Date.UTC(2026, 11, 22, 17, 30)), { date: '2026-12-23', time: 1.5 }));
test('clock', () => assert.deepEqual([0, 9.5, 12, 12.5, 14].map(clock), ['12 am', '9:30 am', 'noon', '12:30 pm', '2 pm']));

test('shaded wet cloth in wind settles near the measured 13.3°C', () => {
  // Padfield et al: 20°C, 46% humidity, about 2 m/s, cloth settled at 13.3°C.
  const { cloth } = evaporation({ temp: 20, humidity: 46, wind: 5, sun: 0 });
  assert.ok(Math.abs(cloth - 13.3) < 2.5, `${cloth}`);
});
test('sun, wind and dry air each speed drying; fog stops it', () => {
  const base = { temp: 30, humidity: 70, wind: 3, sun: 500 }, r = evaporation(base).rate;
  assert.ok(evaporation({ ...base, sun: 800 }).rate > r);
  assert.ok(evaporation({ ...base, wind: 6, sun: 0 }).rate > evaporation({ ...base, sun: 0 }).rate);
  assert.ok(evaporation({ ...base, humidity: 50 }).rate > r);
  assert.ok(evaporation({ temp: 24, humidity: 100, wind: 2, sun: 0 }).rate < 1);
});
test('drying times are believable, and heavier cloth takes longer', () => {
  const d = day(A), t = (f: typeof shirts) => dryTime(d, 9, f)! - 9;
  console.log(FABRICS.map((f) => `${f.label} ${t(f).toFixed(1)} h`).join(', '), '| overcast shirts', (dryTime(day(A, {}, { sun: 100, humidity: 85 }), 9, shirts)! - 9).toFixed(1));
  assert.ok(t(shirts) > 0.7 && t(shirts) < 2.5);
  assert.ok(t(jeans) > t(shirts) * 1.5 && t(jeans) < 6);
  assert.ok(t(towels) > t(jeans));
});

test('clear day: yes, all day', () => assert.deepEqual(decide(day(A), A, A, 9, shirts).big, ['Yes,', 'all day.']));
test('rain at 3: yes until 2', () => {
  const a = decide(day(A, { 15: 'rain', 16: 'rain' }), A, A, 9, shirts);
  assert.deepEqual([a.big[1], a.takeInBy, a.lines[0]], ['until 2 pm.', 14, 'Good chance of rain from 3 pm.']);
});
test('jeans can fail where shirts pass', () => {
  const d = [...day(A, { 12: 'rain', 13: 'rain', 14: 'rain', 15: 'rain', 16: 'rain', 17: 'rain' }), ...day(B)];
  assert.equal(decide(d, A, A, 9, shirts).kind, 'yes');
  const j = decide(d, A, A, 9, jeans);
  assert.equal(j.kind, 'no');
  assert.match(j.lines[1], /^Tomorrow looks better/);
});
test('morning rain: wait', () => assert.equal(decide(day(A, { 9: 'rain', 10: 'rain' }), A, A, 9.2, shirts).big[1], 'until 11 am.'));
test('small chance all day: stay close', () => assert.equal(decide(day(A, all('chance')), A, A, 9, shirts).kind, 'maybe'));
test('rain all day: no', () => assert.equal(decide([...day(A, all('rain')), ...day(B, all('rain'))], A, A, 9, shirts).lines[1], 'No clearly dry day in the next day.'));
test('never says yes when it would still be wet, or rained on', () => {
  for (let mask = 0; mask < 3 ** 6; mask++) {
    const risky: Record<number, Risk> = {};
    for (let i = 0, m = mask; i < 6; i++, m = Math.floor(m / 3)) risky[7 + i * 2] = (['dry', 'chance', 'rain'] as const)[m % 3]!;
    for (const f of FABRICS) for (const now of [7.3, 10, 13.7, 16.5]) {
      const a = decide(day(A, risky), A, A, now, f);
      if (a.dryAt === null) continue;
      assert.ok(a.dryAt <= 18);
      for (let h = Math.floor(a.hangAt!); h < a.dryAt; h++) {
        assert.notEqual(risky[h], 'rain');
        if (a.kind === 'yes') assert.notEqual(risky[h], 'chance');
      }
      if (a.takeInBy !== null) assert.ok(a.takeInBy >= a.dryAt - 1e-6);
    }
  }
});
test('evening: too late, points to tomorrow', () => {
  const a = decide([...day(A), ...day(B)], A, A, 17.5, shirts);
  assert.equal(a.kind, 'late');
  assert.equal(a.lines[1], 'Tomorrow looks better, from 8 am.');
});
