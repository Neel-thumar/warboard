/**
 * How the puppets are played. Every function writes tweens into a scene, starting at `t`, and returns when
 * it is done; all of them must work when skipped, because the world is set to the truth afterwards.
 */
import type { Beat, PieceSymbol } from '@chess/core';
import {
  clamp, inCubic, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, rng, thereAndBack, type Ease, type Scene,
} from '../kit/timeline';
import type { Deck, Slip } from './cards';
import type { Figure, LimbName } from './figure';
import { FOOT } from './figure';
import { TABLE, type Book } from './set';

export type Spot = { x: number; z: number };
export type Stage = {
  book: Book;
  hand: Hand;
  figures(): Iterable<Figure>;
  /** A second copy of a figure in the same pose, for tearing. */
  copy(f: Figure): Figure;
  hide(f: Figure): void;
  /** Lays down what this beat leaves behind. */
  leave(beat: Beat): void;
};
type Num = 'x' | 'z' | 'lift' | 'lean' | 'turn' | 'yaw' | 'roll' | 'rise' | 'bend' | 'curl' | 'shade' | 'head';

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
const nod = (s: Scene, t: number, dur: number, f: Figure, limb: LimbName, amount: number, ease: Ease = ring()) => {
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
const reach = (s: Scene, t: number, dur: number, h: Hand, to: Partial<Hand>, ease: Ease = inOut) => {
  let from: Record<string, number> | undefined;
  s.tween(t, dur, (v) => {
    from ??= Object.fromEntries(Object.keys(to).map((k) => [k, h[k as 'x']]));
    for (const [k, v1] of Object.entries(to)) h[k as 'x'] = from[k]! + ((v1 as number) - from[k]!) * v;
  }, ease);
};

// ---------------------------------------------------------------------------------------- quiet moves
type Walk = (s: Scene, t: number, f: Figure, to: Spot, st: Stage) => number;
const far = (f: Figure, to: Spot) => Math.hypot(to.x - f.x, to.z - f.z);

/** A child's puppet on a stick: crouch, hop, plop, and the oversized head arrives last. */
const hop: Walk = (s, t, f, to) => {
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
  }
  go(s, at, 190, f, 'roll', 0, outBack(2.4));
  go(s, at, 220, f, 'lean', 0, outBack(2));
  bow(s, at, 260, f, 'arm', 0, outBack(3));
  nod(s, at, 420, f, 'head', -17, ring(2, 3));
  shake(s, at, 260, f, 'bend', 0.12, ring(1.5, 3));
  return at + 420;
};
/** A rocking horse with stage manners: turn over if the road goes left, rear, one great leap, rock to rest. */
const gallop: Walk = (s, t, f, to) => {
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
const slide: Walk = (s, t, f, to) => {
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
  go(s, e - 90, 280, f, 'roll', 0, outBack(2));
  bow(s, e - 60, 380, f, 'arm', 0, outBack(3.4));
  bow(s, e - 40, 260, f, 'head', 0, outBack(2));
  return e + 300;
};
/** She does not walk; she turns once, edge-on for a moment, and is there. */
const twirl: Walk = (s, t, f, to) => {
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
  bow(s, e - 120, 340, f, 'arm', 0, outBack(3));
  nod(s, e - 40, 380, f, 'skirt', 9, ring(2, 3));
  shake(s, e - 40, 300, f, 'roll', dir * -5, ring(1.5, 3));
  return e + 340;
};
/** Small careful steps; the crown must not fall. */
const process: Walk = (s, t, f, to) => {
  const [x0, z0] = [f.x, f.z];
  const n = Math.max(2, Math.round(far(f, to) * 2));
  bow(s, t, 160, f, 'arm', 14, outQuad);
  let at = t + 90;
  for (let i = 0; i < n; i++) {
    s.tween(at, 190, (u) => {
      f.x = mix(x0, to.x, (i + u) / n);
      f.z = mix(z0, to.z, (i + u) / n);
      f.lift = Math.sin(Math.PI * u) * 0.07;
      f.roll = Math.sin(Math.PI * u) * (i % 2 ? -5 : 5);
      f.joints.head = Math.sin(Math.PI * u) * (i % 2 ? 6 : -6);
    }, inOut);
    at += 200;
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

// ------------------------------------------------------------------------------------------- captures
const near = (st: Stage, c: Spot, not: Figure[]) =>
  [...st.figures()].filter((o) => !not.includes(o)).map((o) => ({ o, d: Math.hypot(o.homeX - c.x, o.homeZ - c.z) })).filter((n) => n.d < 1.9).sort((a, b) => a.d - b.d).slice(0, 7);

/** Those beside it look, lean away and are blown by the air of the blow. */
function flinch(s: Scene, look: number, blow: number, calm: number, st: Stage, c: Spot, not: Figure[]) {
  for (const { o, d } of near(st, c, not)) {
    const dx = o.homeX - c.x;
    const late = d * 45;
    // Their fright is printed on the back of the head, looking left; those on the left already face it.
    if (dx > 0.3) {
      go(s, look + late, 150, o, 'head', 180, inOut);
      go(s, calm + late * 2, 190, o, 'head', 0, inOut);
    }
    const away = dx ? -Math.sign(dx) : 1;
    go(s, blow + late * 0.4, 90, o, 'roll', (away * 13) / d, outQuad);
    shake(s, blow + late * 0.4, 420, o, 'bend', -0.32 / d, ring(2, 3));
    nod(s, blow + late * 0.4, 460, o, 'arm', 20 / d, ring(2.4, 3));
    go(s, blow + 260 + late, 420, o, 'roll', (away * 4) / d, inOut);
    go(s, calm + late * 2, 360, o, 'roll', 0, outBack(2));
  }
}
/** Where a torn-off half ends up: on the table, Morning's fallen to the left, Evening's to the right. */
export function grave(beat: Beat, flipped: boolean) {
  const r = rng(`${beat.ply}${beat.victim!.id}grave`);
  const side = (beat.color === 'b') !== flipped ? -1 : 1;
  return { x: side * (7.3 + r() * 1.7), z: -3.4 + r() * 7, yaw: (r() - 0.5) * 140, lift: TABLE + 0.02 + beat.ply * 0.0016 };
}
/** The line a figure tears along; the same for the scene and for the scrap that stays. */
export function rip(beat: Beat, height: number) {
  const r = rng(`${beat.ply}${beat.victim!.id}rip`);
  const angle = Math.PI / 2 + (r() - 0.5) * 0.5;
  return { angle, at: height * (0.5 + r() * 0.08) * Math.sin(angle), seed: r() * 40 };
}
export const layGrave = (f: Figure, g: ReturnType<typeof grave>) => {
  f.pivotX = 0;
  f.pivotY = f.role.height * 0.75;
  Object.assign(f, { x: g.x, z: g.z, lift: g.lift, yaw: g.yaw, lean: 54, rise: 1, roll: 0, turn: 0, bend: 0, grounded: false, joints: {}, head: 180 });
};

/** Which way the hero comes from: always beside the victim, where both can be seen. */
function approach(s: Scene, t: number, hero: Figure, victim: Figure, to: Spot) {
  const side = Math.abs(hero.x - to.x) > 0.3 ? Math.sign(hero.x - to.x) : hero.color === 'w' ? -1 : 1;
  const spot = { x: to.x + side * (hero.type === 'n' || hero.type === 'p' ? 0.96 : 0.84), z: to.z + 0.08 };
  if (side > 0) go(s, t + 40, 180, hero, 'turn', 180);
  // The victim sees it coming a moment too late.
  if (side > 0) go(s, t + 250, 150, victim, 'turn', 180);
  go(s, t + 270, 150, victim, 'head', 180);
  shake(s, t + 270, 220, victim, 'lift', 0.09, thereAndBack);
  return { side, spot };
}

/** Torn in two. The paper resists, gives, and for a moment the lower half has not noticed. */
export function tearing(s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, beat: Beat, flipped: boolean) {
  const { side, spot } = approach(s, 0, hero, victim, to);
  const [x0, z0] = [hero.x, hero.z];
  const horse = hero.type === 'n';
  // Anticipation and the leap.
  go(s, 0, 100, hero, 'roll', -7, outQuad);
  go(s, 100, 160, hero, 'roll', 22, outBack(1.4));
  bow(s, 90, 170, hero, horse ? 'leg' : 'arm', horse ? 42 : 30, outBack(2));
  s.tween(250, 330, (u) => {
    hero.x = mix(x0, spot.x, u);
    hero.z = mix(z0, spot.z, u);
    hero.lift = 4 * u * (1 - u) * (horse ? 1.2 : 0.7);
  }, linear);
  go(s, 250, 330, hero, 'roll', -8);
  bow(s, 330, 240, hero, horse ? 'leg' : 'arm', -20);
  go(s, 580, 110, hero, 'roll', 12, outQuad);
  bow(s, 580, 110, hero, 'head', 20, outQuad);
  // The bite.
  go(s, 700, 90, hero, 'roll', -13, inCubic);
  go(s, 700, 90, hero, 'x', to.x + side * (horse ? 0.78 : 0.64), inCubic);
  bow(s, 700, 90, hero, 'head', horse ? 6 : -8, inCubic);
  if (!horse) bow(s, 700, 90, hero, 'arm', -46, inCubic);
  const CONTACT = 790;
  go(s, CONTACT - 20, 60, victim, 'roll', side * -7, outQuad);
  flinch(s, 330, CONTACT + 130, 1750, st, to, [hero, victim]);
  // Held: 130 ms in which nothing at all moves.
  const RIP = CONTACT + 190;
  const line = rip(beat, victim.role.height);
  let upper!: Figure;
  let lower!: Figure;
  s.call(RIP - 1, () => {
    upper = st.copy(victim);
    lower = st.copy(victim);
    st.hide(victim);
    upper.tear(line.at, 99, line.angle, line.seed);
    lower.tear(-99, line.at, line.angle, line.seed);
    upper.grounded = false;
    // It hangs by its far end first.
    const y = line.at / Math.sin(line.angle);
    upper.hold((side > 0 ? 1 : -1) * -victim.role.half * 0.6 * Math.cos((victim.turn * Math.PI) / 180) * -1, y);
  });
  const up = { roll: 0 };
  const swing = (t: number, dur: number, to: number, ease: Ease) => {
    let from: number | undefined;
    s.tween(t, dur, (v) => { from ??= up.roll; up.roll = mix(from, to, v); upper.roll = side * 7 * -1 * Math.cos((upper.turn * Math.PI) / 180) + up.roll * -side * Math.cos((upper.turn * Math.PI) / 180); }, ease);
  };
  swing(RIP, 80, 9, outQuad);
  swing(RIP + 130, 110, 34, inOut);
  go(s, RIP, 80, hero, 'roll', -5, outQuad);
  go(s, RIP + 130, 160, hero, 'roll', 19, outBack(1.6));
  bow(s, RIP + 130, 160, hero, 'head', 16, outBack(1.6));
  if (!horse) bow(s, RIP + 130, 160, hero, 'arm', 34, outBack(1.6));
  s.effect(RIP + 130, () => {});
  shake(s, RIP + 130, 500, st.book as never, 'swing' as never, 0.35, ring(2.5, 3));
  // Free: carried up by the hero, shown to everyone.
  let from: { x: number; z: number; lift: number } | undefined;
  s.tween(RIP + 250, 170, (v) => {
    from ??= { x: upper.x, z: upper.z, lift: upper.lift };
    upper.x = mix(from.x, to.x + side * 0.26, v);
    upper.z = mix(from.z, from.z + 0.16, v);
    upper.lift = mix(from.lift, victim.role.height * 0.62 + 0.42, v);
  }, outCubic);
  // The lower half has not noticed. It feels for its head; then it does notice.
  const s0 = RIP + 250;
  s.tween(s0 + 60, 330, (v) => { lower.roll = v * 5; lower.joints.arm = Math.abs(v) * 34; }, ring(1.5, 1.4));
  let sank: { lift: number; z: number } | undefined;
  s.tween(s0 + 430, 330, (v) => {
    sank ??= { lift: lower.lift, z: lower.z };
    const q = v * 0.98;
    lower.grounded = false;
    lower.lift = sank.lift - q * 0.84;
    lower.z = sank.z + q * 0.56;
  }, (u) => (Math.floor(u * 3) + outBack(1)(clamp((u * 3) % 1 * 1.6))) / 3 * (u < 1 ? 1 : 0) + (u < 1 ? 0 : 1));
  s.call(s0 + 200, () => st.leave(beat));
  // Tossed aside: it goes the way paper goes, side to side, and joins the others on the table.
  const toss = s0 + 480;
  go(s, toss - 90, 90, hero, 'roll', 6, inQuad);
  go(s, toss, 110, hero, 'roll', 22, outQuad);
  const g = grave(beat, flipped);
  let a: { x: number; z: number; lift: number; roll: number; lean: number } | undefined;
  s.tween(toss, 1000, (_, u) => {
    a ??= { x: upper.x, z: upper.z, lift: upper.lift, roll: upper.roll, lean: upper.lean };
    const v = outQuad(u);
    upper.x = mix(a.x, g.x, v) + Math.sin(u * 15) * 0.35 * (1 - u);
    upper.z = mix(a.z, g.z, v);
    upper.lift = mix(a.lift, g.lift, inQuad(u)) + Math.sin(Math.PI * Math.min(1, u * 1.25)) * 1.5;
    upper.roll = a.roll * (1 - v) + Math.sin(u * 15 + 1) * 26 * (1 - u);
    upper.lean = mix(a.lean, 54, v) + Math.sin(u * 17) * 30 * (1 - u);
    upper.yaw = g.yaw * v;
  }, linear);
  // The hero takes the square, and only then breathes.
  const step = s0 + 640;
  const land = step + 260;
  let h: Spot | undefined;
  s.tween(step, 260, (u) => {
    h ??= { x: hero.x, z: hero.z };
    hero.x = mix(h.x, to.x, u);
    hero.z = mix(h.z, to.z, u);
    hero.lift = 4 * u * (1 - u) * 0.4;
  }, linear);
  go(s, step, 260, hero, 'roll', -9);
  go(s, land, 80, hero, 'roll', 0);
  shake(s, land + 30, 480, hero, 'roll', 12, ring(2, 2.6));
  for (const l of ['leg', 'arm', 'head'] as const) bow(s, land, 220, hero, l, 0, outBack(2));
  if (side > 0) go(s, land + 150, 200, hero, 'turn', 0);
}

/** Knocked flat; then somebody has to clear the stage. */
export function cleared(s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, beat: Beat) {
  const { side, spot } = approach(s, 0, hero, victim, to);
  const heavy = hero.type === 'r';
  const h = victim.role.height;
  const face = side > 0 ? 180 : 0;
  // He comes up close and takes aim.
  const [x0, z0] = [hero.x, hero.z];
  go(s, 0, 90, hero, 'lean', -8, outQuad);
  s.tween(90, 320, (u) => {
    hero.x = mix(x0, spot.x + side * 0.06, u);
    hero.z = mix(z0, spot.z, u);
    hero.lift = 4 * u * (1 - u) * (heavy ? 0.25 : 0.45);
  }, heavy ? inOut : linear);
  go(s, 380, 90, hero, 'lean', 0);
  go(s, 400, 170, hero, 'roll', heavy ? 8 * side * -1 : 13, outQuad);
  bow(s, 400, 170, hero, 'arm', 30, outQuad);
  // The thrust: a pencil levelled like a lance.
  const CONTACT = 660;
  go(s, 590, 70, hero, 'roll', heavy ? 9 * side : -15, inCubic);
  bow(s, 580, 80, hero, 'arm', hero.type === 'p' ? -76 : -40, inCubic);
  go(s, 590, 70, hero, 'x', to.x + side * (hero.type === 'p' ? 0.8 : hero.role.half + 0.28), inCubic);
  go(s, CONTACT - 15, 50, victim, 'roll', -6, outQuad);
  go(s, CONTACT - 15, 50, victim, 'bend', -0.3, outQuad);
  // 130 ms: contact, held.
  const f0 = CONTACT + 130;
  go(s, f0, 150, victim, 'lean', 22, outQuad);
  go(s, f0, 150, victim, 'bend', 0.1, outQuad);
  bow(s, f0, 100, victim, 'arm', 60, outQuad);
  bow(s, f0 + 100, 100, victim, 'arm', -30);
  bow(s, f0 + 200, 100, victim, 'arm', 70);
  go(s, f0 + 150, 170, victim, 'lean', 6);
  // ... nearly saved ...
  go(s, f0 + 370, 190, victim, 'lean', 53.4, inQuad);
  go(s, f0 + 370, 190, victim, 'bend', -0.12, inQuad);
  go(s, f0 + 370, 190, victim, 'roll', 0);
  // It comes to lie across the square, away from the blow: seen from above, a fallen card must lie askew.
  go(s, f0 + 330, 260, victim, 'yaw', side * 62, inQuad);
  go(s, f0 + 370, 190, victim, 'x', to.x + side * 0.22, inQuad);
  go(s, f0 + 370, 190, victim, 'z', to.z - 0.16, inQuad);
  const SLAP = f0 + 560;
  go(s, SLAP, 60, victim, 'bend', 0, outQuad);
  bow(s, SLAP, 120, victim, 'arm', 8, outQuad);
  s.call(SLAP, () => { victim.grounded = false; });
  shake(s, SLAP, 420, st.book as never, 'swing' as never, 0.4, ring(2.5, 3));
  flinch(s, 340, SLAP, SLAP + 900, st, to, [hero, victim]);
  go(s, f0, 180, hero, 'roll', 0, outBack(2));
  bow(s, f0 + 60, 260, hero, 'arm', 0, outBack(2));
  // The glove: first its shadow, then itself, in no hurry, finger and thumb.
  const hand = st.hand;
  const up = h * 0.86 * victim.role.size;
  const fallen = (side * 62 * Math.PI) / 180;
  const grip = { x: to.x + side * 0.22 - Math.sin(fallen) * up, y: 0.1, z: to.z - 0.16 + FOOT - Math.cos(fallen) * up };
  s.call(SLAP - 60, () => { Object.assign(hand, { on: true, x: to.x + 1.6, y: 9.5, z: to.z - 9, lean: 34, roll: 10, pinch: 0 }); });
  reach(s, SLAP - 60, 420, hand, { x: grip.x + 0.1, y: 0.75, z: grip.z - 0.3, roll: 4 }, outCubic);
  reach(s, SLAP + 380, 110, hand, { x: grip.x, y: grip.y, z: grip.z, roll: 0 }, inOut);
  reach(s, SLAP + 480, 80, hand, { pinch: 1 }, outQuad);
  if (hero.type !== 'r') bow(s, SLAP + 120, 200, hero, 'head', 13, inOut);
  const LIFT = SLAP + 640;
  s.call(LIFT, () => { victim.hold(0, h * 0.86); victim.turn = face; Object.assign(victim, { x: grip.x, z: grip.z - FOOT }); st.leave(beat); });
  // Lifted by the collar: it swings, and its arm waves goodbye because nobody is holding it.
  s.tween(LIFT, 620, (v, u) => {
    hand.x = grip.x + v * 1.3;
    hand.y = grip.y + v * 9.4;
    hand.z = grip.z - v * 8.6;
    hand.roll = v * 8;
    victim.x = hand.x;
    victim.lift = hand.y - 0.02;
    victim.z = hand.z - FOOT + 0.02;
    victim.lean = mix(53.4, 2, Math.min(1, u * 2.6));
    victim.yaw = side * 62 * (1 - Math.min(1, u * 2.2));
    victim.roll = Math.sin(u * 11) * 20 * (1 - u * 0.5);
    victim.joints.arm = 40 + Math.sin(u * 30) * 34;
  }, (u) => u * u * (0.35 + 0.65 * u));
  s.call(LIFT + 620, () => { hand.on = false; st.hide(victim); });
  // Our hero looks up after it, then remembers the square.
  const step = LIFT + 260;
  let p: Spot | undefined;
  s.tween(step, 300, (u) => {
    p ??= { x: hero.x, z: hero.z };
    hero.x = mix(p.x, to.x, u);
    hero.z = mix(p.z, to.z, u);
    hero.lift = 4 * u * (1 - u) * (heavy ? 0.12 : 0.34);
  }, linear);
  go(s, step + 300, 220, hero, 'roll', 0, outBack(2));
  bow(s, step + 300, 260, hero, 'head', 0, outBack(2.4));
  bow(s, step + 300, 260, hero, 'arm', 0, outBack(2.4));
  shake(s, step + 300, 300, hero, 'roll', 7, ring(1.5, 3));
  if (side > 0) go(s, step + 200, 200, hero, 'turn', 0);
}

/** Calm: the fallen card is posted back through its slot, slowly, like a letter. */
export function posted(s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, beat: Beat) {
  s.tween(0, 760, (u) => {
    victim.grounded = false;
    victim.lift = -u * victim.role.height * 0.9;
    victim.z = victim.homeZ + u * victim.role.height * 0.62;
    victim.shade = 1 - u * 0.35;
  }, inOut);
  s.call(700, () => { st.hide(victim); st.leave(beat); });
  glide(s, 520, hero, to, st);
}
