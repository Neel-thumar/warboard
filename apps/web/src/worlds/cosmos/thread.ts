/** What gravity does to a body that comes too near: it is drawn out into a thread, goes round with the disc, and reddens. */
import type { Color } from '@chess/core';
import { clamp, inOut, mix } from '../kit/timeline';
import type { G, Hole } from './sky';

type P = { x: number; y: number };
export type Way = { x: Float32Array; y: number[]; at: number[]; long: number; /** 1 where the way runs behind the hole */ back: boolean[]; near: number[]; tall: number; /** where the going round begins */ round: number };

/** From the feet up through the body, in one bow to the disc, and round with it to the shadow. */
export function wayTo(feet: P, tall: number, hole: Hole, lean: number, turns = 1.55): Way {
  const pts: (P & { back: boolean; near: number })[] = [], c = Math.cos(lean), s = Math.sin(lean), flat = 0.27;
  for (let i = 0; i <= 12; i++) pts.push({ x: feet.x, y: feet.y - (tall * i) / 12, back: false, near: 0 });
  const head = { x: feet.x, y: feet.y - tall }, dx = head.x - hole.x, dy = head.y - hole.y, rho = hole.R * 3.3;
  const start = Math.atan2((-dx * s + dy * c) / flat, dx * c + dy * s) - 0.75;
  const on = (r: number, a: number): P => { const u = r * Math.cos(a), v = r * Math.sin(a) * flat; return { x: hole.x + u * c - v * s, y: hole.y + u * s + v * c }; };
  const e = on(rho, start), f = on(rho, start - 0.05), d = Math.hypot(e.x - head.x, e.y - head.y), tl = Math.hypot(f.x - e.x, f.y - e.y) || 1;
  const a = { x: head.x, y: head.y - d * 0.34 }, b = { x: e.x - ((f.x - e.x) / tl) * d * 0.36, y: e.y - ((f.y - e.y) / tl) * d * 0.36 };
  for (let i = 1; i <= 60; i++) {
    const t = i / 60, q = 1 - t, k = [q * q * q, 3 * q * q * t, 3 * q * t * t, t * t * t] as const;
    pts.push({ x: k[0] * head.x + k[1] * a.x + k[2] * b.x + k[3] * e.x, y: k[0] * head.y + k[1] * a.y + k[2] * b.y + k[3] * e.y, back: false, near: t ** 4 * 0.25 });
  }
  const n = 170, round = pts.length - 1;
  for (let i = 1; i <= n; i++) { const t = i / n, ang = start - turns * Math.PI * 2 * t ** 0.85, r = mix(rho, hole.R * 0.55, t), p = on(r, ang); pts.push({ ...p, back: Math.sin(ang) < 0 && Math.hypot(p.x - hole.x, p.y - hole.y) < hole.R * 1.02, near: 0.25 + 0.75 * t }); }
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { x: Float32Array.from(pts.map((p) => p.x)), y: pts.map((p) => p.y), at, long: at.at(-1)!, back: pts.map((p) => p.back), near: pts.map((p) => p.near), tall, round: at[round]! };
}
function read(w: Way, s: number) {
  let lo = 0, hi = w.at.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (w.at[m]! > s) hi = m; else lo = m; }
  const u = clamp((s - w.at[lo]!) / Math.max(1e-4, w.at[hi]! - w.at[lo]!));
  return { x: mix(w.x[lo]!, w.x[hi]!, u), y: mix(w.y[lo]!, w.y[hi]!, u), a: Math.atan2(w.y[hi]! - w.y[lo]!, w.x[hi]! - w.x[lo]!), back: w.back[lo]!, near: mix(w.near[lo]!, w.near[hi]!, u) };
}
/** Light that has to climb out: white or blue, then ember, then a dark red. */
export function redden(color: Color, k: number) {
  const a = color === 'w' ? [255, 246, 226] : [206, 220, 246], b = [224, 122, 66], c = [120, 32, 20], u = clamp(k) * 2;
  const m = (i: number) => Math.round(u < 1 ? mix(a[i]!, b[i]!, u) : mix(b[i]!, c[i]!, u - 1));
  return `rgb(${m(0)},${m(1)},${m(2)})`;
}
const N = 54, TOP = 4 + 30, FEET = 90 + 30;
/** `pic` is the piece in its box of 160, feet at 86 + 30; `u` 0..1 the whole fall: half of it is the way there, half the going round. */
export function paintThread(g: G, w: Way, pic: HTMLCanvasElement, cell: number, color: Color, u: number, slow = 0.5) {
  const px = pic.width / 160, there = w.round - w.tall, rest = w.long - w.round, rows: { s: number; thin: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const f = 1 - i / N, x = clamp(u * (1 + slow) - slow * (1 - f) * 0.9), a = clamp(x / 0.5) ** 2.5, b = clamp((x - 0.5) / 0.5);
    rows.push({ s: w.tall * f * (1 - a) + a * (w.tall + there * (0.94 + 0.06 * f)) + rest * (1 - (1 - b) ** 1.7), thin: (1 - a) ** 1.5 });
  }
  g.imageSmoothingQuality = 'high';
  // The thread: one line of light from the first of him to where he is still himself.
  const last = rows.findIndex((r) => r.thin > 0.13), from = rows[last < 0 ? N : last]!.s, to = Math.min(w.long, rows[0]!.s);
  if (to > from + 1) {
    const n = Math.min(260, Math.ceil((to - from) / 3)), at = Array.from({ length: n + 1 }, (_, i) => read(w, from + ((to - from) * i) / n));
    g.lineCap = g.lineJoin = 'round';
    for (const under of [true, false]) for (let i = 0; i < n; i++) {
      const p = at[i]!, q = at[i + 1]!, along = i / n;
      if (p.back || q.back) continue;
      const taper = cell * 0.085 * (1 - along * 0.55) * (1 - q.near * 0.45), width = Math.max(1.25, taper);
      g.globalAlpha = (under ? 0.5 : 0.96) * (q.near > 0.9 ? (1 - q.near) * 10 : 1);
      g.strokeStyle = under ? '#0b1022' : redden(color, clamp((q.near - 0.3) * 1.35)); g.lineWidth = under ? width + 2 : width;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    }
  }
  g.lineCap = 'butt';
  for (let i = N - 1; i >= 0; i--) {
    const a = rows[i]!, b = rows[i + 1]!, wide = (a.thin + b.thin) / 2, body = clamp((wide - 0.035) / 0.1);
    if (body <= 0) continue;
    const long = Math.max(0.4, a.s - b.s), m = read(w, (a.s + b.s) / 2), y0 = TOP + ((FEET - TOP) * i) / N, dh = (FEET - TOP) / N;
    g.save(); g.globalAlpha = body; g.translate(m.x, m.y); g.rotate(m.a + Math.PI / 2);
    g.drawImage(pic, 0, y0 * px, pic.width, dh * px, -0.8 * cell * wide, -long / 2 - 0.5, 1.6 * cell * wide, long + 1);
    g.restore();
  }
  g.globalAlpha = 1;
}
