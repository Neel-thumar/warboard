/** Where everything hangs, from the place of the board alone, so that the poster and every window get their own good sky. */
import type { At } from './board';
import type { Kind } from './bodies';
import type { Band, Hole } from './sky';

export type Orb = { id: string; kind: Kind; x: number; y: number; r: number; moon: number };
export type Plan = {
  hole: Hole; /** how the disc leans */ lean: number; band: Band; orbs: Orb[];
  galaxy: { x: number; y: number; r: number } | null; figures: { x: number; y: number; s: number }[];
  /** Outer edge of the sheet with the board. */ sheet: { x: number; y: number; w: number; h: number };
  /** Right end of the sky that is seen: beyond it the interface stands. */ right: number; tall: boolean;
};
/** `fallen`: captures so far. The hole grows a little with every one. */
export const grow = (fallen: number) => 1 + 0.72 * (1 - Math.exp(-fallen / 13));

export function planOf(w: number, h: number, at: At, room: number): Plan {
  const { x, y, cell } = at, size = cell * 8, tall = x < cell * 0.9, side = tall ? Math.min(room, Math.max(0, x - 1) / cell) : room;
  const m = room * cell, sheet = { x: x - side * cell, y: y - m, w: size + side * cell * 2, h: size + m * 2 };
  const right = Math.min(w, x * 2 + size), top = sheet.y, below = h - (sheet.y + sheet.h);
  if (tall) {
    // A phone: a strip of sky above the board, a smaller one below it.
    const big = w > 700, R = Math.max(9, Math.min(big ? 40 : 17, top * (big ? 0.17 : 0.13))), hy = Math.max(top * 0.66, top - R * 3);
    return {
      hole: { x: w * 0.7, y: hy, R }, lean: -0.3, band: { x: w * 0.6, y: top * 0.5, angle: 0.62, wide: w * 0.42, light: 0.85 }, tall, sheet, right: w,
      orbs: [{ id: 'ringed', kind: 'ringed', x: w * 0.6, y: sheet.y + sheet.h + Math.min(34, Math.max(12, below * 0.11)), r: Math.max(6, Math.min(big ? 26 : 12, below * (big ? 0.11 : 0.045))), moon: 1 }],
      galaxy: top > 90 ? { x: w * 0.93, y: top * 0.42, r: 15 } : null,
      figures: top > 105 ? [{ x: w * 0.09, y: top - 60, s: 52 }] : [],
    };
  }
  const left = sheet.x, gap = Math.max(0, right - sheet.x - sheet.w), R = Math.max(12, Math.min(cell * 0.5, left * 0.15));
  return {
    hole: { x: left * 0.47, y: h * 0.27, R }, lean: -0.34, tall, sheet, right,
    band: { x: left * 0.47, y: h * 0.27, angle: 0.72, wide: Math.max(cell * 3.4, h * 0.34), light: 1 },
    orbs: [
      { id: 'ringed', kind: 'ringed', x: left * 0.44, y: h * 0.83, r: Math.min(left * 0.17, cell * 0.62), moon: 1 },
      { id: 'rust', kind: 'rust', x: right - gap * 0.36, y: h * 0.8, r: Math.min(gap * 0.1, cell * 0.3), moon: 0 },
      { id: 'blue', kind: 'blue', x: right - gap * 0.66, y: h * 0.52, r: Math.min(gap * 0.055, cell * 0.17), moon: 0 },
    ],
    galaxy: { x: right - gap * 0.5, y: h * 0.17, r: Math.min(gap * 0.4, cell * 1.2) },
    figures: [{ x: left * 0.18, y: h * 0.5, s: Math.min(left * 0.56, h * 0.18) }, { x: right - gap * 0.8, y: h * 0.28 + gap * 0.18, s: Math.min(gap * 0.58, h * 0.17) }],
  };
}
