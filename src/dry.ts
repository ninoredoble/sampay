// How long wet cloth takes to dry on a line: a heat balance for each hour.
// The cloth warms in the sun and air, and spends that heat evaporating water.

import type { Hour } from './weather.ts';

export interface Fabric {
  id: 'shirts' | 'sheets' | 'jeans' | 'towels';
  label: string;
  weight: number; // g of dry cloth per m²
  water: number; // g of water per g of cloth, wrung by hand
}

export const FABRICS: Fabric[] = [
  { id: 'shirts', label: 'Shirts', weight: 160, water: 0.9 },
  { id: 'sheets', label: 'Sheets', weight: 140, water: 0.8 },
  { id: 'jeans', label: 'Jeans', weight: 400, water: 0.75 },
  { id: 'towels', label: 'Towels', weight: 500, water: 0.9 },
];

const LATENT = 2.43e6; // J to evaporate 1 kg of water
const GAMMA = 67; // Pa/K, psychrometric constant at sea level
const RADIATIVE = 6; // W/m²K
const SUN_SHARE = 0.17; // of flat-ground sunlight, absorbed by each face of hanging cloth
const YARD_WIND = 0.4; // wind at the line, against the forecast's open 10 m
const REAL_LINE = 0.5; // seams, folds, and clothes hung close together
const SLOWDOWN = 0.3; // below this wetness, water comes out more slowly
const DRY_MARGIN = 0.03; // counts as dry this close to what the air allows

/** Vapour pressure of saturated air, Pa. */
export const saturation = (t: number) => 610.94 * Math.exp((17.625 * t) / (t + 243.04));

/** Steady temperature of the wet cloth and its evaporation, g/m² per hour. */
export function evaporation(h: Pick<Hour, 'temp' | 'humidity' | 'wind' | 'sun'>): { cloth: number; rate: number } {
  const air = (saturation(h.temp) * h.humidity) / 100;
  const forced = 5.1 * Math.sqrt(Math.max(h.wind * YARD_WIND, 0.05) / 0.5);
  const conv = Math.cbrt(forced ** 3 + 27);
  const latent = (t: number) => (conv / GAMMA) * (saturation(t) - air);
  let lo = -5;
  let hi = 80;
  for (let i = 0; i < 40; i++) {
    const t = (lo + hi) / 2;
    if (h.sun * SUN_SHARE + (conv + RADIATIVE) * (h.temp - t) > latent(t)) lo = t;
    else hi = t;
  }
  return { cloth: lo, rate: Math.max(0, (latent(lo) / LATENT) * 3600_000) };
}

/**
 * The clock time cloth hung at `start` is dry, or null if it is still damp at
 * the end of the hours given. `hours` must be one day, in order.
 */
export function dryTime(hours: Hour[], start: number, fabric: Fabric): number | null {
  let water = fabric.water;
  const step = 1 / 12;
  for (let t = start; ; t += step) {
    const h = hours.find((x) => x.hour === Math.floor(t + 1e-6));
    if (!h) return null;
    const floor = 0.02 + 0.12 * (h.humidity / 100) ** 2.2; // cotton never dries past this
    if (water <= floor + DRY_MARGIN) return t;
    const slow = Math.min(1, (water - floor) / (SLOWDOWN - floor));
    water -= (evaporation(h).rate * REAL_LINE * slow * step) / fabric.weight;
  }
}
