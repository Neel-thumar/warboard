/** The scroll as a composition: where the board lies, what the old painter left, and what each move adds. */
import type { Color, PieceSymbol, Square } from '@chess/core';
import { rng } from '../kit/timeline';
import type { Insets } from '../types';
import type { Stroke } from './brush';
import { GAIT } from './figures';
import type { Land, Path, Sheet } from './painter';

export type Layout = {
  w: number; h: number;
  /** Board corner and size of a square. */
  x: number; y: number; s: number;
  flipped: boolean;
  /** Desktop is a handscroll that opens sideways, a phone is a hanging scroll. */
  across: boolean;
  sheet: Sheet['sheet'];
  /** Resting place of both rolls and their radii. */
  roll: Sheet['roll'];
};

export function layout(w: number, h: number, i: Insets, flipped: boolean): Layout {
  const across = w > h * 1.05;
  const frame = across ? 16 : 0;
  const room = { x: i.left, y: Math.max(i.top, frame), w: w - i.left - i.right, h: h - Math.max(i.top, frame) - Math.max(i.bottom, frame) };
  const s = Math.max(20, Math.floor(Math.min(room.w, room.h) / 8 * 2) / 2);
  const y = room.y + (room.h - s * 8) * (across ? 0.5 : 0.62);
  return {
    w, h, s, flipped, across,
    x: Math.round(room.x + (room.w - s * 8) / 2), y: Math.round(y),
    sheet: across ? [0, frame, w, h - frame] : [-9, 0, w + 9, h],
    roll: across ? [13, w - 13, 12, 12] : [-1, h - 6, 5, 9],
  };
}

const FILES = 'abcdefgh';
export function centre(l: Layout, sq: Square) {
  const f = FILES.indexOf(sq[0]!);
  const r = Number(sq[1]) - 1;
  const [c, d] = l.flipped ? [7 - f, r] : [f, 7 - r];
  return { x: l.x + (c + 0.5) * l.s, y: l.y + (d + 0.5) * l.s };
}
export function squareAt(l: Layout, x: number, y: number): Square | null {
  let c = Math.floor((x - l.x) / l.s);
  let d = Math.floor((y - l.y) / l.s);
  const slack = 0.3;
  const [fx, fy] = [(x - l.x) / l.s, (y - l.y) / l.s];
  if (fx < -slack || fy < -slack || fx > 8 + slack || fy > 8 + slack) return null;
  c = Math.min(7, Math.max(0, c));
  d = Math.min(7, Math.max(0, d));
  return `${FILES[l.flipped ? 7 - c : c]}${l.flipped ? d + 1 : 8 - d}` as Square;
}

/** One row of the board: four pulls of a wide flat brush, in the direction a hand would go. Origin: left end of the row. */
export function rowOfSquares(row: number): Stroke[] {
  const r = rng(`row${row}`);
  const out: Stroke[] = [];
  const back = row % 2 === 1;
  for (let k = 0; k < 4; k++) {
    const c = back ? 7 - k * 2 - (row % 2 ? 1 : 0) : k * 2 + (row % 2 ? 0 : 1);
    const j = () => (r() - 0.5) * 0.022;
    const [a, b] = back ? [c + 0.985, c + 0.015] : [c + 0.015, c + 0.985];
    out.push({
      p: [a + j(), -0.5 + j(), 0.482, c + 0.5, -0.5 + j(), 0.485 + j() * 0.5, b + j(), -0.5 + j(), 0.482],
      tone: 0.27 + r() * 0.06, fade: 0.22 + r() * 0.05, wet: 0.75, dry: 0, dryEnd: 0.14, flat: [1, 1], seed: row * 9 + k, step: k,
    });
  }
  return out;
}

export type Growth = { strokes: Stroke[]; x: number; y: number; scale: number } | { land: Land };

/** What the old painter finished: one far range, broken off in the middle of a line. */
export function unfinished(l: Layout): Growth[] {
  const s = l.s;
  const at = l.across ? { x: 26, y: l.h * 0.36, w: l.x - 26 - s * 0.1, h: s * 1.7 } : { x: -s * 0.6, y: l.y + s * 0.1, w: s * 6.4, h: s * 1.75 };
  return [{ land: { ...at, unit: s, seed: 2.4, tone: 0.5, age: 1, shape: [0, 0.36, 0.25, 0.62] } }];
}

function reeds(seed: string, tone: number, n: number): Stroke[] {
  const r = rng(seed);
  const wind = 0.25 + r() * 0.2;
  const out: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * 1.15;
    const h = 0.6 + r() * 0.95;
    const b = wind * (0.5 + r()) * h;
    out.push({ p: [x, -0.02, 0.01, x + b * 0.12, h * 0.45, 0.019, x + b * 0.45, h * 0.85, 0.012, x + b, h, 0.003], tone: tone * (0.45 + r() * 0.8), dry: 0.12, dryEnd: 0.45, wet: 0.2 });
    // Blades leave the stem at any height, and one of them always breaks.
    for (let k = 0; k < 1 + r() * 2; k++) {
      const u = 0.12 + r() * 0.6;
      const f = r() < 0.86 ? 1 : -1;
      const [bx, by, reach] = [x + b * u * u, h * u, (0.22 + r() * 0.3) * f];
      out.push({ p: [bx, by, 0.007, bx + reach * 0.4, by + 0.1 + r() * 0.1, 0.02, bx + reach, by + (r() - 0.6) * 0.22, 0.003], tone: tone * (0.5 + r() * 0.5), dry: 0.2, dryEnd: 0.55, wet: 0.2 });
    }
  }
  out.push({ p: [-0.6, -0.05, 0.004, 0, -0.07, 0.02, 0.75, -0.05, 0.003], tone: tone * 0.35, dry: 0.45, dryEnd: 0.6, wet: 0.2 });
  return out;
}

/** A bird is three touches; what makes it fly is the gap between them. */
function bird(seed: string, tone: number, size: number): Stroke[] {
  const r = rng(seed);
  const up = 0.32 + r() * 0.25;
  const z = size;
  return [
    { p: [0.03 * z, 0, 0.012 * z, 0.16 * z, up * 0.75 * z, 0.05 * z, 0.4 * z, up * z, 0.028 * z, 0.66 * z, up * 0.72 * z, 0.003], tone, dry: 0.15, dryEnd: 0.6, wet: 0.2 },
    { p: [-0.03 * z, 0.01, 0.012 * z, -0.2 * z, up * 0.5 * z, 0.045 * z, -0.44 * z, up * 0.6 * z, 0.022 * z, -0.62 * z, up * 0.25 * z, 0.003], tone: tone * 0.8, dry: 0.2, dryEnd: 0.65, wet: 0.2 },
    { p: [-0.22 * z, -0.07 * z, 0.006 * z, 0, 0, 0.034 * z, 0.16 * z, 0.05 * z, 0.018 * z, 0.32 * z, 0.045 * z, 0.004], tone: tone * 1.1, dry: 0.1, wet: 0.2 },
  ];
}

/** A heron is a bird with a sentence before it and one behind: the folded neck and the long legs. */
function heron(seed: string, tone: number, z: number): Stroke[] {
  return [
    ...bird(seed, tone, z),
    { p: [0.2 * z, 0.045 * z, 0.026 * z, 0.32 * z, 0.0, 0.022 * z, 0.4 * z, 0.07 * z, 0.02 * z, 0.5 * z, 0.075 * z, 0.018 * z, 0.68 * z, 0.045 * z, 0.002], tone: tone * 1.1, dry: 0.05, dryEnd: 0.2, wet: 0.15 },
    { p: [-0.18 * z, -0.06 * z, 0.012 * z, -0.45 * z, -0.13 * z, 0.009 * z, -0.72 * z, -0.16 * z, 0.004], tone: tone * 0.8, dry: 0.15, dryEnd: 0.45, wet: 0.1 },
  ];
}
/**
 * Where a fallen piece goes. Pawns become reeds, now and then a small bird; horses a ridge; herons fly;
 * walls a crag; the first queen the moon, the second its light on the water. The file decides left or right, the colour how dark it is.
 */
export function growth(l: Layout, id: string, type: PieceSymbol, color: Color, square: Square, n: number, moon?: { square: Square; n: number }): Growth {
  const r = rng(`${id}${square}${n}`);
  const twin = type === 'q' && moon;
  const [sq, turn] = twin ? [moon.square, moon.n] : [square, n];
  const fx = (l.flipped ? 7 - FILES.indexOf(sq[0]!) : FILES.indexOf(sq[0]!)) / 7;
  // Half by file, half by turn, so that a crowded square does not make a crowded sky.
  const u = (fx * 0.3 + ((turn * 0.618 + 0.13) % 1) * 0.7);
  const tone = color === 'b' ? 1.4 : 0.7;
  const high = !twin && (type === 'n' || type === 'r' || type === 'b' || type === 'q' || (type === 'p' && n % 4 === 3));
  let x: number;
  let y: number;
  let scale = l.s;
  if (l.across) {
    const left = u < 0.5;
    const [a, b] = left ? [60, l.x - l.s * 0.9] : [l.x + l.s * 8.9, l.w - 60];
    x = a + (b - a) * (left ? u * 2 : (u - 0.5) * 2);
    y = l.h * (type === 'b' || (type === 'p' && high) ? 0.12 + r() * 0.16 : type === 'q' ? (twin ? 0.76 : 0.2) : type === 'n' ? 0.4 + r() * 0.1 : type === 'r' ? 0.5 + r() * 0.1 : 0.8 + r() * 0.13);
    scale *= type === 'p' && !high ? 1.25 : 1.1;
  } else {
    x = l.w * (0.06 + 0.88 * u);
    const top = l.y;
    y = high ? (type === 'b' || type === 'p' ? top * (0.4 + r() * 0.25) : type === 'q' ? top * 0.48 : top - l.s * (type === 'r' ? 0.02 : 0.12))
      : l.y + l.s * 8 + l.s * (1.6 + r() * 1.1);
  }
  if (twin) {
    const [w, h] = [(l.across ? 3.5 : 4.6) * scale, 1.9 * scale];
    if (l.across) x = x < l.w / 2 ? Math.min(x, l.x - w / 2 - 4) : Math.max(x, l.x + 8 * l.s + w / 2 + 4);
    return { land: { x: x - w / 2, y: (l.across ? y : y - l.s * 0.2) + h / 2, w, h, unit: scale, seed: 1 + r() * 20, tone: tone * 0.5, age: 1, shape: [2, 0.5, 0, 2] } };
  }
  if (type === 'n' || type === 'r' || type === 'q') {
    const s = scale;
    const [w0, h] = type === 'q' ? [3.4 * s, 2.7 * s] : type === 'n' ? [(4.4 + r() * 1.6) * s, (1.15 + r() * 0.4) * s] : [(2.5 + r() * 0.7) * s, (1.35 + r() * 1.15) * s];
    const seed = 1 + r() * 20;
    const peak = 0.28 + r() * 0.44;
    // On a wide table the land stays beside the board.
    const side = l.x - 30;
    const w = l.across && type !== 'q' ? Math.min(w0, side) : w0;
    if (l.across && type !== 'q') {
      const lo = x < l.w / 2 ? 22 : l.x + 8 * l.s + 8;
      x = Math.min(lo + side - w * (1 - peak), Math.max(lo + w * peak, x));
    }
    // The moon stands with its middle at y, mountains with their feet.
    const foot = type === 'q' ? y + h / 2 : y;
    return { land: { x: x - w * (type === 'q' ? 0.5 : peak), y: foot, w, h, unit: s, seed, tone: type === 'q' ? tone * 0.42 : tone * (type === 'r' ? 0.85 : 0.6), age: 1, shape: [type === 'q' ? 1 : 0, peak, type === 'r' ? 0.7 + r() * 0.3 : 0.15 + r() * 0.3, 2] } };
  }
  const strokes = type === 'p' ? (high ? bird(id, tone, 0.55) : reeds(id, tone, 3 + Math.floor(r() * 3))) : heron(id, tone * 1.3, 1.05);
  return { strokes, x, y, scale };
}

/** The way a figure travels, in CSS pixels from foot to foot. */
export function pathOf(l: Layout, type: PieceSymbol, from: { x: number; y: number }, to: { x: number; y: number }, seed: string): Path {
  const g = GAIT[type];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const d = Math.hypot(dx, dy) || 1;
  const side = rng(seed)() < 0.5 ? -1 : 1;
  const [nx, ny] = [(-dy / d) * g.sway * l.s * side, (dx / d) * g.sway * l.s * side];
  const up = -g.rise * l.s;
  // A queen crosses her own line once; everybody else bows to one side.
  const second = type === 'q' ? -1 : 1;
  return [from.x, from.y, from.x + dx * 0.3 + nx, from.y + dy * 0.3 + ny + up,
    from.x + dx * 0.7 + nx * second, from.y + dy * 0.7 + ny * second + up, to.x, to.y];
}

/** The faint line a move leaves: the same path, a brush that has almost nothing left. Origin: `from`. */
export function pathTrace(l: Layout, type: PieceSymbol, path: Path, seed: number): Stroke[] {
  const t = GAIT[type].trace;
  const p: number[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const u = 0.06 + (0.88 * i) / n;
    const m = 1 - u;
    const at = (o: 0 | 1) => m * m * m * path[o]! + 3 * m * m * u * path[2 + o]! + 3 * m * u * u * path[4 + o]! + u * u * u * path[6 + o]!;
    p.push((at(0) - path[0]) / l.s, -(at(1) - path[1]) / l.s, t.w * (type === 'r' ? 1 : 0.5 + 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.15))));
  }
  return [{ p, tone: t.tone, fade: t.tone * 0.6, dry: t.dry, dryEnd: t.dry + 0.16, wet: 0.15, flat: type === 'r' ? [1, 1] : [0, 0], seed }];
}

/** Drops thrown by a blow, in the direction it came from. Origin: the point of contact. */
export function splash(seed: string, dir: { x: number; y: number }, tone: number, n: number): Stroke[] {
  const r = rng(seed);
  const a0 = Math.atan2(-dir.y, dir.x);
  const out: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (r() - 0.5) * (r() < 0.25 ? 5 : 1.9);
    const d = 0.42 + r() ** 1.6 * 1.25;
    const w = 0.012 + 0.034 * r() ** 2.5 * (1.7 - d * 0.6);
    const tail = 0.02 + r() * 0.09 * d;
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d];
    out.push({ p: [x, y, w * 0.45, x + Math.cos(a) * tail, y + Math.sin(a) * tail, w], tone: tone * (0.5 + r() * 0.8), wet: 0.5, step: Math.floor(d * 4), seed: i + 1 });
  }
  return out;
}
