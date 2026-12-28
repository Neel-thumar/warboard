/**
 * Every piece as a list of toy bricks, from the ground up. Data only (no three.js, no DOM): the 3D world, the drawings in the
 * interface and the first page all build from it, so a piece is the same everywhere and really comes apart.
 * Lengths are in studs (the distance between two knobs); heights `h` and `y` in plates (0.4 studs), as in real sets.
 * One square of the board is 5 studs wide. +x is where a piece looks.
 */
import type { Color, PieceSymbol } from '@chess/core';

export const PLATE = 0.4, STUDS = 5;
/** main, second, accent, deep (eyes, slits). */
export type Tone = 0 | 1 | 2 | 3;
export type Kind =
  /** `a` = diameter below, `b` = diameter above. `studs`: knobs on top. */
  | 'round' | 'cone' | 'dome' | 'ball'
  /** `a` along x, `b` along z. A slope falls from full height to a low edge towards +x. */
  | 'box' | 'slope'
  /** The bishop's hat: a pointed egg, `a` wide. */
  | 'mitre';
export type Part = { kind: Kind; a: number; b: number; h: number; x: number; y: number; z: number; turn?: number; lean?: number; tone: Tone; studs?: boolean;
  /** So many knobs in a circle on its rim, around what stands on it. */ rim?: number };

const p = (kind: Kind, a: number, b: number, h: number, y: number, tone: Tone, more: Partial<Part> = {}): Part => ({ kind, a, b, h, x: 0, y, z: 0, tone, ...more });
const ring = (n: number, r: number, from: number, make: (x: number, z: number, turn: number) => Part) =>
  Array.from({ length: n }, (_, i) => { const t = from + (i / n) * Math.PI * 2; return make(Math.cos(t) * r, Math.sin(t) * r, -t); });

/** Bottom to top: the order in which it is built, and the order in which a burst goes off from above. */
export const BUILD: Record<PieceSymbol, Part[]> = {
  p: [
    p('round', 3.8, 3.8, 1, 0, 0, { rim: 10 }), p('round', 2.7, 2.7, 1, 1, 1), p('cone', 2.4, 1.7, 3, 2, 0),
    p('round', 2.7, 2.7, 1, 5, 2), p('ball', 2.5, 2.5, 6.1, 5.75, 0),
  ],
  r: [
    p('round', 4.2, 4.2, 1, 0, 0), p('round', 3.7, 3.7, 1, 1, 1),
    // Laid like a wall: every course crosses the one below.
    p('box', 1.3, 2.6, 2, 2, 0, { x: -0.65 }), p('box', 1.3, 2.6, 2, 2, 0, { x: 0.65 }), p('box', 2.6, 1.3, 2, 4, 0, { z: -0.65 }), p('box', 2.6, 1.3, 2, 4, 0, { z: 0.65 }),
    p('box', 1.3, 2.6, 2, 6, 0, { x: -0.65 }), p('box', 1.3, 2.6, 2, 6, 0, { x: 0.65 }),
    p('round', 3.2, 3.2, 1, 8, 2), p('round', 3.8, 3.8, 1, 9, 1), p('round', 3.8, 3.8, 1, 10, 0),
    ...ring(6, 1.42, Math.PI / 6, (x, z, turn) => p('box', 0.86, 0.98, 2, 11, 0, { x, z, turn })),
  ],
  n: [
    p('round', 4.2, 4.2, 1, 0, 0), p('round', 3.7, 3.7, 1, 1, 1),
    p('box', 2.9, 2, 2, 2, 0, { x: -0.25 }), p('box', 2.3, 1.8, 2, 4, 0, { x: -0.5 }), p('slope', 0.75, 1.8, 2, 4, 0, { x: 1.02 }),
    p('box', 1.9, 1.7, 2, 6, 0, { x: -0.6 }), p('box', 2.1, 1.75, 1, 8, 2, { x: -0.4 }),
    // Head, cheek and a long nose that looks a little down.
    p('box', 2, 1.7, 3, 9, 0, { x: -0.25 }), p('box', 1.5, 1.35, 1.7, 8.6, 0, { x: 1.5 }), p('slope', 1.5, 1.35, 1.7, 10.3, 0, { x: 1.5 }), p('box', 0.35, 1.45, 1.8, 8.5, 1, { x: 2.42 }),
    p('slope', 1.1, 1.2, 1, 12, 0, { x: 0.2 }),
    p('cone', 0.66, 0.16, 2.6, 12, 0, { x: -0.72, z: 0.5 }), p('cone', 0.66, 0.16, 2.6, 12, 0, { x: -0.72, z: -0.5 }),
    // The mane goes down its neck in steps.
    p('box', 0.7, 0.8, 2.8, 10.9, 1, { x: -1.6 }), p('box', 0.7, 0.8, 2.6, 8.2, 1, { x: -1.78 }), p('box', 0.7, 0.8, 2.6, 5.5, 1, { x: -1.92 }), p('box', 0.7, 0.8, 2.4, 3, 1, { x: -2.02 }),
    p('round', 0.52, 0.52, 0.35, 11, 3, { x: 0.32, z: 0.86, lean: 1 }), p('round', 0.52, 0.52, 0.35, 11, 3, { x: 0.32, z: -0.86, lean: -1 }),
  ],
  b: [
    p('round', 4, 4, 1, 0, 0, { rim: 10 }), p('round', 2.9, 2.9, 1, 1, 1), p('cone', 2.7, 1.9, 4, 2, 0), p('round', 1.9, 1.9, 3, 6, 0),
    p('round', 3, 3, 1, 9, 2), p('round', 2.3, 2.3, 1, 10, 1), p('mitre', 2.6, 2.6, 7, 11, 0), p('ball', 0.86, 0.86, 2.1, 17.4, 2),
  ],
  q: [
    p('round', 4.4, 4.4, 1, 0, 0, { rim: 12 }), p('round', 3.3, 3.3, 1, 1, 1), p('cone', 3.1, 2.1, 5, 2, 0), p('round', 2.1, 2.1, 3, 7, 0),
    p('round', 3.1, 3.1, 1, 10, 2), p('round', 2.4, 2.4, 1, 11, 1), p('cone', 2.3, 3.5, 4, 12, 0),
    ...ring(8, 1.42, 0, (x, z, turn) => p('cone', 0.82, 0.3, 2.4, 16, 0, { x, z, turn })), p('ball', 1.5, 1.5, 3.4, 15.6, 2),
  ],
  k: [
    p('round', 4.4, 4.4, 1, 0, 0, { rim: 12 }), p('round', 3.4, 3.4, 1, 1, 1), p('cone', 3.2, 2.3, 6, 2, 0), p('round', 2.3, 2.3, 3, 8, 0),
    p('round', 3.3, 3.3, 1, 11, 2), p('round', 2.6, 2.6, 1, 12, 1), p('cone', 2.4, 3.4, 4, 13, 0), p('dome', 3, 3, 2.4, 17, 0),
    p('box', 0.66, 0.66, 5, 19, 2), p('box', 0.66, 2, 1.6, 21.2, 2),
  ],
};

/** Height of a piece in studs. */
export const TALL: Record<PieceSymbol, number> = { p: 4.75, r: 5.2, n: 5.9, b: 7.8, q: 7.6, k: 9.6 };

/** Plastic, a little warmer and calmer than in the shop. sRGB. */
export const TONES: Record<Color, [string, string, string, string]> = {
  w: ['#f1ece0', '#d3c09a', '#dcae4a', '#3a3630'],
  b: ['#38415a', '#60728f', '#a5452f', '#e9dcc0'],
};
export const BOARD = { light: '#e2d9c2', dark: '#7d9c94', rim: '#a9805a' };
