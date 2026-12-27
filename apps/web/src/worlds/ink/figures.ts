/**
 * The cast, stroke by stroke. The same hand paints both armies with two loads of the brush:
 * the black army with a full brush; the pale army with water in the belly of the brush and ink at its edges,
 * so one stroke leaves bare paper held by a dark contour.
 */
import type { Color, PieceSymbol } from '@chess/core';
import { TONE, type Stroke } from './brush';

const CONTOUR = 0.026;

type Extra = Omit<Stroke, 'p' | 'kind'>;
class Sheet {
  private under: Stroke[] = [];
  private over: Stroke[] = [];
  private step = 0;
  constructor(readonly pale: boolean) {}

  /** A mass: one loaded stroke. */
  body(p: number[], o: Extra = {}, line = CONTOUR) {
    const step = this.step++;
    if (!this.pale) {
      this.under.push({ p, tone: 3.6, fade: 2.6, dry: 0.12, dryEnd: 0.34, wet: 0.35, load: 0.72, step, ...o });
      return this;
    }
    // Ink gathers on the side away from the light, so the contour swells and thins like a hand's pressure.
    const wide = p.map((v, i) => (i % 3 === 2 ? v + line : v));
    this.under.push({ p: wide, tone: 3.6, wet: 0.15, load: 0.5, step, flat: o.flat, dry: 0.05, dryEnd: Math.min(0.4, o.dryEnd ?? 0.2) });
    const inner = p.map((v, i) => (i % 3 === 0 ? v - line * 0.5 : i % 3 === 1 ? v + (o.flat?.[1] ? line * 0.9 : line * 0.42) : v));
    this.over.push({ p: inner, tone: 0.42, kind: 'bare', step, flat: o.flat });
    return this;
  }
  /** Thin limbs and spikes: black on black, and on pale a line that is ink itself. */
  limb(p: number[], o: Extra = {}) {
    return this.pale ? this.body(p.map((v, i) => (i % 3 === 2 ? v * 0.8 : v)), o, 0.02) : this.body(p, { load: 0.3, ...o });
  }
  /** A line inside a mass: bare paper in black ink, ink on bare paper. */
  cut(p: number[], o: Extra = {}) {
    const step = this.step++;
    if (this.pale) this.over.push({ p, tone: 2.4, wet: 0.1, dry: 0.1, dryEnd: 0.4, step, ...o });
    else this.over.push({ p, tone: 0.05, kind: 'bare', step: Math.max(0, step - 1) });
    return this;
  }
  /** Free ink on either side: hair, a scarf, a staff. */
  flick(p: number[], o: Extra = {}) {
    this.over.push({ p, tone: 3, dry: 0.2, dryEnd: 0.55, wet: 0.15, step: this.step++, ...o });
    return this;
  }
  done(): Stroke[] {
    // All contours go down before any paper is reserved, so overlapping masses share one outline.
    return [...this.under, ...this.over].map((s, i) => ({ ...s, seed: s.seed ?? i + 1 }));
  }
}

const cast: Record<PieceSymbol, (s: Sheet) => Sheet> = {
  /** The walker: a round head and one comma of a coat, leaning into the wind; a scarf always a little behind. */
  p: (s) => s
    .body([0.045, 0.43, 0.05, 0.03, 0.3, 0.1, -0.015, 0.16, 0.15, -0.075, 0.045, 0.17], { flat: [0, 1], dryEnd: 0.46 })
    .body([0.055, 0.55, 0.098, 0.082, 0.553, 0.1], { dry: 0, dryEnd: 0.08, load: 0.6 })
    .flick([0.07, 0.425, 0.03, -0.09, 0.44, 0.034, -0.21, 0.39, 0.016, -0.31, 0.41, 0.003])
    .cut([0.075, 0.33, 0.003, 0.055, 0.2, 0.01, 0.025, 0.05, 0.007]),

  /** The horse, rearing: rump to chest to neck in one bow, the mane thrown by a dry brush. */
  n: (s) => s
    .body([-0.22, 0.33, 0.13, -0.09, 0.4, 0.135, 0.03, 0.52, 0.13, 0.11, 0.68, 0.095, 0.155, 0.8, 0.065], { slow: 1.2, dryEnd: 0.2 })
    .body([0.13, 0.83, 0.066, 0.24, 0.765, 0.064, 0.36, 0.65, 0.04], { dryEnd: 0.1 })
    .limb([0.115, 0.89, 0.022, 0.095, 0.96, 0.016, 0.085, 1.0, 0.003], { dry: 0 })
    .limb([-0.25, 0.32, 0.105, -0.15, 0.2, 0.06, -0.25, 0.1, 0.024, -0.215, 0.015, 0.026], { dryEnd: 0.1 })
    .limb([-0.12, 0.3, 0.08, 0.0, 0.17, 0.045, -0.07, 0.08, 0.023, -0.03, 0.015, 0.025], { dryEnd: 0.1 })
    .limb([0.08, 0.47, 0.07, 0.25, 0.5, 0.038, 0.32, 0.4, 0.026, 0.28, 0.33, 0.028], { dryEnd: 0.1 })
    .limb([0.06, 0.42, 0.06, 0.19, 0.37, 0.034, 0.2, 0.26, 0.025, 0.145, 0.215, 0.026], { dryEnd: 0.1 })
    .flick([-0.32, 0.38, 0.026, -0.43, 0.42, 0.042, -0.49, 0.28, 0.03, -0.46, 0.1, 0.003], { dry: 0.28 })
    .flick([0.09, 0.9, 0.02, -0.05, 0.9, 0.036, -0.17, 0.8, 0.012, -0.22, 0.76, 0.003])
    .flick([0.05, 0.79, 0.022, -0.09, 0.77, 0.036, -0.21, 0.65, 0.011, -0.25, 0.61, 0.003])
    .flick([0.0, 0.66, 0.018, -0.1, 0.62, 0.03, -0.2, 0.52, 0.003])
    .cut([0.195, 0.825, 0.013, 0.215, 0.818, 0.011]),

  /** The pilgrim: a tall hood bowed over a crooked staff. The open hood is a slash of bare paper. */
  b: (s) => s
    .body([0.02, 0.56, 0.06, 0.0, 0.4, 0.1, -0.035, 0.2, 0.135, -0.08, 0.045, 0.165], { flat: [0, 1], dryEnd: 0.46, slow: 1.1 })
    .body([-0.03, 0.94, 0.008, -0.02, 0.85, 0.05, 0.02, 0.73, 0.105, 0.035, 0.63, 0.098, 0.025, 0.56, 0.06], { dry: 0, dryEnd: 0.12 })
    .limb([0.02, 0.47, 0.05, 0.12, 0.42, 0.038, 0.215, 0.46, 0.026], { dryEnd: 0.1 })
    .flick([0.265, 0.02, 0.012, 0.24, 0.35, 0.016, 0.215, 0.7, 0.016, 0.235, 0.86, 0.018, 0.31, 0.89, 0.017, 0.345, 0.81, 0.014, 0.3, 0.775, 0.005], { dry: 0.05, dryEnd: 0.25 })
    .cut([0.045, 0.79, 0.006, 0.085, 0.7, 0.026, 0.075, 0.61, 0.007], { tone: 3 })
    .cut([-0.0, 0.42, 0.003, -0.05, 0.24, 0.011, -0.12, 0.06, 0.008]),

  /** The old wall: pulls of the widest brush, set down and never hurried, on a foot of rock. */
  r: (s) => s
    .body([0.005, 0.7, 0.2, 0.0, 0.45, 0.195, -0.005, 0.16, 0.225], { flat: [1, 1], slow: 1.3, dry: 0.16, dryEnd: 0.44 })
    .body([-0.27, 0.03, 0.03, -0.24, 0.13, 0.06, -0.1, 0.12, 0.09, 0.08, 0.1, 0.1, 0.24, 0.12, 0.06, 0.3, 0.03, 0.03], { dryEnd: 0.4 })
    .flick([-0.36, 0.0, 0.004, -0.1, -0.015, 0.018, 0.38, 0.0, 0.004], { dry: 0.35, dryEnd: 0.55 })
    .body([-0.27, 0.71, 0.072, 0.02, 0.72, 0.07, 0.275, 0.705, 0.074], { flat: [1, 1], dryEnd: 0.4 })
    .body([-0.215, 0.89, 0.062, -0.21, 0.74, 0.06], { flat: [1, 1], load: 0.5 })
    .body([0.0, 0.9, 0.056, 0.0, 0.74, 0.056], { flat: [1, 1], load: 0.5 })
    .body([0.215, 0.885, 0.06, 0.21, 0.74, 0.062], { flat: [1, 1], load: 0.5 })
    .cut([0.02, 0.5, 0.026, 0.02, 0.35, 0.03], { tone: 3.4, dryEnd: 0 })
    .cut([-0.23, 0.625, 0.004, 0.0, 0.62, 0.012, 0.22, 0.63, 0.005]),

  /** The dancer: one turn of the skirt, one long sleeve, a crown of five reeds. */
  q: (s) => s
    .body([0.01, 0.52, 0.06, 0.0, 0.4, 0.07, -0.01, 0.24, 0.13, -0.05, 0.05, 0.235], { flat: [0, 1], slow: 1.1, dryEnd: 0.44 })
    .flick([0.12, 0.09, 0.05, 0.25, 0.045, 0.04, 0.4, 0.1, 0.004], { dry: 0.25, dryEnd: 0.6 })
    .limb([0.0, 0.535, 0.055, -0.13, 0.46, 0.04, -0.27, 0.5, 0.045, -0.35, 0.35, 0.035, -0.37, 0.2, 0.008], { dryEnd: 0.5 })
    .body([0.015, 0.625, 0.072, 0.02, 0.626, 0.073], { dry: 0, dryEnd: 0, load: 0.5 })
    .body([-0.07, 0.7, 0.05, -0.18, 0.79, 0.034, -0.27, 0.875, 0.005], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.02)
    .body([-0.04, 0.71, 0.05, -0.085, 0.83, 0.036, -0.125, 0.96, 0.005], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.02)
    .body([0.085, 0.7, 0.05, 0.21, 0.785, 0.034, 0.31, 0.865, 0.005], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.02)
    .body([0.06, 0.71, 0.05, 0.12, 0.83, 0.036, 0.175, 0.955, 0.005], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.02)
    .body([0.01, 0.71, 0.05, 0.02, 0.86, 0.036, 0.027, 1.01, 0.005], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.02)
    .cut([-0.11, 0.735, 0.005, 0.01, 0.69, 0.014, 0.13, 0.73, 0.005])
    .cut([-0.07, 0.4, 0.004, 0.01, 0.385, 0.013, 0.085, 0.405, 0.004])
    .cut([0.02, 0.34, 0.003, 0.0, 0.2, 0.012, 0.02, 0.06, 0.008]),

  /** The old man in the heavy coat: a hill with a head, under two crossed strokes, the first thing anyone paints. */
  k: (s) => s
    .body([-0.06, 0.52, 0.07, -0.13, 0.4, 0.09, -0.15, 0.22, 0.12, -0.19, 0.045, 0.14], { flat: [0, 1], slow: 1.2, dryEnd: 0.42 })
    .body([0.06, 0.52, 0.07, 0.13, 0.4, 0.09, 0.15, 0.22, 0.12, 0.19, 0.045, 0.14], { flat: [0, 1], slow: 1.2, dryEnd: 0.42 })
    .body([-0.235, 0.5, 0.05, 0.0, 0.54, 0.075, 0.235, 0.5, 0.05], { dryEnd: 0.2 })
    .body([-0.005, 0.68, 0.092, 0.01, 0.68, 0.092], { dry: 0, dryEnd: 0, load: 0.4 })
    .limb([0.0, 1.07, 0.034, 0.004, 0.8, 0.036], { flat: [1, 0], dry: 0, dryEnd: 0.05 })
    .limb([-0.13, 0.94, 0.036, 0.135, 0.952, 0.036], { flat: [1, 1], dry: 0, dryEnd: 0.15 })
    .cut(s.pale ? [-0.05, 0.63, 0.004, 0.0, 0.53, 0.012, 0.015, 0.4, 0.003] : [0.005, 0.615, 0.045, 0.005, 0.52, 0.036, 0.015, 0.4, 0.004])
    .cut(s.pale ? [0.055, 0.63, 0.004, 0.03, 0.53, 0.012, 0.015, 0.4, 0.003] : [0.01, 0.4, 0.004, 0.015, 0.39, 0.004])
    .cut([0.012, 0.36, 0.004, 0.018, 0.22, 0.016, 0.005, 0.03, 0.013])
    .cut([-0.2, 0.41, 0.003, -0.165, 0.31, 0.01, -0.19, 0.2, 0.004]),
};

export const figure = (type: PieceSymbol, color: Color): Stroke[] => cast[type](new Sheet(color === 'w')).done();

/** How each of them travels: the character of its stroke. Lengths in squares, times in ms. */
export type Gait = {
  wide: number;
  /** Time for one square and for every further one. */
  ms: number;
  more: number;
  dry: number;
  /** Control points of the path, relative: how far it rises and sways. */
  rise: number;
  sway: number;
  /** Trace left on the paper. */
  trace: { w: number; tone: number; dry: number };
};
export const GAIT: Record<PieceSymbol, Gait> = {
  p: { wide: 0.12, ms: 560, more: 70, dry: 0.12, rise: 0, sway: 0.07, trace: { w: 0.034, tone: 0.17, dry: 0.36 } },
  n: { wide: 0.16, ms: 720, more: 30, dry: 0.3, rise: 1.0, sway: 0, trace: { w: 0.05, tone: 0.18, dry: 0.44 } },
  b: { wide: 0.1, ms: 560, more: 28, dry: 0.25, rise: 0, sway: -0.16, trace: { w: 0.026, tone: 0.18, dry: 0.4 } },
  r: { wide: 0.27, ms: 760, more: 45, dry: 0.3, rise: 0, sway: 0, trace: { w: 0.24, tone: 0.085, dry: 0.46 } },
  q: { wide: 0.17, ms: 640, more: 32, dry: 0.2, rise: 0, sway: 0.5, trace: { w: 0.04, tone: 0.18, dry: 0.42 } },
  k: { wide: 0.2, ms: 720, more: 0, dry: 0.1, rise: 0.05, sway: 0.03, trace: { w: 0.07, tone: 0.12, dry: 0.38 } },
};
