/** Chalk on slate: lines with a grain, which can be drawn up to any point. */
import type { PieceSymbol } from '@chess/core';
import { rng } from '../kit/timeline';

export type G = CanvasRenderingContext2D;
/** x, y, x, y ... */
export type Line = number[];
export const CHALK = '#f3efe2';

export const ring = (x: number, y: number, r: number, from = 0, turn = 1, n = 40): Line => {
  const out: Line = [];
  for (let i = 0; i <= n; i++) { const a = (from + (turn * i) / n) * Math.PI * 2 - Math.PI / 2; out.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  return out;
};
/** A star in one line: `n` points, `skip` at a time. */
export const star = (x: number, y: number, r: number, n: number, skip: number, turn = 0): Line => {
  const out: Line = [];
  for (let i = 0; i <= n; i++) { const a = ((i * skip) / n + turn) * Math.PI * 2 - Math.PI / 2; out.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  return out;
};
const length = (l: Line) => { let s = 0; for (let i = 2; i < l.length; i += 2) s += Math.hypot(l[i]! - l[i - 2]!, l[i + 1]! - l[i - 1]!); return s; };
const stuff = new Map<string, HTMLCanvasElement>(), patterns = new WeakMap<G, Map<string, CanvasPattern>>();
/** Chalk dust: a small tile in which the slate shows through the colour. */
function dust(color: string) {
  let c = stuff.get(color);
  if (c) return c;
  const n = 128, r = rng('dust'), rough = Array.from({ length: n * n }, () => r());
  stuff.set(color, (c = Object.assign(document.createElement('canvas'), { width: n, height: n })));
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, n, n);
  const d = g.getImageData(0, 0, n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const at = (i: number, j: number) => rough[((y + j + n) % n) * n + ((x + i + n) % n)]!;
    const v = at(0, 0) * 0.4 + (at(1, 0) + at(0, 1) + at(1, 1) + at(-1, 0) + at(0, -1)) * 0.12;
    d.data[(y * n + x) * 4 + 3] = v < 0.36 ? 60 : v < 0.45 ? 165 : 250;
  }
  g.putImageData(d, 0, 0);
  return c;
}
/** The colour as chalk; its grain is as fine as the screen, whatever the scale of the drawing. */
export function dusty(g: G, color = CHALK): CanvasPattern {
  let own = patterns.get(g);
  if (!own) patterns.set(g, (own = new Map()));
  let p = own.get(color);
  if (!p) own.set(color, (p = g.createPattern(dust(color), 'repeat')!));
  const m = g.getTransform(), k = 1.15 / Math.max(0.01, Math.hypot(m.a, m.b));
  p.setTransform(new DOMMatrix().scale(k * Math.max(1, devicePixelRatio * 0.8)));
  return p;
}

/** The part of the lines up to `u` (0..1 of their whole length) as one path, and the point where the chalk is now. */
export function trail(lines: readonly Line[], u: number) {
  const p = new Path2D(), tip = { x: lines[0]?.[0] ?? 0, y: lines[0]?.[1] ?? 0 };
  let left = u >= 1 ? Infinity : lines.reduce((s, l) => s + length(l), 0) * Math.max(0, u);
  for (const l of lines) {
    if (left <= 0) break;
    p.moveTo(l[0]!, l[1]!);
    for (let i = 2; i < l.length && left > 0; i += 2) {
      const dx = l[i]! - l[i - 2]!, dy = l[i + 1]! - l[i - 1]!, d = Math.hypot(dx, dy), k = d > left ? left / d : 1;
      tip.x = l[i - 2]! + dx * k; tip.y = l[i - 1]! + dy * k;
      p.lineTo(tip.x, tip.y);
      left -= d;
    }
  }
  return { path: p, tip };
}
/** Draws with chalk. `w` is the width in the units of the lines. Returns where the chalk is. */
export function chalk(g: G, lines: readonly Line[], w: number, u = 1, alpha = 1, color = CHALK) {
  const { path, tip } = trail(lines, u), a = g.globalAlpha;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = dusty(g, color);
  g.globalAlpha = a * alpha; g.lineWidth = w; g.stroke(path);
  g.globalAlpha = a;
  return tip;
}

const wave = (x0: number, y: number, x1: number, h: number, n: number): Line => {
  const out: Line = [];
  for (let i = 0; i <= n * 6; i++) out.push(x0 + ((x1 - x0) * i) / (n * 6), y + Math.sin((i / 6) * Math.PI * 2) * h);
  return out;
};
/** The sign each kind writes. Radius 1 round 0, 0. */
export const SIGIL: Record<PieceSymbol, Line[]> = {
  p: [ring(0, 0, 0.62), [-0.34, 0.16, 0, -0.32, 0.34, 0.16], [0, -0.3, 0, 0.36]],
  n: [star(0, 0, 1, 5, 2)],
  b: [ring(0, 0, 0.92, 0.1, 0.8), [-0.75, 0.75, 0.75, -0.75], ring(0.28, 0.28, 0.2)],
  r: [[-0.8, -0.8, 0.8, -0.8, 0.8, 0.8, -0.8, 0.8, -0.8, -0.8], [-0.8, -0.8, 0.8, 0.8], [0.8, -0.8, -0.8, 0.8]],
  q: [star(0, 0, 1, 7, 3), ring(0, 0, 0.36)],
  k: [ring(0, 0, 0.95), [0, -0.95, 0, 0.95], [-0.95, 0, 0.95, 0], ring(0, 0, 0.3)],
};
export const GRUMBLE: Line[] = [wave(-0.34, 0, 0.34, 0.07, 3)];
/** Small signs for the great circle on the floor: nobody can read them, and that is how it began. */
export const RUNES: Line[][] = [
  [[-0.5, 0.8, 0, -0.8, 0.5, 0.8], [-0.3, 0.2, 0.3, 0.2]], [ring(0, -0.3, 0.45), [0, 0.15, 0, 0.9], [-0.35, 0.55, 0.35, 0.55]],
  [[-0.5, -0.8, 0.5, -0.8, -0.5, 0.8, 0.5, 0.8]], [ring(0, 0, 0.7, 0.55, 0.6), [0, -0.8, 0, 0.3]], [[0, -0.9, 0, 0.9], [-0.5, -0.4, 0, 0, 0.5, -0.4], [-0.5, 0.2, 0, 0.6, 0.5, 0.2]],
  [star(0, 0, 0.8, 5, 2)], [[-0.6, 0.6, -0.2, -0.7, 0.2, 0.6, 0.6, -0.7]], [ring(0, 0, 0.75), ring(0, 0, 0.12)], [[-0.6, -0.6, 0.6, -0.6, 0, 0.8, -0.6, -0.6]],
];
/** Moves lines somewhere, larger and turned. */
export const put = (lines: readonly Line[], x: number, y: number, k: number, turn = 0): Line[] => {
  const c = Math.cos(turn) * k, s = Math.sin(turn) * k;
  return lines.map((l) => l.map((_, i) => (i % 2 ? y + l[i - 1]! * s + l[i]! * c : x + l[i]! * c - l[i + 1]! * s)));
};
