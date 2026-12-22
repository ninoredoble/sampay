import { dryTime, type Fabric } from './dry.ts';
import type { Hour, Risk } from './weather.ts';

export const FIRST_LIGHT = 6;
export const DARK = 18;
const USUAL_START = 8;

export type Kind = 'yes' | 'wait' | 'maybe' | 'no' | 'late';

export interface Answer {
  kind: Kind;
  big: [string, string];
  lines: [string, string];
  /** Hang at this time. */
  hangAt: number | null;
  dryAt: number | null;
  /** Take in by this time, when rain follows. */
  takeInBy: number | null;
}

export function clock(t: number): string {
  const mins = Math.round(t * 60);
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  if (h === 12 && m === 0) return 'noon';
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}

/** Rounded up, so the estimate never promises too early. */
const halfHourUp = (t: number) => Math.ceil(t * 2 - 1e-6) / 2;

interface Try { start: number; dry: number | null; risk: Risk; doubt: number; rain: number }

function attempt(day: Hour[], start: number, fabric: Fabric): Try {
  const from = day.filter((h) => h.hour + 1 > start + 1e-6 && h.hour < DARK);
  const first = (test: (r: Risk) => boolean) => from.find((h) => test(h.risk))?.hour ?? DARK;
  const doubt = first((r) => r !== 'dry');
  const rain = first((r) => r === 'rain');
  const raw = dryTime(day, start, fabric);
  const dry = raw === null ? null : halfHourUp(raw);
  const risk: Risk = dry !== null && dry <= doubt ? 'dry' : dry !== null && dry <= rain ? 'chance' : 'rain';
  return { start, dry: dry !== null && dry <= DARK ? dry : null, risk: dry !== null && dry <= DARK ? risk : 'rain', doubt, rain };
}

const dayName = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });

function daylight(hours: Hour[], date: string): Hour[] {
  return hours.filter((h) => h.date === date && h.hour >= FIRST_LIGHT && h.hour < DARK);
}

/** The first later day with a clean chance to dry this. */
function nextGoodDay(hours: Hour[], date: string, today: string, fabric: Fabric): string {
  const dates = [...new Set(hours.map((h) => h.date))].filter((d) => d > date);
  let checked = 0;
  for (const d of dates) {
    const day = daylight(hours, d);
    if (day.length < DARK - FIRST_LIGHT) continue;
    checked++;
    for (let s = USUAL_START; s < DARK; s++) {
      if (attempt(day, s, fabric).risk === 'dry') {
        const isTomorrow = Date.parse(d) - Date.parse(today) === 86400_000;
        return `${isTomorrow ? 'Tomorrow' : dayName(d)} looks better, from ${clock(s)}.`;
      }
    }
  }
  return checked ? `No clearly dry day in the next ${checked === 1 ? 'day' : checked + ' days'}.` : 'Check again tomorrow.';
}

/**
 * The answer for one day. `now` is the time when `date` is today, or null for a
 * later day.
 */
export function decide(hours: Hour[], date: string, today: string, now: number | null, fabric: Fabric): Answer {
  const day = daylight(hours, date);
  const start = now === null ? USUAL_START : Math.max(now, FIRST_LIGHT);
  const word = now === null ? 'tomorrow' : 'today';
  const next = () => nextGoodDay(hours, date, today, fabric);
  const things = fabric.label;
  const none = { hangAt: null, dryAt: null, takeInBy: null };

  if (start >= DARK - 1) return { kind: 'late', big: ['Too late,', 'it’s nearly dark.'], lines: ['Clothes won’t dry before night.', next()], ...none };

  const at = (t: Try) => (now !== null && t.start === start ? 'Hang now' : `Hang at ${clock(t.start)}`);
  const dryLine = (t: Try) => `${at(t)}, dry by about ${clock(t.dry!)}.`;
  const rainLine = (t: Try) =>
    t.doubt >= DARK ? 'No rain expected before dark.'
    : t.doubt === t.rain ? `Good chance of rain from ${clock(t.rain)}.`
    : `Some chance of rain from ${clock(t.doubt)}.`;
  // An hour's margin before the rain, unless the clothes need that hour.
  const takeIn = (t: Try) => (t.risk !== 'dry' || t.doubt >= DARK ? null : Math.max(t.doubt - 1, Math.min(t.doubt, Math.ceil(t.dry!))));

  const first = attempt(day, start, fabric);
  if (first.risk === 'dry') {
    const by = takeIn(first);
    return { kind: 'yes', big: ['Yes,', by === null ? 'all day.' : `until ${clock(by)}.`], lines: [rainLine(first), dryLine(first)], hangAt: start, dryAt: first.dry, takeInBy: by };
  }

  const later: Try[] = [];
  for (let s = Math.floor(start) + 1; s < DARK - 1; s++) later.push(attempt(day, s, fabric));
  const wait = (t: Try): Answer => ({
    kind: 'wait', big: ['Wait,', `until ${clock(t.start)}.`],
    lines: [
      t.risk === 'chance' ? 'Good chance of rain now, some chance later.' : first.rain < t.start ? 'Good chance of rain before then.' : first.doubt < t.start ? 'Some chance of rain before then.' : rainLine(t),
      dryLine(t),
    ],
    hangAt: t.start, dryAt: t.dry, takeInBy: takeIn(t),
  });
  const clean = later.find((t) => t.risk === 'dry');
  // A small chance of rain is worth a short wait, not half the day.
  if (clean && (first.risk === 'rain' || clean.start - start <= 2)) return wait(clean);
  if (first.risk === 'chance') {
    const when = first.doubt <= start ? (now === null ? 'all morning' : 'from now') : `from ${clock(first.doubt)}`;
    return { kind: 'maybe', big: ['Yes, but', 'stay close.'], lines: [`Some chance of rain ${when}.`, dryLine(first)], hangAt: start, dryAt: first.dry, takeInBy: null };
  }
  const shaky = later.find((t) => t.risk === 'chance');
  if (shaky) return wait(shaky);

  const wet = first.rain < DARK;
  if (!wet && first.doubt >= DARK) return { kind: 'no', big: ['No,', `not ${word}.`], lines: [`${things} won’t dry before dark.`, next()], ...none };
  return { kind: 'no', big: ['No,', `not ${word}.`], lines: [wet ? (first.rain <= start ? (now === null ? 'Good chance of rain from early on.' : 'Good chance of rain now.') : `Good chance of rain from ${clock(first.rain)}.`) : 'It’s too damp to dry before dark.', next()], ...none };
}
