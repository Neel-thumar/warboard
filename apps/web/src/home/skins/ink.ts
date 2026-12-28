/** The scroll: the world's own brush strokes (`worlds/ink/figures.ts`), painted here in canvas 2D. */
import { figure } from '../../worlds/ink/figures';
import type { Stroke } from '../../worlds/ink/brush';
import { PLIES } from '../plan';
import { chance, clamp, each, mix, type G, type Layout, type Skin } from './types';

const PAPER = '#f3efe4';
const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/** One stroke: a ribbon as wide as the pressure, and the gaps where the brush runs dry. Units: one square, y up. */
export function brush(g: G, s: Stroke, seed = 1) {
  const n = s.p.length / 3, at = (i: number, k: number) => s.p[Math.min(n - 1, Math.max(0, i)) * 3 + k]!, pts: [number, number, number][] = [];
  for (let i = 0; i < Math.max(1, n - 1); i++) for (let j = 0; j < 14; j++) {
    const t = j / 14, f = (k: number) => spline(at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k), t);
    pts.push([f(0), f(1), Math.max(0.002, f(2))]);
  }
  pts.push([at(n - 1, 0), at(n - 1, 1), at(n - 1, 2)]);
  const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as const; });
  const r = chance((s.seed ?? 1) * 31 + seed), rough = pts.map(() => 1 + (r() - 0.5) * 0.09);
  const tone = clamp((s.tone ?? 3) / 3), end = clamp((s.fade ?? s.tone ?? 3) / 3);
  const color = (a: number) => (s.kind === 'bare' ? PAPER : `rgba(27,24,22,${a})`);
  const first = pts[0]!, last = pts.at(-1)!, wash = g.createLinearGradient(first[0], first[1], last[0], last[1] + 0.001);
  wash.addColorStop(0, color(tone)); wash.addColorStop(1, color(mix(tone, end, 0.7)));
  g.fillStyle = wash;
  g.beginPath();
  pts.forEach(([x, y, w], i) => g.lineTo(x + side[i]![0] * w * rough[i]!, y + side[i]![1] * w * rough[i]!));
  for (let i = pts.length - 1; i >= 0; i--) { const [x, y, w] = pts[i]!; g.lineTo(x - side[i]![0] * w * rough[(i + 5) % pts.length]!, y - side[i]![1] * w * rough[(i + 5) % pts.length]!); }
  g.closePath(); g.fill();
  if (!s.flat?.[0]) { g.beginPath(); g.arc(first[0], first[1], first[2], 0, 7); g.fill(); }
  if (!s.flat?.[1] && last[2] > 0.01) { g.beginPath(); g.arc(last[0], last[1], last[2], 0, 7); g.fill(); }
  // Dry hairs: more of them towards the end.
  const dry = s.kind === 'bare' ? 0 : (s.dryEnd ?? s.dry ?? 0), wide = Math.max(...pts.map((p) => p[2]));
  if (dry < 0.15 || wide < 0.03) return;
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round';
  for (let i = 0; i < 26 * dry * (0.6 + wide * 3); i++) {
    const lane = (r() * 2 - 1) * 0.94, from = Math.floor(pts.length * mix(0.38, 0.86, r())), to = Math.min(pts.length - 1, from + Math.floor(pts.length * (0.12 + r() * 0.5)));
    g.strokeStyle = `rgba(0,0,0,${0.35 + r() * 0.5})`; g.lineWidth = 0.005 + r() * 0.011;
    g.beginPath();
    for (let j = from; j <= to; j++) { const [x, y, w] = pts[j]!; g.lineTo(x + side[j]![0] * w * lane, y + side[j]![1] * w * lane); }
    g.stroke();
  }
  g.restore();
}

function hills(g: G, x: number, base: number, w: number, h: number, seed: number, a: number) {
  const r = chance(seed), pts: [number, number][] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, k = Math.pow(Math.sin(t * Math.PI), 1.4) * (0.72 + 0.28 * Math.sin(t * 9 + seed)); pts.push([x + t * w, base - k * h - r() * h * 0.05]); }
  const fog = g.createLinearGradient(0, base - h, 0, base);
  fog.addColorStop(0, `rgba(70,72,74,${a})`); fog.addColorStop(1, 'rgba(70,72,74,0)');
  g.fillStyle = fog; g.beginPath(); g.moveTo(x, base); pts.forEach((p) => g.lineTo(...p)); g.lineTo(x + w, base); g.fill();
  g.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) { g.strokeStyle = `rgba(30,28,26,${a * (0.7 + r() * 0.8)})`; g.lineWidth = 0.6 + Math.abs(Math.sin(i * 0.4 + seed)) * 2.6; g.beginPath(); g.moveTo(...pts[i - 1]!); g.lineTo(...pts[i]!); g.stroke(); }
}
export function reeds(g: G, x: number, y: number, k: number, seed: number, grown = 1, wind = 0) {
  const r = chance(seed);
  g.save(); g.translate(x, y); g.scale(k, -k);
  for (let i = 0; i < 5; i++) {
    const lean = (r() - 0.35) * 0.5 + wind * (0.5 + r() * 0.5), h = (0.6 + r() * 0.7) * grown, x0 = (r() - 0.5) * 0.35;
    if (h < 0.02) continue;
    brush(g, { p: [x0, 0, 0.018, x0 + lean * 0.3 * h, h * 0.5, 0.014, x0 + lean * h, h, 0.004], tone: 2.6, seed: i + 1 });
    if (grown > 0.6) brush(g, { p: [x0 + lean * 0.3 * h, h * 0.5, 0.012, x0 + lean * h * 0.7 + 0.16, h * 0.72, 0.022, x0 + lean * h + 0.34, h * 0.56, 0.003], tone: 2.2, seed: i + 9 });
  }
  g.restore();
}
const bird = (g: G, x: number, y: number, s: number, flap: number) => {
  g.lineWidth = s * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s, y - flap * s * 0.6); g.quadraticCurveTo(x - s * 0.4, y - s * 0.35 * (0.4 + flap), x, y); g.quadraticCurveTo(x + s * 0.4, y - s * 0.35 * (0.4 + flap), x + s, y - flap * s * 0.6); g.stroke();
};
export function blot(g: G, x: number, y: number, r: number, seed: number, a: number) {
  const c = chance(seed);
  for (const [k, q] of [[1.5, 0.12], [1.15, 0.24], [0.7, 0.6]] as const) {
    g.fillStyle = `rgba(27,24,22,${a * q})`; g.beginPath();
    for (let i = 0; i <= 26; i++) { const t = (i / 26) * 6.2832, d = r * k * (0.86 + 0.16 * Math.sin(t * 5 + seed) + 0.12 * Math.sin(t * 11 + seed * 2)); g.lineTo(x + Math.cos(t) * d, y + Math.sin(t) * d); }
    g.fill();
  }
  for (let i = 0; i < 6; i++) { const t = c() * 6.28, d = r * (1.5 + c()); g.fillStyle = `rgba(27,24,22,${a * 0.55})`; g.beginPath(); g.arc(x + Math.cos(t) * d, y + Math.sin(t) * d, r * 0.09 * (0.5 + c()), 0, 7); g.fill(); }
}

/** One turn of a red brush round x, y, begun at the lower left, `u` of it done: wet at first, dry hairs at the end. */
function circle(g: G, x: number, y: number, r: number, u: number) {
  const turn = u * 6.05, hair = chance(77);
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round';
  for (let i = 0; i < 26; i++) {
    const lane = (i / 25) * 2 - 1, end = Math.min(turn, 6.05 * (0.62 + 0.38 * hair() + (Math.abs(lane) < 0.3 ? 0.12 : 0))), n = Math.max(2, Math.ceil(end * 9));
    g.strokeStyle = '#a3231a'; g.lineWidth = r * (0.02 + hair() * 0.018); g.beginPath();
    for (let j = 0; j <= n; j++) { const a = (j / n) * end, press = Math.min(1, a * 2.2 + 0.25) * (1 - 0.45 * (a / 6.05) ** 2), d = r * (1 + 0.035 * Math.sin(a * 1.3) - 0.016 * a + lane * 0.115 * press); g.lineTo(x + Math.cos(a + 2.25) * d, y + Math.sin(a + 2.25) * d * 0.96); }
    g.stroke();
  }
  g.restore();
}

const inBoard = (l: Layout, x: number, y: number) => x > l.x && y > l.y && x < l.x + l.cell * 8 && y < l.y + l.cell * 8;

export const ink: Skin = {
  id: 'ink', mark: 'rgba(163,35,26,.72)', last: 'rgba(163,35,26,.13)',
  ground(g, l) {
    const { w, h, x, y, cell } = l, r = chance(3);
    g.fillStyle = '#ece7da'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const a = r() * 6.28, n = 6 + r() * 26, px = r() * w, py = r() * h; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(120,108,84,.07)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(a) * n * 0.5 + 3, py + Math.sin(a) * n * 0.5, px + Math.cos(a) * n, py + Math.sin(a) * n); g.stroke(); }
    if (l.wide) {
      hills(g, -w * 0.12, h * 0.995, w * 0.42, h * 0.15, 4, 0.3);
      hills(g, w * 0.12, h * 1.0, w * 0.36, h * 0.1, 9, 0.22);
      hills(g, w * 0.8, h * 0.56, w * 0.34, h * 0.3, 6, 0.24);
    } else { hills(g, -w * 0.2, h, w * 0.9, h * 0.1, 4, 0.3); hills(g, w * 0.4, h, w * 0.8, h * 0.08, 9, 0.22); }
    // The fields are pulls of a wide wet brush: no two edges alike.
    each((i, j, dark) => {
      if (!dark) return;
      const q = chance(i * 9 + j * 77 + 1), X = x + i * cell, Y = y + j * cell, e = () => (q() - 0.5) * cell * 0.05;
      const c = [[X + e(), Y + e()], [X + cell + e(), Y + e()], [X + cell + e(), Y + cell + e()], [X + e(), Y + cell + e()]] as [number, number][];
      g.save(); g.beginPath(); c.forEach((p) => g.lineTo(...p)); g.closePath(); g.clip();
      g.fillStyle = `rgba(92,94,96,${0.36 + q() * 0.1})`; g.fillRect(X - 9, Y - 9, cell + 18, cell + 18);
      for (let s = 0; s < 9; s++) { g.fillStyle = q() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(40,40,42,.06)'; g.fillRect(X - 4, Y + q() * cell, cell + 8, 1 + q() * cell * 0.09); }
      g.strokeStyle = 'rgba(45,44,44,.3)'; g.lineWidth = 1.6; g.stroke();
      g.restore();
    });
    g.strokeStyle = 'rgba(45,44,44,.28)'; g.lineWidth = 1; g.strokeRect(x, y, cell * 8, cell * 8);
    // The painter's seal.
    const s = Math.max(24, cell * 0.52), sx = l.wide ? x + cell * 8.35 : w - s - 14, sy = l.wide ? y + cell * 8 - s : h - s - 14;
    g.save(); g.translate(sx, sy); g.rotate(-0.03); g.fillStyle = '#a3231a'; g.fillRect(0, 0, s, s); g.strokeStyle = '#f0e8d8'; g.lineWidth = s * 0.07; g.lineCap = 'square';
    g.stroke(new Path2D(`M${s * 0.2} ${s * 0.24}H${s * 0.8}M${s * 0.5} ${s * 0.24}V${s * 0.8}M${s * 0.24} ${s * 0.52}H${s * 0.76}M${s * 0.24} ${s * 0.8}H${s * 0.76}M${s * 0.24} ${s * 0.52}V${s * 0.8}`)); g.restore();
  },
  piece(g, type, color) {
    const k = { p: 86, n: 80, b: 84, r: 84, q: 82, k: 73 }[type];
    g.translate(50, 88); g.scale(k, -k);
    figure(type, color).forEach((s, i) => brush(g, s, i));
  },
  trace(g, seed) { blot(g, 50 + (seed % 7) - 3, 56, 24, seed, 0.3); },
  life(g, l, t, mess, ply) {
    const { w, h, cell } = l;
    if (l.wide) reeds(g, l.x - cell * 0.75, h - 4, cell * 1.35, 5, 1, Math.sin(t * 0.7) * 0.05);
    // Mate: the painter closes a red circle round the dark king. An age keeps the page drawing, so there is none before the mate, only a note that it is due.
    if (ply < PLIES - 0.3) { delete mess.own.inkMateAge; mess.own.inkMate = 1; }
    else {
      if (mess.own.inkMate) { mess.own.inkMate = 0; mess.own.inkMateAge = 0; }
      const u = clamp((mess.own.inkMateAge ?? 99) / 0.9);
      circle(g, l.x + 4.5 * cell, l.y + 0.5 * cell, cell * 0.56, u * u * (3 - 2 * u));
    }
    g.strokeStyle = 'rgba(30,28,26,.72)';
    for (let i = 0; i < 5; i++) {
      const u = (t * 0.012 + 0.32) % 1.3 - 0.15;
      bird(g, u * w + i * 23 - (i % 2) * 9, (l.wide ? h * 0.13 : 74) + Math.abs(i - 2) * 9 + Math.sin(t * 0.6 + i) * 3, l.wide ? 7 : 4.5, 0.5 + 0.5 * Math.sin(t * 5 + i * 1.3));
    }
    for (const b of mess.blots) {
      const x = l.x + b.x * cell, y = l.y + b.y * cell, grow = clamp(b.age / 0.5);
      blot(g, x, y, cell * 0.17 * (0.4 + 0.6 * grow), b.seed, 0.8);
      if (!inBoard(l, x, y)) reeds(g, x, y, cell * 0.95, b.seed, clamp((b.age - 0.5) / 1.6), Math.sin(t * 0.7 + b.seed) * 0.05);
    }
  },
  edge(w) {
    const r = chance(21), n = Math.max(60, Math.round(w / 9)), out: [number, number][] = [];
    let y = 0;
    for (let i = 0; i <= n; i++) { y = y * 0.72 + (r() - 0.5) * 6; out.push([i / n, y - (r() < 0.06 ? 3 : 0)]); }
    return out;
  },
  rim(g, line, w) {
    const r = chance(8);
    const band = new Path2D(line); band.lineTo(w, 19); band.lineTo(0, 19); band.closePath();
    g.fillStyle = 'rgba(27,24,22,.93)'; g.fill(band);
    for (let i = 0; i < w / 7; i++) { const x = r() * w; g.strokeStyle = `rgba(27,24,22,${0.25 + r() * 0.6})`; g.lineWidth = 0.8 + r() * 2.4; g.beginPath(); g.moveTo(x, 13 + r() * 6); g.lineTo(x + 40 + r() * 130, 17 + r() * 17); g.stroke(); }
    for (let i = 0; i < w / 16; i++) { const x = r() * w, y = 4 + r() * 12; g.strokeStyle = 'rgba(243,239,228,.55)'; g.lineWidth = 0.7 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 120, y + (r() - 0.5) * 3); g.stroke(); }
  },
  touch(l, x, y, mess) {
    if (mess.blots.length >= 24) mess.blots.shift();
    mess.blots.push({ x: (x - l.x) / l.cell, y: (y - l.y) / l.cell, seed: Math.floor(x * 3 + y * 7) % 997 + 1, age: 0 });
    return 'ink';
  },
};
