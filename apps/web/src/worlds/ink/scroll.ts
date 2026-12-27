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
  /** Where the lower margin with the writing begins (phone). */
  low: number;
  /** Where the upper margin with the writing ends (phone). */
  high: number;
  /** For the finished picture: the board is a plain that lies back. Height of the plain against its width. */
  plain?: number;
};

export function layout(w: number, h: number, i: Insets, flipped: boolean): Layout {
  const across = w > h * 1.05;
  const frame = across ? 16 : 0;
  const room = { x: i.left, y: Math.max(i.top, frame), w: w - i.left - i.right, h: h - Math.max(i.top, frame) - Math.max(i.bottom, frame) };
  const s = Math.max(20, Math.floor(Math.min(room.w, room.h) / 8 * 2) / 2);
  const y = room.y + (room.h - s * 8) * 0.5;
  return {
    w, h, s, flipped, across,
    x: Math.round(room.x + (room.w - s * 8) / 2), y: Math.round(y),
    low: h - i.bottom, high: i.top,
    // The paper of a hanging scroll goes on beside the picture, so that a close look at the a- or h-file finds paper.
    sheet: across ? [0, frame, w, h - frame] : [-w, 0, w * 2, h],
    roll: across ? [13, w - 13, 12, 12] : [-1, h - 6, 5, 9],
  };
}

const FILES = 'abcdefgh';
/** How large things are on this square: 1, but smaller far away in the finished picture. */
export function depth(l: Layout, sq: Square) {
  if (!l.plain) return 1;
  const r = Number(sq[1]) - 1;
  return near(l, (l.flipped ? r : 7 - r) + 0.5);
}
/** For the finished picture: how wide a square of this row is, and how much flatter than wide. */
export function furrow(l: Layout, row: number) {
  const [a, b] = [place(l, 0, row), place(l, 0, row + 1)];
  const scale = l.s * near(l, row + 0.5);
  return { x: place(l, 0, row + 0.5).x, y: a.y, scale, flat: (b.y - a.y) / scale };
}
const near = (l: Layout, row: number) => (l.plain ? 0.62 + 0.38 * (row / 8) : 1);
/** A point of the board, in squares from its upper left corner. */
export function place(l: Layout, col: number, row: number) {
  if (!l.plain) return { x: l.x + col * l.s, y: l.y + row * l.s };
  const v = row / 8;
  return { x: l.x + 4 * l.s + (col - 4) * l.s * near(l, row), y: l.y + l.s * 8 * l.plain * (0.72 * v + 0.28 * v * v) };
}
export function centre(l: Layout, sq: Square) {
  const f = FILES.indexOf(sq[0]!);
  const r = Number(sq[1]) - 1;
  const [c, d] = l.flipped ? [7 - f, r] : [f, 7 - r];
  return place(l, c + 0.5, d + 0.5);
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

/** Where his line stops, as a share of the whole range. */
const BREAK = 0.4;
/** On a wide table the names stand in the corners of the left margin: the land lies between them. */
const corner = (l: Layout) => (l.h < 520 ? 126 : 150);

/** What the old painter left: one range, broken off in the middle of a line. It never touches the board: above it, or in the left margin. `done` 0..1. */
export function range(l: Layout, done: number): Land {
  const s = l.s;
  const w = l.x - 34;
  const tall = Math.min(w * 0.5, l.h * 0.2);
  const at = l.plain ? { x: -10, y: l.y + s * 0.25, w: l.w + 20, h: l.h * 0.34, unit: s }
    : l.across ? { x: 24, y: Math.max(l.h * 0.38, corner(l) + tall * 1.12), w, h: tall, unit: w / 7.5 }
    : { x: -s * 0.5, y: l.y + s * 0.15, w: l.w + s, h: Math.min(s * 2.6, l.y * 0.62, (l.y + s * 0.15 - l.high) / 1.08), unit: s };
  return { ...at, seed: 2.4, tone: 0.62, age: 1, shape: [0, BREAK, -0.35, BREAK + (1.2 - BREAK) * done] };
}
/** Before the game: the scroll lies rolled up in whatever room is free, a hand's breadth open at the old painter's hill. */
export type Rest = { w: number; h: number; sheet: Sheet['sheet']; roll: Sheet['roll']; tilt: [number, number, number]; brush: [number, number, number, number]; land: Land };
export function lying(l: Layout, i: Insets): Rest {
  const old = range(l, 0);
  const room = { w: l.w - i.left - i.right, h: l.h - i.top - i.bottom };
  const cx = i.left + room.w / 2;
  const lay = (x: number, y: number, w: number, h: number): Land => ({ ...old, x, y, w, h, unit: (w * old.unit) / old.w });
  if (l.across) {
    // The way back is a slip in the upper left corner, the brush lies below.
    const tall = Math.min(room.h * 0.52, room.w * 0.62);
    const wide = Math.min(room.w * 0.76, tall * 1.5);
    const y = i.top + (room.h - tall) / 2 + room.h * 0.01;
    const r = Math.max(13, tall * 0.085);
    const [a, b] = [cx - wide / 2 + 8, cx + wide / 2 - r];
    const open = b - r - a - 8;
    return {
      w: l.w, h: l.h, sheet: [a - 8, y, b + r, y + tall], roll: [a, b, Math.max(7, r * 0.5), r], tilt: [-0.035, cx, y + tall / 2],
      brush: [cx + wide * 0.42, y + tall * 1.2, cx - wide * 0.3, y + tall * 1.13],
      land: lay(a + 10, y + tall * 0.74, open - 6, Math.min(tall * 0.5, open * 0.42)),
    };
  }
  const top = i.top + Math.min(56, room.h * 0.25);
  const tall = Math.min(i.top + room.h - 20 - top, room.w * 0.46);
  const y = top + (i.top + room.h - 20 - top - tall) / 2;
  const wide = Math.min(room.w * 0.7, tall * 2.5);
  const x = cx - wide / 2 - room.w * 0.05;
  const r = Math.max(10, tall * 0.13);
  const [a, b] = [y + 7, y + tall - r];
  const open = b - r - a - 7;
  return {
    w: l.w, h: l.h, sheet: [x, a, x + wide, b], roll: [a, b, Math.max(6, r * 0.5), r], tilt: [-0.03, x + wide / 2, y + tall / 2],
    brush: [x + wide + room.w * 0.085, y + tall * 0.98, x + wide + room.w * 0.125, y - tall * 0.02],
    land: lay(x + 4, b - r - open * 0.12, wide - 8, Math.min(open * 0.74, wide * 0.26)),
  };
}

/** Where the seal belongs: beside the painting, never on it. Centre and size. */
export function sealAt(l: Layout): [number, number, number] {
  const { s } = l;
  if (l.plain) return [l.w * 0.9, l.h * 0.9, l.w * 0.075];
  if (l.across) {
    // In the left margin beside the board, above the lower name: the card of the ending comes from the right.
    const size = Math.min(s * 0.95, l.x * 0.28);
    // In a film there is no name, but a dark bar that ends at `low`.
    return [l.x - size * 0.5 - 22, Math.min(l.h - (l.h < 520 ? 128 : 158), l.low - 18) - size * 0.5, size];
  }
  // In the corner of the sky: the card comes from below, the film darkens the top, and the tools end at `high`.
  const top = Math.max(l.high, l.h * 0.095);
  const size = Math.max(20, Math.min(s * 0.8, (l.y - top) * 0.88));
  return [l.w - size * 0.5 - 8, Math.min(top + size * 0.62, l.y - size * 0.55), size];
}
/** The shore below, laid in the arrival: the lower paper is water before it is anything else. */
export function shore(l: Layout): Growth[] {
  const y = l.y + l.s * 8;
  if (l.across || l.low - y < l.s * 0.8) return [];
  const s = Math.min(l.s, (l.low - y) / 1.5);
  const k = l.w / 8.1 / s;
  const wave = (a: number, b: number, h: number, w: number): number[] => [a * k, h, 0.002, (a + (b - a) * 0.3) * k, h + 0.03, w, (a + (b - a) * 0.7) * k, h - 0.02, w * 0.7, b * k, h + 0.01, 0.002];
  return [{
    x: 0, y: l.low - s * 0.05, scale: s,
    strokes: [
      { p: wave(4.4, 8.1, 0.12, 0.022), tone: 0.42, dry: 0.42, dryEnd: 0.6, wet: 0.1, step: 0 },
      { p: wave(5.3, 7.4, -0.12, 0.016), tone: 0.36, dry: 0.44, dryEnd: 0.62, wet: 0.1, step: 1 },
      { p: wave(0.3, 1.9, -0.35, 0.018), tone: 0.36, dry: 0.42, dryEnd: 0.62, wet: 0.1, step: 1 },
      // One reed, and its first bend. The others will come.
      { p: [7.0 * k, 0.05, 0.01, 7.0 * k + 0.06, 0.6, 0.02, 7.0 * k + 0.2, 1.05, 0.014, 7.0 * k + 0.5, 1.3, 0.003], tone: 1.0, dry: 0.12, dryEnd: 0.5, wet: 0.2, step: 2 },
      { p: [7.0 * k + 0.09, 0.68, 0.008, 7.0 * k + 0.28, 0.8, 0.02, 7.0 * k + 0.55, 0.66, 0.003], tone: 0.8, dry: 0.2, dryEnd: 0.55, wet: 0.2, step: 3 },
    ],
  }];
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
/** Everything that grows is drawn at the scale of the land, which is not that of the board in the finished picture. */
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
  if (l.plain) {
    scale = l.w / 9.5;
    x = l.w * (0.06 + 0.88 * u);
    const foot = l.y + l.s * 0.3;
    y = type === 'b' || (type === 'p' && high) ? l.h * (0.1 + r() * 0.13) : type === 'q' ? (twin ? l.h * 0.93 : l.h * 0.15)
      : type === 'n' ? foot - r() * scale * 0.3 : type === 'r' ? foot + scale * 0.1 : l.h * (0.955 + r() * 0.03);
    // Reeds keep to the sides of the water, so the path stays open.
    if (type === 'p' && !high) x = u < 0.5 ? l.w * (0.03 + u * 0.44) : l.w * (0.97 - (1 - u) * 0.44);
  } else if (l.across) {
    // Everything has its own place, so that no bird sits on the moon and no mountain hides the peak that is still missing:
    // the moon far right, birds beside it or over the first hill, reeds above the writing and beside the seal.
    const reed = type === 'p' && !high;
    const bird = type === 'b' || (type === 'p' && high);
    const left = u < (bird ? 0.3 : 0.5) && type !== 'q';
    const share = left ? u / (bird ? 0.3 : 0.5) : bird ? (u - 0.3) / 0.7 : (u - 0.5) * 2;
    const [a, b] = left ? [60, l.x - l.s * (reed ? 2.2 : 0.9)] : [l.x + l.s * 8.9, l.w - 60];
    x = a + Math.max(0, b - a) * (type === 'q' ? 0.6 + 0.4 * u : bird ? share * 0.36 : share);
    const far = range(l, 0);
    y = bird ? (left ? corner(l) + l.h * r() * 0.05 : l.h * (0.14 + r() * 0.2)) : type === 'q' ? l.h * (twin ? 0.7 : 0.2)
      : type === 'n' ? far.y + l.h * ((left ? 0.11 : 0.06) + r() * 0.08) : type === 'r' ? far.y + l.h * ((left ? 0.15 : 0.12) + r() * 0.08) : l.h - corner(l) - l.h * (0.02 + r() * 0.05);
    if (left && !reed && !bird) {
      // The land ends above the seal.
      const [, at, size] = sealAt(l);
      y = Math.min(y, at - size / 2 - 5);
    }
    scale *= reed ? 1 : 1.1;
  } else {
    x = l.w * (0.06 + 0.88 * u);
    const top = l.y;
    // The sky is what the names leave of it, and its right corner belongs to the seal.
    const sky = top - l.high;
    if (high && type !== 'n' && type !== 'r') x = Math.min(x, l.w - l.s * 2);
    if (type === 'q') scale = Math.min(l.s, sky / 1.5);
    y = high ? (type === 'b' || type === 'p' ? l.high + sky * (0.18 + r() * 0.28) : type === 'q' ? l.high + sky * 0.36 : top - l.s * (type === 'r' ? 0.22 : 0.2))
      : l.low - l.s * (0.06 + r() * 0.24);
    // The reeds are as tall as the strip of water allows.
    if (!high) scale = Math.min(l.s, Math.max(l.s * 0.4, (l.low - l.y - l.s * 8) / 1.5));
  }
  if (twin) {
    const [w, h] = [(l.across ? 3.5 : 4.6) * scale, 1.9 * scale];
    if (l.across && !l.plain) x = x < l.w / 2 ? Math.min(x, l.x - w / 2 - 4) : Math.max(x, l.x + 8 * l.s + w / 2 + 4);
    return { land: { x: x - w / 2, y: (l.across || l.plain ? y : (l.low + l.y + l.s * 8) / 2) + h / 2, w, h, unit: scale, seed: 1 + r() * 20, tone: tone * 0.5, age: 1, shape: [2, 0.5, 0, 2] } };
  }
  if (type === 'n' || type === 'r' || type === 'q') {
    const s = scale;
    const [w0, h0] = type === 'q' ? [3.4 * s, 2.7 * s] : type === 'n' ? [(4.4 + r() * 1.6) * s, (1.15 + r() * 0.4) * s] : [(2.5 + r() * 0.7) * s, (1.35 + r() * 1.15) * s];
    // Under a low sky the mountains are low.
    const far = l.across && !l.plain && x < l.w / 2 ? range(l, 0) : null;
    const h = far && type !== 'q' ? Math.min(h0, Math.max(0.6 * s, y - far.y + far.h * 0.15)) : type === 'q' || l.across ? h0 : Math.min(h0, Math.max(0.7 * s, (y - l.high) / 1.15));
    const seed = 1 + r() * 20;
    const peak = 0.28 + r() * 0.44;
    // On a wide table the land stays beside the board.
    const side = l.x - 30;
    const w = l.across && !l.plain && type !== 'q' ? Math.min(w0, side) : w0;
    if (l.across && !l.plain && type !== 'q') {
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
