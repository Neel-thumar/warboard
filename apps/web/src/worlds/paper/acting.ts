/**
 * How the puppets are played. Every function writes tweens into a scene, starting at `t`, and returns when
 * it is done; all of them must work when skipped, because the world is set to the truth afterwards.
 */
import type { Beat, PieceSymbol } from '@chess/core';
import {
  inOut, inQuad, linear, mix, outBack, outQuad, ring, thereAndBack, type Ease, type Scene,
} from '../kit/timeline';
import type { Deck, Slip } from './cards';
import type { Figure, LimbName } from './figure';
import { FOOT } from './figure';
import type { Thing } from './props';
import type { Book } from './set';
import type { Noise } from './sound';

export type Spot = { x: number; z: number };
export type Stage = {
  book: Book;
  hand: Hand;
  figures(): Iterable<Figure>;
  /** A second copy of a figure in the same pose, for tearing. */
  copy(f: Figure): Figure;
  hide(f: Figure): void;
  /** Another loose object on the stage; gone when the scene is over. */
  put(card: string, at: ConstructorParameters<typeof Thing>[2]): Thing;
  /** Draws what this beat leaves on its square. */
  leave(beat: Beat): void;
  /** Where the fallen are put to bed, on the table beside the book. */
  bed(beat: Beat): Bed;
  /** A sound, heard from where it happens. */
  noise(s: Scene, t: number, name: Noise, x?: number, level?: number): void;
};
export type Bed = { x: number; z: number; yaw: number; lift: number; side: number };
export type Num = 'x' | 'z' | 'lift' | 'lean' | 'turn' | 'yaw' | 'roll' | 'rise' | 'bend' | 'curl' | 'shade' | 'head' | 'pleat' | 'foldA' | 'foldB' | 'crush' | 'fade';

/** From wherever the value is when the tween starts, to `to`. */
export function go(s: Scene, t: number, dur: number, f: Figure, key: Num, to: number, ease: Ease = inOut) {
  let from: number | undefined;
  s.tween(t, dur, (v) => { from ??= f[key]; f[key] = from + (to - from) * v; }, ease);
}
export function bow(s: Scene, t: number, dur: number, f: Figure, limb: LimbName, to: number, ease: Ease = inOut) {
  let from: number | undefined;
  s.tween(t, dur, (v) => { from ??= f.joints[limb] ?? 0; f.joints[limb] = from + (to - from) * v; }, ease);
}
/** Added on top and gone at the end: wobbles and flinches. */
export function shake(s: Scene, t: number, dur: number, f: Figure, key: Num, amount: number, ease: Ease = ring()) {
  let last = 0;
  s.tween(t, dur, (v, u) => { const now = u >= 1 ? 0 : v * amount; f[key] += now - last; last = now; }, ease);
}
export const nod = (s: Scene, t: number, dur: number, f: Figure, limb: LimbName, amount: number, ease: Ease = ring()) => {
  let last = 0;
  s.tween(t, dur, (v, u) => { const now = u >= 1 ? 0 : v * amount; f.joints[limb] = (f.joints[limb] ?? 0) + now - last; last = now; }, ease);
};

// ------------------------------------------------------------------------------------- the white glove
export class Hand {
  x = 0;
  y = 9;
  z = 0;
  lean = 40;
  roll = 0;
  size = 0.92;
  /** 0 open, 1 fingers closed. */
  pinch = 0;
  on = false;
  private readonly glove: Slip;
  private readonly thumb: Slip;
  private readonly sleeve: Slip;
  constructor(deck: Deck) {
    this.glove = deck.deal('glove');
    this.thumb = deck.deal('thumb');
    this.sleeve = deck.deal('sleeve');
  }
  update() {
    this.glove.on = this.thumb.on = this.sleeve.on = this.on;
    if (!this.on) return;
    const rad = Math.PI / 180;
    const { m } = this.glove;
    const root = m.clone().makeTranslation(this.x, this.y, this.z).multiply(m.clone().makeRotationX(-this.lean * rad)).multiply(m.clone().makeRotationZ(this.roll * rad)).scale({ x: this.size, y: this.size, z: 1 } as never);
    m.copy(root).multiply(m.clone().makeTranslation(0, 0, -0.07));
    this.sleeve.m.copy(root).multiply(m.clone().makeTranslation(0, 0, -0.12));
    const t = this.thumb.m;
    t.copy(root).multiply(t.clone().makeTranslation(0.36, 1.35, 0.1)).multiply(t.clone().makeRotationZ((1 - this.pinch) * 16 * rad)).multiply(t.clone().makeTranslation(-0.36, -1.35, 0));
  }
}
export const reach = (s: Scene, t: number, dur: number, h: Hand, to: Partial<Hand>, ease: Ease = inOut) => {
  let from: Record<string, number> | undefined;
  s.tween(t, dur, (v) => {
    from ??= Object.fromEntries(Object.keys(to).map((k) => [k, h[k as 'x']]));
    for (const [k, v1] of Object.entries(to)) h[k as 'x'] = from[k]! + ((v1 as number) - from[k]!) * v;
  }, ease);
};
/** Any other object: from wherever it is when the tween starts. */
export function move(s: Scene, t: number, dur: number, o: Thing, to: Partial<Record<'x' | 'y' | 'z' | 'tilt' | 'turn' | 'roll' | 'size', number>>, ease: Ease = inOut) {
  let from: Record<string, number> | undefined;
  s.tween(t, dur, (v) => {
    from ??= Object.fromEntries(Object.keys(to).map((k) => [k, o[k as 'x']]));
    for (const [k, v1] of Object.entries(to)) o[k as 'x'] = from[k]! + ((v1 as number) - from[k]!) * v;
  }, ease);
}

// ---------------------------------------------------------------------------------------- quiet moves
export type Walk = (s: Scene, t: number, f: Figure, to: Spot, st: Stage) => number;
const far = (f: Figure, to: Spot) => Math.hypot(to.x - f.x, to.z - f.z);

/** A child's puppet on a stick: crouch, hop, plop, and the oversized head arrives last. */
const hop: Walk = (s, t, f, to, st) => {
  const n = far(f, to) > 1.6 ? 2 : 1;
  const [x0, z0] = [f.x, f.z];
  go(s, t, 110, f, 'lean', -9, outQuad);
  nod(s, t, 220, f, 'head', 7, thereAndBack);
  let at = t + 110;
  for (let i = 0; i < n; i++) {
    const dur = i ? 250 : 270;
    s.tween(at, dur, (u) => {
      f.x = mix(x0, to.x, (i + u) / n);
      f.z = mix(z0, to.z, (i + u) / n);
      f.lift = 4 * u * (1 - u) * (i ? 0.5 : 0.42);
    }, linear);
    go(s, at, dur * 0.5, f, 'lean', 8, outQuad);
    go(s, at + dur * 0.5, dur * 0.5, f, 'lean', -6, inQuad);
    go(s, at, dur * 0.8, f, 'roll', i % 2 ? -9 : 9, outQuad);
    bow(s, at, dur * 0.6, f, 'arm', 26, outQuad);
    bow(s, at + dur * 0.6, dur * 0.4, f, 'arm', -14, inQuad);
    at += dur;
    st.noise(s, at - 15, 'tap', to.x, i ? 0.8 : 1);
  }
  go(s, at, 190, f, 'roll', 0, outBack(2.4));
  go(s, at, 220, f, 'lean', 0, outBack(2));
  bow(s, at, 260, f, 'arm', 0, outBack(3));
  nod(s, at, 420, f, 'head', -17, ring(2, 3));
  shake(s, at, 260, f, 'bend', 0.12, ring(1.5, 3));
  return at + 420;
};
/** A rocking horse with stage manners: turn over if the road goes left, rear, one great leap, rock to rest. */
const gallop: Walk = (s, t, f, to, st) => {
  const [x0, z0] = [f.x, f.z];
  const left = to.x < x0 - 0.1;
  if (left) go(s, t, 170, f, 'turn', 180);
  const a = left ? t + 110 : t;
  go(s, a, 90, f, 'roll', -7, outQuad);
  go(s, a + 90, 170, f, 'roll', 24, outBack(1.4));
  bow(s, a + 90, 170, f, 'leg', 42, outBack(2));
  bow(s, a + 90, 170, f, 'head', 12, outQuad);
  const b = a + 285;
  s.tween(b, 330, (u) => {
    f.x = mix(x0, to.x, u);
    f.z = mix(z0, to.z, u);
    f.lift = 4 * u * (1 - u) * 1.15;
  }, linear);
  go(s, b, 330, f, 'roll', -17, inOut);
  bow(s, b + 60, 250, f, 'leg', -26, inOut);
  bow(s, b, 330, f, 'head', -10, inOut);
  const c = b + 330;
  st.noise(s, a + 90, 'whoosh', x0, 0.5);
  st.noise(s, c, 'clop', to.x);
  st.noise(s, c + 150, 'clop', to.x, 0.5);
  st.noise(s, c + 290, 'clop', to.x, 0.25);
  go(s, c, 90, f, 'roll', 0, outQuad);
  shake(s, c + 40, 520, f, 'roll', 15, ring(2, 2.6));
  bow(s, c, 240, f, 'leg', 0, outBack(2));
  bow(s, c, 120, f, 'head', 0);
  nod(s, c + 90, 430, f, 'head', -13, ring(1.6, 2.4));
  if (left) go(s, c + 170, 200, f, 'turn', 0);
  return c + 560;
};
/** Tonnes of cardboard: it tips from boot to boot, and everyone nearby feels each step. */
const stomp: Walk = (s, t, f, to, st) => {
  const d = far(f, to);
  const n = Math.max(2, Math.min(6, Math.round(d * 1.3)));
  const [x0, z0] = [f.x, f.z];
  go(s, t, 150, f, 'roll', 6, inOut);
  let at = t + 130;
  const step = Math.max(118, 165 - n * 7);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? -1 : 1;
    s.tween(at, step * 0.7, (u) => {
      const v = (i + u) / n;
      f.x = mix(x0, to.x, v);
      f.z = mix(z0, to.z, v);
      f.lift = Math.sin(Math.PI * u) * 0.07;
      f.joints[side > 0 ? 'leg2' : 'leg'] = Math.sin(Math.PI * u) * 90;
    }, inOut);
    go(s, at + step * 0.35, step * 0.62, f, 'roll', -side * 6, inQuad);
    const hit = at + step * 0.97;
    st.noise(s, hit - 10, 'thud', mix(x0, to.x, (i + 1) / n), 0.7);
    s.tween(hit, 60, (u) => { f.rise = 1 - 0.045 * Math.sin(Math.PI * u); }, linear);
    for (const o of st.figures()) {
      if (o === f) continue;
      const v = (i + 1) / n;
      const gap = Math.hypot(o.homeX - mix(x0, to.x, v), o.homeZ - mix(z0, to.z, v));
      if (gap > 1.6) continue;
      shake(s, hit, 190, o, 'lift', 0.07 / gap, thereAndBack);
      shake(s, hit, 260, o, 'roll', (i % 2 ? 4 : -4) / gap, ring(1.5, 3));
    }
    at += step;
  }
  go(s, at, 150, f, 'roll', 0, outBack(1.6));
  // The whole tower sinks into its folds once, and stands.
  s.tween(at + 30, 300, (v) => { f.rise = 1 - 0.13 * v; }, (u) => Math.sin(Math.PI * Math.min(1, u * 1.35)) * (1 - u * 0.6));
  shake(s, at + 30, 340, st.book as never, 'swing' as never, 0.22, ring(2, 3));
  return at + 330;
};
/** Pulled along a slot in the page, leaning into it; the staff follows later than he does. */
const slide: Walk = (s, t, f, to, st) => {
  const [x0, z0] = [f.x, f.z];
  const d = far(f, to);
  const dir = Math.sign(to.x - x0) || 1;
  const dur = 300 + d * 45;
  go(s, t, 130, f, 'roll', dir * 5, outQuad);
  bow(s, t, 130, f, 'arm', dir * -7, outQuad);
  s.tween(t + 110, dur, (u) => { f.x = mix(x0, to.x, u); f.z = mix(z0, to.z, u); }, inOut);
  go(s, t + 110, dur * 0.5, f, 'roll', -dir * 11, outQuad);
  bow(s, t + 110, dur * 0.6, f, 'arm', dir * 12, outQuad);
  bow(s, t + 110, dur * 0.5, f, 'head', dir * 7, outQuad);
  const e = t + 110 + dur;
  st.noise(s, t + 100, 'slot', x0, Math.min(1, 0.5 + d * 0.1));
  st.noise(s, e - 60, 'tap', to.x, 0.5);
  go(s, e - 90, 280, f, 'roll', 0, outBack(2));
  bow(s, e - 60, 380, f, 'arm', 0, outBack(3.4));
  bow(s, e - 40, 260, f, 'head', 0, outBack(2));
  return e + 300;
};
/** She does not walk; she turns once, edge-on for a moment, and is there. */
const twirl: Walk = (s, t, f, to, st) => {
  const [x0, z0] = [f.x, f.z];
  const dir = Math.sign(to.x - x0) || 1;
  const dur = 420 + far(f, to) * 40;
  bow(s, t, 140, f, 'arm', 26, outQuad);
  s.tween(t + 90, dur, (u) => {
    f.x = mix(x0, to.x, u);
    f.z = mix(z0, to.z, u);
    f.lift = Math.sin(Math.PI * u) * 0.16;
  }, inOut);
  s.tween(t + 90, dur, (v, u) => { f.turn = u >= 1 ? 0 : dir * 360 * v; f.curl = Math.sin(Math.PI * u) * 0.35; }, inOut);
  const e = t + 90 + dur;
  st.noise(s, t + 90, 'flutter', x0);
  st.noise(s, e - 50, 'tap', to.x, 0.5);
  bow(s, e - 120, 340, f, 'arm', 0, outBack(3));
  nod(s, e - 40, 380, f, 'skirt', 9, ring(2, 3));
  shake(s, e - 40, 300, f, 'roll', dir * -5, ring(1.5, 3));
  return e + 340;
};
/** Small careful steps; the crown must not fall. */
const process: Walk = (s, t, f, to, st) => {
  const [x0, z0] = [f.x, f.z];
  const n = Math.max(2, Math.round(far(f, to) * 2));
  // First he tries the next square with the sceptre: one tap, and a look at it.
  const dir = Math.sign(to.x - x0) || 1;
  go(s, t, 120, f, 'roll', dir * 9, outQuad);
  bow(s, t, 120, f, 'arm', 34, outQuad);
  bow(s, t, 150, f, 'head', dir * 9, outQuad);
  st.noise(s, t + 130, 'knock', to.x, 0.5);
  bow(s, t + 130, 70, f, 'arm', 14, outQuad);
  go(s, t + 170, 110, f, 'roll', 0);
  bow(s, t + 170, 110, f, 'head', 0);
  let at = t + 290;
  for (let i = 0; i < n; i++) {
    s.tween(at, 190, (u) => {
      f.x = mix(x0, to.x, (i + u) / n);
      f.z = mix(z0, to.z, (i + u) / n);
      f.lift = Math.sin(Math.PI * u) * 0.07;
      f.roll = Math.sin(Math.PI * u) * (i % 2 ? -5 : 5);
      f.joints.head = Math.sin(Math.PI * u) * (i % 2 ? 6 : -6);
    }, inOut);
    at += 200;
    st.noise(s, at - 20, 'tap', mix(x0, to.x, (i + 1) / n), 0.45);
  }
  bow(s, at, 260, f, 'arm', 0, outBack(2));
  nod(s, at, 320, f, 'head', 4, ring(2, 3));
  return at + 300;
};
export const WALK: Record<PieceSymbol, Walk> = { p: hop, n: gallop, r: stomp, b: slide, q: twirl, k: process };

/** Without travel through the air: the card is drawn through the page, gently. */
export const glide: Walk = (s, t, f, to) => {
  const [x0, z0] = [f.x, f.z];
  s.tween(t, 620, (u) => { f.x = mix(x0, to.x, u); f.z = mix(z0, to.z, u); }, inOut);
  return t + 640;
};
