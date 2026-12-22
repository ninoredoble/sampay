import '@fontsource/shrikhand/latin-400.css';
import '@fontsource/schibsted-grotesk/latin-500.css';
import '@fontsource/schibsted-grotesk/latin-700.css';
import '@fontsource/schibsted-grotesk/latin-800.css';
import './style.css';
import { clock, DARK, decide, type Answer } from './decide.ts';
import { FABRICS, type Fabric } from './dry.ts';
import { drawScene, layout, type Layout, type Slot } from './scene.ts';
import { fetchForecast, findTowns, manilaNow, type Forecast, type Hour, type Place, type Risk } from './weather.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const REFRESH = 15 * 60_000;
const STALE = 60 * 60_000; // after this, an old forecast is no longer an answer

const BIG_TOWNS: Place[] = [
  { name: 'Cagayan de Oro', area: 'Misamis Oriental', lat: 8.48, lon: 124.65 },
  { name: 'Manila', area: 'Metro Manila', lat: 14.6, lon: 120.98 },
  { name: 'Quezon City', area: 'Metro Manila', lat: 14.65, lon: 121.05 },
  { name: 'Cebu City', area: 'Cebu', lat: 10.32, lon: 123.89 },
  { name: 'Davao City', area: 'Davao del Sur', lat: 7.07, lon: 125.61 },
  { name: 'Baguio', area: 'Benguet', lat: 16.42, lon: 120.6 },
];

const store = {
  get<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem('sampay.' + key) ?? 'null') as T; } catch { return null; } },
  set(key: string, v: unknown) { try { localStorage.setItem('sampay.' + key, JSON.stringify(v)); } catch { /* private mode: just don't remember */ } },
};

const saved = store.get<Place>('place');
let place: Place = saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && typeof saved.name === 'string' ? saved : BIG_TOWNS[0]!;
let fabric: Fabric = FABRICS.find((f) => f.id === store.get<string>('fabric')) ?? FABRICS[0]!;
let forecast: Forecast | null = null;
let failed = false;
let chosenDay: 'today' | 'tomorrow' | null = null;
let openHour: number | null = null;
let request = 0;
let lastTry = 0;

const nextDate = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') + 86400_000).toISOString().slice(0, 10);

/** What the page is about right now: today until late afternoon, then tomorrow. */
function view() {
  const now = manilaNow();
  const day = chosenDay ?? (now.time >= DARK - 1 ? 'tomorrow' : 'today');
  const today = day === 'today';
  return { now, day, date: today ? now.date : nextDate(now.date), at: today ? now.time : null };
}

interface Group { hours: Hour[]; from: number; to: number; slot: Slot }

function groups(stacked: boolean, wide: boolean): Group[] {
  const v = view();
  const size = stacked && !wide ? 2 : 1;
  const first = v.at === null ? 8 : Math.min(8, Math.max(6, Math.floor(v.at)));
  const out: Group[] = [];
  for (let h = size === 2 ? first - (first % 2) : first; h < DARK; h += size) {
    const hours = (forecast?.hours ?? []).filter((x) => x.date === v.date && x.hour >= h && x.hour < h + size);
    const left = v.at === null ? hours : hours.filter((x) => x.hour + 1 > v.at!);
    // Two hours can share a garment on a phone. The worse one decides.
    const risk: Risk = left.some((x) => x.risk === 'rain') ? 'rain' : left.some((x) => x.risk === 'chance') ? 'chance' : 'dry';
    const mean = (f: (x: Hour) => number) => (left.length ? left.reduce((s, x) => s + f(x), 0) / left.length : 0);
    const label = h === 12 ? 'noon' : out.length === 0 ? clock(h) : h === 13 || (size === 2 && h === 14) ? clock(h) : String(h % 12 || 12);
    out.push({ hours: left, from: h, to: h + size, slot: { label, risk, past: !left.length, sun: mean((x) => x.sun), wind: mean((x) => x.wind) } });
  }
  return out;
}

let L: Layout;
let G: Group[] = [];

function paint() {
  const app = $('app');
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const stacked = vw < 1080;
  G = groups(stacked, vw >= 640);
  L = layout(vw, vh, G.length);
  app.classList.toggle('stacked', stacked);
  app.style.height = `${L.H}px`;
  app.style.setProperty('--slope', String(stacked ? 0.17 : 0.2));

  const v = view();
  const answer: Answer | null = forecast ? decide(forecast.hours, v.date, v.now.date, v.at, fabric) : null;
  const slotAt = (t: number) => G.findIndex((g) => g.from >= t - 1e-6);
  let flag: { slot: number; text: string } | null = null;
  if (answer?.takeInBy) {
    const wet = G.findIndex((g) => g.to > answer.takeInBy! && !g.slot.past && g.slot.risk !== 'dry' && g.from >= Math.floor(answer.hangAt!));
    if (wet > 0) flag = { slot: wet, text: `Take them in by ${clock(answer.takeInBy)}` };
  }
  if (!flag && answer?.kind === 'wait') { const s = slotAt(answer.hangAt!); if (s > 0) flag = { slot: s, text: `Hang them at ${clock(answer.hangAt!)}` }; }
  const current = forecast?.hours.find((h) => h.date === v.now.date && h.hour === Math.floor(v.now.time));
  $('scene').innerHTML = drawScene(L, G.map((g) => g.slot), { flag, dogAwake: v.day === 'today' && current?.risk === 'rain' });

  // Words on the sheet
  const S = L.sheet, pad = stacked ? Math.max(30, S.w * 0.085) : 46;
  const sheet = $('sheet');
  sheet.style.cssText = `left:${S.x + pad}px;top:${S.y + (stacked ? 26 : 42)}px;width:${S.w - pad * 2}px`;
  sheet.setAttribute('aria-busy', String(!forecast && !failed));
  setText('question', `Can I hang my laundry ${v.day}?`);
  const big: [string, string] = answer ? answer.big : failed ? ['Sorry,', 'no forecast.'] : ['Looking', 'outside…'];
  setSpans('big', big);
  setSpans('lines', answer ? answer.lines : failed ? ['The weather service didn’t answer.', 'Check your internet, then try again.'] : ['Getting the latest forecast', `for ${place.name}.`]);
  $('retry').hidden = !failed || !!forecast;
  $('fabrics').hidden = !forecast;
  $('fabrics').style.display = forecast ? '' : 'none';
  for (const b of $('fabrics').children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.id === fabric.id));
  fit(S.w - pad * 2 + 6, stacked);

  // Header, days, footer
  const header = document.querySelector('header')!;
  header.style.cssText = stacked ? `left:20px;right:20px;top:20px;gap:16px` : `left:${S.x}px;top:${Math.max(16, L.line.y * 0.27)}px;gap:32px`;
  setText('town', place.name);
  $('town').setAttribute('aria-label', `${place.name}. Change town`);
  const checked = forecast ? clock(manilaNow(forecast.fetchedAt).time) : '';
  setText('when', forecast ? `Checked ${checked}` : '');
  const days = $('days');
  for (const b of days.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.day === v.day));
  $('when').style.cssText = stacked ? 'right:20px;top:78px' : `right:46px;top:${L.ground + 18}px;color:#fff`;
  (document.querySelector('footer') as HTMLElement).style.cssText = `height:${L.H - L.ground}px;padding:0 ${stacked ? 20 : S.x}px`;
  paintHours();
}

function setText(id: string, s: string) { const e = $(id); if (e.textContent !== s) e.textContent = s; }
function setSpans(id: string, parts: string[]) {
  const e = $(id);
  if (e.dataset.v === parts.join('|')) return;
  e.dataset.v = parts.join('|');
  e.replaceChildren(...parts.map((p) => Object.assign(document.createElement('span'), { textContent: p + ' ' })));
}
/** Set each line of the answer as large as the sheet allows. */
function fit(width: number, stacked: boolean) {
  const max = stacked ? [84, 60] : [136, 90];
  const q = $('question');
  q.style.cssText = 'width:max-content;font-size:20px';
  q.style.fontSize = `${Math.min(stacked ? 19 : 29, ((width - 8) / q.offsetWidth) * 20)}px`;
  [...$('big').children].forEach((el, i) => {
    const s = el as HTMLElement;
    s.style.fontSize = '100px';
    s.style.fontSize = `${Math.min(max[i]!, (width / s.offsetWidth) * 100)}px`;
  });
}

const windWord = (ms: number) => (ms < 1.5 ? 'hardly any wind' : ms < 4 ? 'light wind' : ms < 8 ? 'breezy' : 'strong wind');
function facts(g: Group): string[] {
  const n = g.hours.length;
  if (!n) return ['This hour has passed.'];
  const mean = (f: (h: Hour) => number) => g.hours.reduce((s, h) => s + f(h), 0) / n;
  const chances = g.hours.map((h) => h.chance).filter((c): c is number => c !== null);
  const wettest = g.hours.reduce((a, b) => (rainy(b) > rainy(a) ? b : a));
  return [
    `${Math.round(mean((h) => h.temp))}°C, ${Math.round(mean((h) => h.humidity))}% humidity`,
    `${windWord(mean((h) => h.wind))[0]!.toUpperCase()}${windWord(mean((h) => h.wind)).slice(1)}`,
    chances.length ? `Rain forecast: ${Math.max(...chances)}%` : 'Rain forecast: no percentage',
    `${rainy(wettest)} of ${wettest.models.filter((m) => m !== null).length} models show rain`,
  ];
}
const rainy = (h: Hour) => h.models.filter((m) => m !== null && m >= 0.1).length;
const span = (g: Group) => `${clock(g.from)} to ${clock(g.to)}`;

function paintHours() {
  const box = $('hours');
  while (box.children.length > G.length || (!forecast && box.children.length)) box.lastChild!.remove();
  if (!forecast) { $('label').hidden = true; return; }
  G.forEach((g, i) => {
    let b = box.children[i] as HTMLButtonElement | undefined;
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.addEventListener('click', () => { openHour = openHour === i ? null : i; paintHours(); });
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { openHour = i; paintHours(); } });
      b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { openHour = null; paintHours(); } });
      b.addEventListener('blur', () => { openHour = null; paintHours(); });
      box.append(b);
    }
    const s = L.slots[i]!;
    b.style.cssText = `left:${s.x - L.dx / 2}px;top:${s.y - 40}px;width:${L.dx}px;height:${40 + 145 * L.k}px`;
    b.setAttribute('aria-label', `${span(g)}. ${facts(g).join('. ')}`);
    b.setAttribute('aria-expanded', String(openHour === i));
  });
  const label = $('label');
  const g = openHour === null ? undefined : G[openHour];
  label.hidden = !g;
  if (!g) return;
  label.replaceChildren(Object.assign(document.createElement('strong'), { textContent: span(g) }), ...facts(g).map((t) => Object.assign(document.createElement('span'), { textContent: t })));
  const s = L.slots[openHour!]!;
  label.style.left = `${Math.min(L.W - 220, Math.max(12, s.x - 104))}px`;
  label.style.top = `${s.y + 150 * L.k + 4}px`;
}

async function refresh() {
  const id = ++request;
  lastTry = Date.now();
  const wanted = place;
  try {
    const f = await fetchForecast(wanted);
    if (id !== request) return;
    forecast = f;
    failed = false;
  } catch {
    if (id !== request) return;
    failed = true;
    // Keep showing a recent forecast; drop one too old to trust.
    if (forecast && Date.now() - forecast.fetchedAt > STALE) forecast = null;
  }
  paint();
}
function changePlace(p: Place) {
  place = p; store.set('place', p);
  forecast = null; failed = false; openHour = null;
  $<HTMLDialogElement>('towns').close();
  paint();
  void refresh();
}

for (const f of FABRICS) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: f.label });
  b.dataset.id = f.id;
  b.addEventListener('click', () => { fabric = f; store.set('fabric', f.id); paint(); });
  $('fabrics').append(b);
}
for (const d of ['today', 'tomorrow'] as const) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: d === 'today' ? 'Today' : 'Tomorrow' });
  b.dataset.day = d;
  b.addEventListener('click', () => { chosenDay = d; openHour = null; paint(); });
  $('days').append(b);
}

const search = $<HTMLInputElement>('search');
function showTowns(list: Place[]) {
  $('results').replaceChildren(...list.map((p) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: p.name });
    b.append(Object.assign(document.createElement('small'), { textContent: p.area }));
    b.addEventListener('click', () => changePlace(p));
    const li = document.createElement('li'); li.append(b); return li;
  }));
}
let typing = 0, asked = 0;
search.addEventListener('input', () => {
  clearTimeout(typing);
  const id = ++asked, q = search.value.trim();
  if (q.length < 2) { setText('search-note', ''); showTowns(BIG_TOWNS); return; }
  typing = window.setTimeout(async () => {
    try {
      const found = await findTowns(q);
      if (id !== asked) return;
      showTowns(found);
      setText('search-note', found.length ? '' : `No town called “${q}” found. Try the nearest city.`);
    } catch { if (id === asked) setText('search-note', 'The town search didn’t answer. Try again.'); }
  }, 250);
});
search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('results').querySelector('button')?.click(); } });
$('town').addEventListener('click', () => { search.value = ''; setText('search-note', ''); showTowns(BIG_TOWNS); $<HTMLDialogElement>('towns').showModal(); search.focus(); });
$('how').addEventListener('click', () => $<HTMLDialogElement>('about').showModal());
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) { setText('search-note', 'This browser can’t share a location. Search for your town.'); return; }
  setText('search-note', 'Finding you…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const lat = Number(coords.latitude.toFixed(2)), lon = Number(coords.longitude.toFixed(2));
      if (lat < 4 || lat > 21.5 || lon < 116 || lon > 127) { setText('search-note', 'Sampay only covers the Philippines. Pick a town there.'); return; }
      changePlace({ name: 'My location', area: '', lat, lon });
    },
    () => setText('search-note', 'Couldn’t get your location. Search for your town instead.'),
    { timeout: 10000, maximumAge: 600_000 },
  );
});
$('retry').addEventListener('click', () => { failed = false; paint(); void refresh(); });

let raf = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
// Every minute: move the clock on, and fetch again once 15 minutes have passed.
function tick() {
  if (document.hidden) return;
  if (Date.now() - lastTry >= REFRESH) void refresh();
  if (forecast && Date.now() - forecast.fetchedAt > STALE) { forecast = null; if (!failed) void refresh(); }
  paint();
}
setInterval(tick, 60_000);
document.addEventListener('visibilitychange', tick);
window.addEventListener('online', () => void refresh());

paint();
void document.fonts.ready.then(paint);
void refresh();
