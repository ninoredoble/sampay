// The drawing: sky, clothesline, clothes and yard. A pure function of the
// layout and the forecast, returned as one SVG string.
import type { Risk } from './weather.ts';

const C = { sky: '#7fcdf3', wet: '#4a6b9d', dim: '#a9bfd6', navy: '#17255a', red: '#e5412d', pink: '#f59aa8', pinkd: '#e27f91', yel: '#ffcb3d', leaf: '#1f7a55' };

export interface Slot {
  label: string;
  risk: Risk;
  past: boolean;
  sun: number;
  wind: number;
}

export interface Layout {
  W: number; H: number;
  stacked: boolean;
  sheet: { x: number; y: number; w: number; h: number };
  slots: { x: number; y: number }[];
  dx: number; k: number;
  ground: number;
  line: Line;
}
interface Line { x1: number; x2: number; y: number; s: number }

const at = (x: number, L: Line) => { const k = (x - L.x1) / (L.x2 - L.x1); return L.y + L.s * 4 * k * (1 - k); };

export function layout(vw: number, vh: number, n: number): Layout {
  const stacked = vw < 1080;
  if (stacked) {
    const W = vw, w = Math.min(vw - 40, 520), h = 322;
    const H = Math.max(vh, 842);
    const line: Line = { x1: -30, x2: W + 30, y: 546 + (H - 842) * 0.4, s: 10 };
    const span = Math.min(W - 24, 780), dx = span / n, x0 = (W - span) / 2 + dx / 2;
    return { W, H, stacked, sheet: { x: (W - w) / 2, y: 120, w, h }, slots: [...Array(n)].map((_, i) => ({ x: x0 + dx * i, y: at(x0 + dx * i, line) })), dx, k: Math.min(0.92, dx / 80), ground: H - 46, line };
  }
  const W = vw, H = Math.max(vh, 720);
  const top = Math.round(Math.min(214, 150 + (H - 720) * 0.36));
  const line: Line = { x1: 28, x2: W - 28, y: top, s: 17 };
  const x = Math.max(64, W * 0.058), w = Math.min(540, Math.max(470, W * 0.375));
  const from = x + w + 26, dx = (W - 46 - from) / n;
  return { W, H, stacked, sheet: { x, y: at(x, line), w, h: 474 }, slots: [...Array(n)].map((_, i) => ({ x: from + dx * (i + 0.5), y: at(from + dx * (i + 0.5), line) })), dx, k: Math.min(1.25, dx / 80), ground: H - 56, line };
}

type G = (c: string, s: string) => string;
const tee: G = (c, s) => `<path d="M-21,0L-41,16L-32,35L-22,28V88H22V28L32,35L41,16L21,0Q0,15-21,0Z" fill="${c}"/><path d="M8,8Q15,6 21,0L41,16L32,35L22,28V88H8Z" fill="${s}"/>`;
const CLOTHES: [number, string, string, G][] = [
  [88, '#fff', '#d9e6f5', (c, s) => tee(c, s) + [36, 52, 68].map((y) => `<path d="M-22,${y}H22V${y + 7}H-22Z" fill="${C.navy}"/>`).join('')],
  [142, '#2f55b5', '#24458f', (c, s) => `<path d="M-25,0H25L30,142H6L0,42L-6,142H-30Z" fill="${c}"/><path d="M4,0H25L30,142H6L0,42Z" fill="${s}"/><path d="M-25,9H25M0,9V34M-19,9Q-19,24-26,25M19,9Q19,24 26,25" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>`],
  [132, C.red, '#c43322', (c, s) => `<path d="M-20,0L-34,17L-24,28L-20,24L-38,132H38L20,24L24,28L34,17L20,0Q0,18-20,0Z" fill="${c}"/><path d="M8,10Q15,8 20,0L34,17L24,28L20,24L38,132H12Z" fill="${s}"/>` + [[-12, 40], [6, 56], [-18, 78], [8, 88], [-8, 108], [24, 110], [-28, 118], [14, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff"/><circle cx="${x}" cy="${y}" r="1.8" fill="${C.yel}"/>`).join('')],
  [68, '#fff', '#dbe6f4', (c, s) => [-20, 8].map((x, i) => `<g transform="translate(${x})"><path d="M0,0H17V42Q17,48 12,54L-2,66Q-12,72-15,64Q-17,57-9,51L0,42Z" fill="${i ? s : c}"/><path d="M0,5H17M0,12H17" stroke="${C.red}" stroke-width="4"/></g>`).join('')],
  [128, C.yel, '#efb41f', (c, s) => `<path d="M-30,0H30V122H-30Z" fill="${c}"/><path d="M12,0H30V122H12Z" fill="${s}"/><path d="M-30,92H30M-30,102H30" stroke="#fff" stroke-width="5"/><path d="M-28,122v7m8-7v7m8-7v7m8-7v7m8-7v7m8-7v7m8-7v7m8-7v7" stroke="${c}" stroke-width="3"/>`],
  [88, C.leaf, '#17644a', tee],
  [88, '#fff', '#dbe6f4', (c, s) => tee(c, s) + `<path d="M-21,0L-8,20L0,9L8,20L21,0Q0,12-21,0Z" fill="#fff" stroke="${C.navy}" stroke-width="1.5"/><path d="M0,12V84" stroke="${C.navy}" stroke-width="1.5"/><path d="M-3,14H3L6,50L0,58L-6,50Z" fill="${C.red}"/>`],
  [66, C.red, '#c43322', (c, s) => `<path d="M-28,0H28L36,66H5L0,34L-5,66H-36Z" fill="${c}"/><path d="M6,0H28L36,66H5L0,34Z" fill="${s}"/><path d="M-28,8H28" stroke="#fff" stroke-width="4"/><path d="M-29,10L-36,62M29,10L36,62" stroke="#fff" stroke-width="5"/>`],
  [96, '#fff', '#dbe6f4', (c, s) => `<path d="M-19,0H-11Q-9,24 0,24Q9,24 11,0H19Q18,24 26,34V96H-26V34Q-18,24-19,0Z" fill="${c}"/><path d="M8,20Q11,12 11,0H19Q18,24 26,34V96H8Z" fill="${s}"/>`],
  [88, C.pink, C.pinkd, tee],
];

const peg = (x: number, y: number) => `<path d="M${x - 3.5},${y - 9}h7v21h-7z" fill="${C.red}"/><path d="M${x - 3.5},${y - 0.5}h7" stroke="${C.navy}" stroke-width="2"/>`;
const text = (x: number, y: number, s: string, size: number, fill: string, anchor = 'middle') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${fill}" text-anchor="${anchor}">${s}</text>`;
const cloud = (x: number, y: number, k: number, c: string) => `<path transform="translate(${x},${y})scale(${k})" d="M0,60a30,30 0 0 1 14-57a44,44 0 0 1 80-14a36,36 0 0 1 60,14a29,29 0 0 1 6,57z" fill="${c}"/>`;

export function drawScene(L: Layout, slots: Slot[], opt: { flag: { slot: number; text: string } | null; dogAwake: boolean }): string {
  const { W, H, ground, line, stacked: P, k, dx } = L;
  const wall = ground - (P ? 150 : 186);
  const top = P ? L.sheet.y + L.sheet.h + 26 : 0;
  const o: string[] = [];
  const a = (s: string) => o.push(s);
  a(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${C.sky}"/>`);

  // Weather bands: runs of hours with the same risk, leaning like the rain.
  const slope = P ? 0.17 : 0.2;
  const edge = (x: number, y: number) => x + (line.y - y) * slope;
  const runs: { risk: Risk; x1: number; x2: number; from: number; to: number }[] = [];
  slots.forEach((s, i) => {
    const last = runs.at(-1);
    const risk = s.past ? 'dry' : s.risk;
    if (last && last.risk === risk) { last.to = i; return; }
    runs.push({ risk, x1: 0, x2: 0, from: i, to: i });
  });
  for (const r of runs) {
    r.x1 = r.from === 0 ? (P ? -200 : L.slots[0]!.x - dx / 2) : L.slots[r.from]!.x - dx / 2;
    r.x2 = r.to === slots.length - 1 ? W + 300 : L.slots[r.to]!.x + dx / 2;
  }
  const band = (r: (typeof runs)[number], y1: number, y2: number, fill: string, op = 1) => `<path d="M${edge(r.x1, y1)},${y1}H${edge(r.x2, y1)}L${edge(r.x2, y2)},${y2}H${edge(r.x1, y2)}Z" fill="${fill}" fill-opacity="${op}"/>`;
  const wets = runs.filter((r) => r.risk !== 'dry');
  for (const r of wets) a(band(r, top, H, r.risk === 'rain' ? C.wet : C.dim));

  // The sun sits over the sunniest dry hour, and only when the forecast has one.
  let best = -1;
  slots.forEach((s, i) => { if (!s.past && s.risk === 'dry' && s.sun > 350 && (best < 0 || s.sun > slots[best]!.sun)) best = i; });
  if (best >= 0) a(`<circle cx="${P ? L.slots[best]!.x : Math.max(L.slots[best]!.x, L.sheet.x + L.sheet.w + 60)}" cy="${P ? line.y - 62 : line.y * 0.44}" r="${P ? 19 : line.y * 0.27}" fill="${C.yel}"/>`);

  if (!P) {
    const roof = (x: number, w: number, h: number, c: string, d: string) => {
      a(`<path d="M${x},${wall}L${x + w * 0.18},${wall - h}H${x + w * 0.82}L${x + w},${wall}Z" fill="${c}"/>`);
      for (let i = 1; i < 14; i++) a(`<path d="M${x + w * (0.18 + (0.64 * i) / 14)},${wall - h}L${x + (w * i) / 14},${wall}" stroke="${d}" stroke-width="2"/>`);
    };
    const m = L.sheet.x + L.sheet.w;
    roof(m - 60, 330, 76, '#3f9fd0', '#358fbd'); roof(W - 350, 330, 62, '#3c6aa5', '#335d95');
    a(`<path d="M${m + 288},${wall}q10,-60 -4,-118" stroke="#2c86b3" stroke-width="9" fill="none"/>`);
    for (const [x, y] of [[-62, 10], [-50, -26], [-8, -44], [44, -28], [60, 8]] as const) a(`<path d="M${m + 284},${wall - 114}q${x * 0.5},${y - 22} ${x},${y + 14}q${-x * 0.5},-14 ${-x},${-y - 14}" fill="#2c86b3"/>`);
  }
  // Rain falls only in hours with a good chance of it.
  wets.forEach((r, n) => {
    const id = `r${n}`, y0 = P ? top : line.y * 0.6;
    if (r.risk === 'rain') {
      a(`<clipPath id="${id}"><path d="M${edge(r.x1, y0) + 6},${y0}H${edge(r.x2, y0) - 6}L${edge(r.x2, wall - 9) - 6},${wall - 9}H${edge(r.x1, wall - 9) + 6}Z"/></clipPath><g clip-path="url(#${id})"><g class="rain">`);
      const xa = Math.max(edge(r.x1, wall), 0), xb = Math.min(edge(r.x2, 0), W + 90);
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < (xb - xa) * 0.17; i++) {
        const x = xa + rnd() * (xb - xa), y = rnd() * 240;
        for (let t = y0 - 240; t < wall; t += 240) a(`<path d="M${(x - (t - y0) * slope).toFixed(1)},${(y + t).toFixed(1)}l-4,20" stroke="#a9c6ea" stroke-width="2.2" stroke-linecap="round"/>`);
      }
      a('</g></g>');
    }
    const mid = (r.x1 + Math.min(r.x2, W)) / 2;
    if (!P) {
      const s = Math.min(1.35, Math.max(0.55, (Math.min(r.x2, W) - r.x1) / 230)), cy = line.y * 0.36;
      if (r.risk === 'rain') a(cloud(Math.min(mid - 30 * s, W - 150 * s), cy - 20, s * 1.1, '#dfe9f7'));
      a(cloud(mid - 85 * s, cy, s, '#fff'));
    }
  });

  // Hollow-block wall
  const bw = P ? 58 : 92, bh = P ? 33 : 46.5;
  a(`<rect y="${wall}" width="${W}" height="${ground - wall}" fill="${C.pink}"/>`);
  for (let r = 0, y = wall; y < ground; y += bh, r++) {
    a(`<path d="M0,${y}H${W}" stroke="${C.pinkd}" stroke-width="2"/>`);
    for (let x = ((r % 2) * bw) / 2; x < W; x += bw) a(`<path d="M${x},${y}V${Math.min(ground, y + bh)}" stroke="${C.pinkd}" stroke-width="2"/>`);
  }
  a(`<rect y="${wall - 10}" width="${W}" height="11" fill="#fff"/>`);
  for (const r of wets) a(band(r, wall - 10, ground, '#1d3a78', r.risk === 'rain' ? 0.4 : 0.16));
  a(`<rect y="${ground}" width="${W}" height="${H - ground}" fill="${C.navy}"/>`);
  if (!P) for (const x of [28, W - 28]) {
    a(`<rect x="${x - 8}" y="${line.y - 26}" width="16" height="${ground - line.y + 26}" fill="${C.leaf}"/>`);
    for (let y = line.y + 36; y < ground - 6; y += 88) a(`<path d="M${x - 10},${y}h20" stroke="#12563b" stroke-width="5"/>`);
  }

  const rope = (l: Line) => `<path d="M${l.x1},${l.y}Q${(l.x1 + l.x2) / 2},${l.y + 2 * l.s} ${l.x2},${l.y}" stroke="${C.navy}" stroke-width="2.5" fill="none"/>`;
  // The bedsheet that carries the answer
  const { x, w, h } = L.sheet;
  const S: Line = P ? { x1: -30, x2: W + 30, y: L.sheet.y - 8, s: 9 } : line;
  const y1 = at(x, S), y2 = at(x + w, S), b = L.sheet.y + h;
  a(`<path d="M${x + 12},${y1 + 8}L${x + w + 12},${y2 + 8}L${x + w + 16},${b + 10}Q${x + w * 0.6},${b + 32} ${x + 10},${b + 8}Z" fill="${C.navy}" fill-opacity=".22"/>`);
  a(`<path d="M${x},${y1}Q${x + w / 2},${(y1 + y2) / 2 + 6} ${x + w},${y2}L${x + w + 5},${b}q-${w * 0.13},16 -${w * 0.25},4t-${w * 0.25},4t-${w * 0.25},-2t-${w * 0.26},-4Z" fill="#fff"/>`);
  for (const u of [0.02, 0.945]) a(`<path d="M${x + w * u},${y1 + 5}h${w * 0.035}L${x + w * (u + 0.04)},${b + 2}h-${w * 0.035}Z" fill="${C.sky}"/>`);
  if (P) a(rope(S));
  a(rope(line));
  const n = P ? 4 : 5;
  for (let i = 0; i < n; i++) { const px = x + 14 + ((w - 28) * i) / (n - 1); a(peg(px, at(px, S))); }

  // Clothes: one per hour. Bare pegs mean the hour has gone.
  slots.forEach((s, i) => {
    const { x: gx, y: gy } = L.slots[i]!;
    const wet = s.risk === 'rain', on = !s.past && wet;
    const [gh, c, sh, g] = CLOTHES[(P ? [0, 2, 1, 5, 4, 8][i % 6]! : i % CLOTHES.length)]!;
    if (!s.past) {
      // Lean and sway follow the forecast wind, up to a stiff 8 m/s breeze.
      const v = Math.min(1, s.wind / 8);
      a(`<g transform="translate(${gx},${gy})scale(${k})"><g class="sway" style="--lean:${(wet ? 1 : -2 - v * 11).toFixed(1)}deg;--swing:${(wet ? 0.6 : 1 + v * 5).toFixed(1)}deg;--t:${(3.4 - v * 1.8).toFixed(2)}s;--d:-${(i * 0.37).toFixed(2)}s">${g(c, sh)}</g></g>`);
      if (wet) for (const [ox, oy] of [[-18, 6], [4, 14], [20, 2]] as const) a(`<path class="drip" style="--d:-${((ox + 20) / 25 + i * 0.3).toFixed(2)}s" d="M${gx + ox * k},${gy + gh * k + oy}q6,9 0,13q-6-4 0-13" fill="#dff3ff"/>`);
    }
    a(peg(gx - 14 * k, gy) + peg(gx + 14 * k, gy));
    a(`<g opacity="${s.past ? 0.55 : 1}">${text(gx, gy - 20, s.label, P ? 16 : Math.min(18, dx / 3.7), on ? '#fff' : C.navy)}</g>`);
  });
  // Say what each band means, in words.
  for (const r of wets) {
    const mid = (r.x1 + (r.to === slots.length - 1 ? W - (P ? 0 : 40) : r.x2)) / 2, ww = (r.to - r.from + 1) * dx;
    if (ww < 62) continue;
    const y = P ? line.y + 142 * k + 38 : wall + 34, z = P ? (ww < 90 ? 12.5 : 14.5) : 17, two = ww < (P ? 150 : 175), cx = P ? Math.min(Math.max(mid, 50), W - 50) : edge(mid, y);
    const parts = r.risk === 'rain' ? ['good chance', 'of rain'] : ['some chance', 'of rain'];
    if (two) parts.forEach((p, i) => a(text(cx, y + i * (z + 3), p, z, r.risk === 'rain' ? '#fff' : C.navy)));
    else a(text(cx, y, parts.join(' '), z, r.risk === 'rain' ? '#fff' : C.navy));
  }

  if (opt.flag) {
    const s = L.slots[opt.flag.slot]!, fx = s.x - dx / 2, fy = at(fx, line), len = P ? 142 * k + 10 : 176 * k, fw = opt.flag.text.length * (P ? 8 : 9.2) + 24, fh = P ? 32 : 40;
    const left = fx - fw > 8;
    const bx = left ? fx - fw : fx;
    a(`<path d="M${fx},${fy - 40}V${fy + len + fh}" stroke="${C.red}" stroke-width="3"/><rect x="${bx + (left ? 1.5 : -1.5)}" y="${fy + len}" width="${fw}" height="${fh}" fill="#c93421"/>${text(bx + fw / 2, fy + len + fh / 2 + 5.5, opt.flag.text, P ? 15 : 17, '#fff')}`);
  }

  // Batya and the dog
  const q = P ? 0.62 : 1;
  a(`<g transform="translate(${P ? W - 66 : W - 190},${ground})scale(${q})"><path d="M-84,-46H84L64,0H-64Z" fill="${C.red}"/><path d="M-90,-54H90V-42H-90Z" fill="#ff6a55"/><path d="M-70,-54a16,16 0 0 1 26-14a20,20 0 0 1 36-4a18,18 0 0 1 34,2a15,15 0 0 1 28,16z" fill="#fff"/></g>`);
  const face = opt.dogAwake
    ? `<g transform="translate(0,-26)"><path d="M34,26Q22,-38 58,-42Q80,-42 88,-20Q108,-16 106,-4Q86,4 70,2L62,26Z" fill="#bd6a3a"/><path d="M50,-40Q36,-58 30,-40Q36,-22 58,-30Z" fill="#7d3d1c"/><circle cx="77" cy="-24" r="4" fill="${C.navy}"/><circle cx="104" cy="-12" r="5" fill="${C.navy}"/></g>`
    : `<path d="M34,0Q26,-38 58,-42Q80,-42 88,-20Q108,-16 106,-4L102,0Z" fill="#bd6a3a"/><path d="M50,-40Q40,-20 52,-10Q64,-20 64,-41Z" fill="#7d3d1c"/><path d="M74,-22q6,5 11,0" stroke="${C.navy}" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="104" cy="-12" r="5" fill="${C.navy}"/>`;
  a(`<g transform="translate(${P ? 92 : L.sheet.x + L.sheet.w + 190},${ground})scale(${q})"><path class="${opt.dogAwake ? '' : 'breathe'}" d="M-86,0Q-92,-52-34,-54Q30,-60 50,-26L56,0Z" fill="#a5562c"/><path d="M-80,-6Q-112,-8-108,-30" stroke="#a5562c" stroke-width="11" fill="none" stroke-linecap="round"/>${face}<path d="M-20,0Q-22,-12-6,-12H22Q30,-12 30,0Z" fill="#bd6a3a"/></g></svg>`);
  return o.join('');
}
