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
  private sketch: Stroke[] = [];
  private under: Stroke[] = [];
  private over: Stroke[] = [];
  private step = 0;
  constructor(readonly pale: boolean) {}

  /** First come the lines that say what it is: back, neck, hem. The first of them is where a flying stroke lands. */
  line(p: number[], w = 0.016) {
    const n = p.length / 2;
    const touches: number[] = [];
    for (let i = 0; i < n; i++) touches.push(p[i * 2]!, p[i * 2 + 1]!, w * (0.6 + 0.8 * Math.sin((Math.PI * (i + 0.6)) / n)) + 0.003);
    const k = this.sketch.length;
    this.sketch.push({ p: touches, tone: 2.8, fade: 2.2, dry: 0.1, dryEnd: 0.42, wet: 0.15, when: [k * 0.045, 0.26 + k * 0.045] });
    return this;
  }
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
    // The masses follow the sketch closely one upon the other: at no moment is there half a figure.
    const n = Math.max(1, this.step);
    const strokes = [...this.sketch, ...this.under, ...this.over];
    return strokes.map((s, i) => {
      const at = 0.3 + 0.44 * ((s.step ?? 0) / n);
      return { ...s, seed: s.seed ?? i + 1, when: s.when ?? [at, at + 0.25] };
    });
  }
}

const cast: Record<PieceSymbol, (s: Sheet) => Sheet> = {
  /** The walker: a round head and one comma of a coat, leaning into the wind; a scarf always a little behind. */
  p: (s) => s
    .line([-0.24, 0.03, -0.1, 0.18, 0.0, 0.42, -0.04, 0.54, 0.06, 0.65, 0.16, 0.56])
    .line([0.08, 0.03, 0.12, 0.25, 0.09, 0.43], 0.012)
    .body([0.045, 0.43, 0.05, 0.03, 0.3, 0.1, -0.015, 0.16, 0.15, -0.075, 0.045, 0.17], { flat: [0, 1], dryEnd: 0.46 })
    .body([0.055, 0.55, 0.098, 0.082, 0.553, 0.1], { dry: 0, dryEnd: 0.08, load: 0.6 })
    .flick([0.07, 0.425, 0.03, -0.09, 0.44, 0.034, -0.21, 0.39, 0.016, -0.31, 0.41, 0.003])
    .cut([0.075, 0.33, 0.003, 0.055, 0.2, 0.01, 0.025, 0.05, 0.007]),

  /** The horse, rearing: rump to chest to neck in one bow, the mane thrown by a dry brush. */
  n: (s) => s
    .line([-0.46, 0.14, -0.42, 0.4, -0.27, 0.45, -0.08, 0.53, 0.02, 0.7, 0.1, 0.87, 0.24, 0.8, 0.38, 0.65], 0.019)
    .line([0.3, 0.6, 0.19, 0.6, 0.13, 0.42, -0.05, 0.28, -0.25, 0.22], 0.013)
    .line([0.08, 0.47, 0.26, 0.5, 0.32, 0.39, 0.28, 0.32], 0.012)
    .line([-0.28, 0.3, -0.15, 0.19, -0.25, 0.09, -0.21, 0.01], 0.012)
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
    .line([-0.23, 0.03, -0.14, 0.25, -0.08, 0.5, -0.09, 0.72, -0.03, 0.95])
    .line([-0.03, 0.95, 0.09, 0.8, 0.13, 0.65, 0.05, 0.5, 0.06, 0.2, 0.07, 0.03], 0.012)
    .body([0.02, 0.56, 0.06, 0.0, 0.4, 0.1, -0.035, 0.2, 0.135, -0.08, 0.045, 0.165], { flat: [0, 1], dryEnd: 0.46, slow: 1.1 })
    .body([-0.03, 0.94, 0.008, -0.02, 0.85, 0.05, 0.02, 0.73, 0.105, 0.035, 0.63, 0.098, 0.025, 0.56, 0.06], { dry: 0, dryEnd: 0.12 })
    .limb([0.02, 0.47, 0.05, 0.12, 0.42, 0.038, 0.215, 0.46, 0.026], { dryEnd: 0.1 })
    .flick([0.265, 0.02, 0.012, 0.24, 0.35, 0.016, 0.215, 0.7, 0.016, 0.235, 0.86, 0.018, 0.31, 0.89, 0.017, 0.345, 0.81, 0.014, 0.3, 0.775, 0.005], { dry: 0.05, dryEnd: 0.25 })
    .cut([0.05, 0.71, 0.006, 0.08, 0.665, 0.022, 0.072, 0.6, 0.007], { tone: 3 })
    // The notch in the mitre, as on any bishop.
    .cut([0.125, 0.89, 0.022, 0.06, 0.83, 0.021, -0.005, 0.765, 0.013], { tone: 3, dry: 0, dryEnd: 0, flat: [1, 0] })
    .cut([-0.0, 0.42, 0.003, -0.05, 0.24, 0.011, -0.12, 0.06, 0.008]),

  /** The old wall: pulls of the widest brush, set down and never hurried, on a foot of rock. */
  r: (s) => s
    .line([-0.22, 0.08, -0.19, 0.35, -0.2, 0.68, -0.27, 0.72, -0.26, 0.88, -0.05, 0.86, 0.26, 0.89], 0.018)
    .line([0.27, 0.88, 0.26, 0.7, 0.2, 0.62, 0.19, 0.3, 0.23, 0.08], 0.014)
    .line([-0.3, 0.05, 0.0, 0.1, 0.32, 0.05], 0.014)
    .body([0.005, 0.7, 0.2, 0.0, 0.45, 0.195, -0.005, 0.16, 0.225], { flat: [1, 1], slow: 1.3, dry: 0.16, dryEnd: 0.44 })
    .body([-0.27, 0.03, 0.03, -0.24, 0.13, 0.06, -0.1, 0.12, 0.09, 0.08, 0.1, 0.1, 0.24, 0.12, 0.06, 0.3, 0.03, 0.03], { dryEnd: 0.4 })
    .flick([-0.36, 0.0, 0.004, -0.1, -0.015, 0.018, 0.38, 0.0, 0.004], { dry: 0.35, dryEnd: 0.55 })
    .body([-0.27, 0.71, 0.072, 0.02, 0.72, 0.07, 0.275, 0.705, 0.074], { flat: [1, 1], dryEnd: 0.4 })
    .body([-0.215, 0.89, 0.062, -0.21, 0.74, 0.06], { flat: [1, 1], load: 0.5 })
    .body([0.0, 0.9, 0.056, 0.0, 0.74, 0.056], { flat: [1, 1], load: 0.5 })
    .body([0.215, 0.885, 0.06, 0.21, 0.74, 0.062], { flat: [1, 1], load: 0.5 })
    .cut([0.02, 0.5, 0.026, 0.02, 0.35, 0.03], { tone: 3.4, dryEnd: 0 })
    .cut([-0.23, 0.625, 0.004, 0.0, 0.62, 0.012, 0.22, 0.63, 0.005]),

  /** The dancer: a long dress that ends in a train, one arm out, a small head under five reeds. */
  q: (s) => s
    .line([-0.31, 0.03, -0.17, 0.2, -0.07, 0.38, -0.05, 0.52, -0.06, 0.62, -0.02, 0.76, -0.16, 0.95])
    .line([0.23, 0.03, 0.13, 0.22, 0.06, 0.42, 0.07, 0.6, 0.05, 0.76, 0.2, 0.94], 0.013)
    .line([0.05, 0.56, 0.17, 0.5, 0.28, 0.56, 0.36, 0.68], 0.012)
    .body([0.005, 0.585, 0.055, 0.0, 0.47, 0.05, -0.005, 0.32, 0.105, -0.025, 0.17, 0.18, -0.045, 0.05, 0.255], { flat: [0, 1], slow: 1.1, dryEnd: 0.4 })
    .flick([0.16, 0.08, 0.05, 0.28, 0.035, 0.036, 0.42, 0.075, 0.004], { dry: 0.25, dryEnd: 0.6 })
    .limb([0.03, 0.555, 0.045, 0.16, 0.49, 0.034, 0.28, 0.56, 0.03, 0.365, 0.69, 0.006], { dryEnd: 0.35 })
    .limb([-0.03, 0.55, 0.045, -0.13, 0.45, 0.036, -0.12, 0.36, 0.02], { dryEnd: 0.3 })
    .body([-0.075, 0.795, 0.032, -0.12, 0.87, 0.024, -0.175, 0.95, 0.004], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.016)
    .body([0.095, 0.795, 0.032, 0.145, 0.865, 0.024, 0.205, 0.94, 0.004], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.016)
    .body([-0.03, 0.8, 0.034, -0.045, 0.9, 0.026, -0.07, 1.01, 0.004], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.016)
    .body([0.05, 0.8, 0.034, 0.07, 0.9, 0.026, 0.1, 1.0, 0.004], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.016)
    .body([0.01, 0.8, 0.034, 0.013, 0.92, 0.026, 0.017, 1.05, 0.004], { dry: 0, dryEnd: 0.1, load: 0.4 }, 0.016)
    .body([0.012, 0.69, 0.078, 0.02, 0.692, 0.08], { dry: 0, dryEnd: 0, load: 0.4 })
    .cut([-0.08, 0.775, 0.005, 0.01, 0.755, 0.015, 0.1, 0.775, 0.005])
    .cut([-0.055, 0.445, 0.004, 0.0, 0.435, 0.013, 0.055, 0.45, 0.004])
    // She looks to the side, from under her lids.
    .cut([0.028, 0.69, 0.006, 0.066, 0.682, 0.009])
    .cut([0.02, 0.38, 0.003, 0.03, 0.22, 0.012, 0.06, 0.06, 0.008])
    .cut([-0.05, 0.3, 0.003, -0.1, 0.16, 0.009, -0.17, 0.04, 0.006]),

  /** The old man in the heavy coat: a hill with round shoulders, a big head, a beard, and a plain cross on his cap. */
  k: (s) => s
    .line([-0.33, 0.04, -0.31, 0.22, -0.29, 0.4, -0.2, 0.52, -0.09, 0.58, -0.1, 0.76, 0.0, 0.86, 0.0, 1.05], 0.018)
    .line([0.34, 0.04, 0.31, 0.24, 0.28, 0.42, 0.18, 0.53, 0.1, 0.6], 0.014)
    .line([-0.14, 0.965, 0.14, 0.972], 0.016)
    .body([0.0, 0.44, 0.215, 0.0, 0.26, 0.255, 0.005, 0.05, 0.285], { flat: [0, 1], slow: 1.2, dryEnd: 0.42 })
    .limb([0.0, 1.1, 0.036, 0.003, 0.84, 0.036], { flat: [1, 0], dry: 0, dryEnd: 0.05 })
    .limb([-0.145, 0.97, 0.037, 0.15, 0.978, 0.037], { flat: [1, 1], dry: 0, dryEnd: 0.12 })
    .body([0.0, 0.7, 0.125, 0.02, 0.702, 0.125], { dry: 0, dryEnd: 0, load: 0.3 })
    // His cap, and under it two eyes that look where he would go.
    .cut(s.pale ? [-0.115, 0.755, 0.014, 0.01, 0.775, 0.02, 0.14, 0.755, 0.014] : [-0.1, 0.765, 0.006, 0.01, 0.78, 0.012, 0.125, 0.765, 0.006])
    .cut([-0.006, 0.71, 0.014, 0.0, 0.708, 0.015], { dry: 0, dryEnd: 0 })
    .cut([0.078, 0.71, 0.014, 0.084, 0.708, 0.015], { dry: 0, dryEnd: 0 })
    .cut(s.pale ? [-0.075, 0.64, 0.005, -0.045, 0.5, 0.01, 0.035, 0.36, 0.004] : [0.036, 0.645, 0.062, 0.034, 0.52, 0.058, 0.036, 0.36, 0.004])
    .cut(s.pale ? [0.135, 0.64, 0.005, 0.11, 0.5, 0.01, 0.035, 0.36, 0.004] : [0.036, 0.36, 0.004, 0.036, 0.355, 0.004])
    .cut([0.03, 0.31, 0.004, 0.034, 0.18, 0.013, 0.02, 0.02, 0.011])
    .cut([-0.2, 0.42, 0.003, -0.175, 0.3, 0.01, -0.2, 0.14, 0.005])
    .cut([0.21, 0.42, 0.003, 0.185, 0.3, 0.009, 0.2, 0.16, 0.004]),
};

const made = new Map<string, Stroke[]>();
export function figure(type: PieceSymbol, color: Color): Stroke[] {
  let s = made.get(color + type);
  if (!s) made.set(color + type, (s = cast[type](new Sheet(color === 'w')).done()));
  return s;
}
/** The line a stroke lands on, feet first: x, y pairs in figure units. */
export function spine(type: PieceSymbol, face: number): [number, number][] {
  const p = figure(type, 'b')[0]!.p;
  return Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3]! * face, p[i * 3 + 1]!]);
}

/**
 * The same figure in flight: hairs of one brush, u along the way (1 = tip), widths in brush widths.
 * Nothing closes into an outline: a pale stroke is dry bare paper between a few stray lines.
 */
export function flight(type: PieceSymbol, color: Color): Stroke[] {
  const way = (w: number[]) => w.flatMap((v, i) => [i / (w.length - 1), 0, v]);
  const hair = (lane: number, from: number, to: number, w: number[], o: Partial<Stroke>): Stroke =>
    ({ p: way(w), hair: { lane, from, to }, when: [0, 0.001], tone: 3, wet: 0.1, ...o });
  const dark = color === 'b';
  if (type === 'b') {
    // The pilgrim is one taut line, with a second one so thin that it may be a mistake.
    return [
      hair(0, 0, 1, [0.03, 0.3, 0.42, 0.34], dark ? { tone: 3.4, dry: 0.06, dryEnd: 0.05, wet: 0.3 } : { tone: 3, dry: 0.1, dryEnd: 0.05 }),
      ...(dark ? [] : [hair(0.06, 0.45, 0.98, [0.02, 0.2, 0.24, 0.16], { kind: 'bare', tone: 0.06 })]),
      hair(1.9, 0.1, 0.86, [0.01, 0.07, 0.06, 0.01], { tone: 1.7, dry: 0.3, dryEnd: 0.5 }),
    ].map((s, i) => ({ ...s, seed: i * 7 + 1 }));
  }
  if (type === 'q') {
    // The dancer is a sleeve that turns over and over: a band between two hems, and threads that come loose.
    return [
      hair(0, 0.05, 0.97, [0.3, 0.95, 1, 0.5], dark ? { tone: 1.1, fade: 1.8, dry: 0.5, dryEnd: 0.3, wet: 0.2 } : { kind: 'bare', tone: 0.14, dry: 0.3, dryEnd: 0.16 }),
      hair(-1.0, 0, 1, [0.04, 0.12, 0.17, 0.08], { tone: 3.2, dry: 0.16, dryEnd: 0.1 }),
      hair(1.0, 0.04, 1, [0.04, 0.12, 0.17, 0.08], { tone: 3.2, dry: 0.2, dryEnd: 0.1 }),
      hair(1.7, 0.02, 0.6, [0.01, 0.06, 0.05, 0.01], { tone: 1.8, dry: 0.4, dryEnd: 0.5 }),
      hair(-1.6, 0.0, 0.45, [0.01, 0.06, 0.05, 0.01], { tone: 1.6, dry: 0.4, dryEnd: 0.5 }),
    ].map((s, i) => ({ ...s, seed: i * 4 + 3 }));
  }
  if (type === 'n') {
    // Only what a horse leaves in the air: the horse itself is `leap`.
    return [
      hair(-0.7, 0, 0.8, [0.01, 0.16, 0.2, 0.04], { tone: 2.2, fade: 2.8, dry: 0.4, dryEnd: 0.3 }),
      hair(0.1, 0.1, 0.92, [0.02, 0.24, 0.3, 0.05], dark ? { tone: 2.4, fade: 3, dry: 0.5, dryEnd: 0.3 } : { tone: 0.7, fade: 1.2, dry: 0.5, dryEnd: 0.4 }),
      hair(0.95, 0.05, 0.7, [0.01, 0.11, 0.1, 0.02], { tone: 1.8, dry: 0.42, dryEnd: 0.5 }),
    ].map((s, i) => ({ ...s, seed: i * 5 + 2 }));
  }
  const wide = type === 'r';
  const flat: Partial<Stroke> = wide ? { flat: [1, 1] } : {};
  if (color === 'b') {
    const mass = wide
      ? [hair(-0.05, 0, 1, [0.95, 0.98, 1, 0.98], { tone: 2.9, fade: 3.6, dry: 0.62, dryEnd: 0.3, load: 0.5, ...flat })]
      : [hair(0, 0.04, 1, [0.12, 0.62, 0.72, 0.3], { tone: 2.6, fade: 4, dry: 0.66, dryEnd: 0.12, wet: 0.3, load: 0.55 })];
    return [
      ...mass,
      hair(-0.95, 0.0, 0.62, [0.02, 0.09, 0.07, 0.01], { tone: 2.2, dry: 0.4, dryEnd: 0.5 }),
      hair(0.8, 0.16, 0.86, [0.01, 0.12, 0.09, 0.02], { tone: 2.6, dry: 0.3, dryEnd: 0.55 }),
      hair(1.25, 0.05, 0.4, [0.01, 0.05, 0.04, 0.01], { tone: 1.8, dry: 0.45 }),
    ].map((s, i) => ({ ...s, ...flat, seed: i * 3 + 2 }));
  }
  return [
    hair(0.05, 0.08, 1, wide ? [0.9, 0.95, 0.95, 0.95] : [0.2, 0.75, 0.8, 0.35], { kind: 'bare', tone: 0.16, dry: 0.56, dryEnd: 0.26, ...flat }),
    hair(0.35, 0.3, 0.97, [0.05, 0.4, 0.42, 0.12], { tone: 0.5, fade: 0.8, dry: 0.5, dryEnd: 0.34 }),
    hair(-0.85, 0.0, 0.94, [0.015, 0.12, 0.17, 0.05], { tone: 2.6, fade: 3.4, dry: 0.5, dryEnd: 0.12 }),
    hair(0.9, 0.24, 1.0, [0.01, 0.1, 0.15, 0.09], { tone: 2.8, fade: 3.6, dry: 0.36, dryEnd: 0.16 }),
    hair(0.3, 0.02, 0.44, [0.01, 0.07, 0.05, 0.01], { tone: 1.7, dry: 0.42, dryEnd: 0.6 }),
    ...(wide ? [] : [hair(-0.1, 0.72, 1.0, [0.02, 0.1, 0.18, 0.12], { tone: 1.6, fade: 3, dry: 0.4, dryEnd: 0.1 })]),
  ].map((s, i) => ({ ...s, ...flat, seed: i * 5 + 3 }));
}

/** The horse in the middle of its arc: stretched from the hooves behind to the nose, the mane still where it was. Origin: its heart. */
export function leap(color: Color): Stroke[] {
  const s = new Sheet(color === 'w');
  s.body([-0.42, 0.0, 0.1, -0.2, 0.07, 0.125, 0.04, 0.05, 0.12, 0.24, 0.13, 0.1, 0.38, 0.27, 0.06], { slow: 1.2, dryEnd: 0.2 })
    .body([0.36, 0.3, 0.06, 0.48, 0.255, 0.052, 0.6, 0.17, 0.032], { dryEnd: 0.1 })
    .limb([0.36, 0.33, 0.02, 0.35, 0.42, 0.004], { dry: 0 })
    .limb([-0.4, -0.02, 0.09, -0.58, -0.12, 0.045, -0.76, -0.13, 0.024, -0.88, -0.2, 0.018], { dryEnd: 0.3 })
    .limb([-0.34, -0.06, 0.07, -0.5, -0.2, 0.036, -0.68, -0.24, 0.02, -0.76, -0.31, 0.016], { dryEnd: 0.3 })
    .limb([0.2, 0.04, 0.07, 0.42, 0.0, 0.036, 0.5, -0.1, 0.022, 0.62, -0.12, 0.02], { dryEnd: 0.2 })
    .limb([0.14, 0.0, 0.06, 0.32, -0.09, 0.034, 0.36, -0.2, 0.022, 0.47, -0.24, 0.018], { dryEnd: 0.2 })
    .flick([-0.48, 0.05, 0.03, -0.66, 0.1, 0.045, -0.86, 0.05, 0.02, -1.0, 0.08, 0.003], { dry: 0.25 })
    .flick([0.34, 0.37, 0.022, 0.2, 0.38, 0.036, 0.04, 0.32, 0.003])
    .flick([0.28, 0.28, 0.022, 0.12, 0.29, 0.036, -0.06, 0.22, 0.003])
    .cut([0.43, 0.305, 0.011, 0.445, 0.298, 0.01]);
  return s.done();
}

/** Kept by a walker that became someone else: the scarf, tied where the new figure has its neck. */
const NECK: Record<PieceSymbol, [number, number]> = { p: [0.07, 0.425], n: [0.07, 0.62], b: [0.03, 0.555], r: [0.1, 0.63], q: [0.02, 0.56], k: [0.0, 0.555] };
export function scarf(type: PieceSymbol): Stroke[] {
  const [x, y] = NECK[type];
  return [
    { p: [x + 0.09, y - 0.02, 0.012, x, y - 0.03, 0.03, x - 0.14, y - 0.005, 0.036, x - 0.28, y - 0.06, 0.022, x - 0.42, y - 0.02, 0.003], kind: 'bare', tone: 0.1, when: [0, 0.8], seed: 4 },
    { p: [x + 0.08, y - 0.005, 0.012, x - 0.02, y + 0.0, 0.02, x - 0.16, y + 0.022, 0.016, x - 0.3, y - 0.035, 0.012, x - 0.45, y + 0.0, 0.002], tone: 3.2, dry: 0.1, dryEnd: 0.5, when: [0, 0.8], seed: 5 },
    { p: [x + 0.06, y - 0.05, 0.012, x - 0.05, y - 0.06, 0.015, x - 0.18, y - 0.04, 0.012, x - 0.34, y - 0.1, 0.002], tone: 2.4, dry: 0.2, dryEnd: 0.6, when: [0.2, 1], seed: 6 },
  ];
}
/** Three have fallen to this one: a sash, torn at the end. Bare paper across black, ink across pale. */
export function sash(type: PieceSymbol, color: Color): Stroke[] {
  const h = { p: 0.26, n: 0.42, b: 0.34, r: 0.5, q: 0.29, k: 0.34 }[type];
  const w = { p: 0.11, n: 0.13, b: 0.13, r: 0.2, q: 0.13, k: 0.23 }[type];
  const o = color === 'w' ? { tone: 3.2, dry: 0.08, dryEnd: 0.4, wet: 0.1 } : { kind: 'bare' as const, tone: 0.03 };
  return [
    { p: [-w, h + w * 0.62, 0.02, 0, h, 0.027, w, h - w * 0.5, 0.022], ...o, when: [0, 0.6], seed: 7 },
    { p: [w, h - w * 0.5, 0.018, w + 0.07, h - w * 0.5 - 0.1, 0.02, w + 0.05, h - w * 0.5 - 0.22, 0.004], tone: 2.8, dry: 0.2, dryEnd: 0.6, wet: 0.1, when: [0.5, 1], seed: 8 },
  ];
}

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
/** How large each stands in its square. */
export const SIZE: Record<PieceSymbol, number> = { p: 0.98, n: 0.95, b: 0.97, r: 0.98, q: 0.94, k: 0.85 };
export const GAIT: Record<PieceSymbol, Gait> = {
  p: { wide: 0.12, ms: 560, more: 70, dry: 0.12, rise: 0, sway: 0.07, trace: { w: 0.034, tone: 0.17, dry: 0.36 } },
  n: { wide: 0.15, ms: 720, more: 30, dry: 0.3, rise: 1.0, sway: 0, trace: { w: 0.05, tone: 0.18, dry: 0.44 } },
  b: { wide: 0.075, ms: 560, more: 28, dry: 0.25, rise: 0, sway: -0.16, trace: { w: 0.026, tone: 0.18, dry: 0.4 } },
  r: { wide: 0.27, ms: 760, more: 45, dry: 0.3, rise: 0, sway: 0, trace: { w: 0.24, tone: 0.085, dry: 0.46 } },
  q: { wide: 0.2, ms: 640, more: 32, dry: 0.2, rise: 0, sway: 0.75, trace: { w: 0.04, tone: 0.18, dry: 0.42 } },
  k: { wide: 0.2, ms: 720, more: 0, dry: 0.1, rise: 0.05, sway: 0.03, trace: { w: 0.07, tone: 0.12, dry: 0.38 } },
};
