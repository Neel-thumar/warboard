/**
 * Thirteen ways to leave a picture book. Each piece has two of its own and never repeats itself; nobody
 * dies, they are torn, folded, posted, pasted over, and put to bed on the table by the stagehand.
 * Every function ends with the hero on the square; the world tidies up whatever is left.
 */
import type { Beat } from '@chess/core';
import { clamp, inCubic, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, rng, thereAndBack, type Ease, type Scene } from '../kit/timeline';
import { bow, glide, go, move, nod, reach, shake, type Bed, type Spot, type Stage } from './acting';
import { FOOT, type Figure } from './figure';
import type { Manner, Thing } from './props';

type Capture = (s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, beat: Beat) => void;
const RAD = Math.PI / 180;

/** Two ideas for each piece; the next one by the same kind of piece is always the other. */
const IDEAS: Record<string, [Manner, Manner]> = { p: ['poke', 'ball'], n: ['tear', 'kick'], b: ['post', 'slip'], r: ['press', 'box'], q: ['dart', 'boat'], k: ['snip', 'tab'] };
export function manner(beat: Beat, past: readonly Beat[]): Manner {
  if (beat.capture!.enPassant) return 'door';
  let n = beat.piece.charCodeAt(0) & 1;
  for (const b of past) {
    if (b.ply >= beat.ply) break;
    if (b.capture && b.piece === beat.piece && !b.capture.enPassant) n++;
  }
  return IDEAS[beat.piece]![n % 2]!;
}

// ------------------------------------------------------------------------------------------ shared parts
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
const lampShakes = (s: Scene, t: number, st: Stage, amount: number) => shake(s, t, 480, st.book as never, 'swing' as never, amount, ring(2.5, 3));

/** The hero jumps to a place beside the victim, where both can be seen; the victim notices too late. */
function approach(s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, gap: number, high = 0.5, wish?: number) {
  const side = wish ?? (Math.abs(hero.x - to.x) > 0.3 ? Math.sign(hero.x - to.x) : hero.color === 'w' ? -1 : 1);
  // Sent to the far side, he walks round in front, not through.
  const round = (hero.x - to.x) * side < -0.3 ? 0.6 : 0;
  const spot = { x: to.x + side * gap, z: to.z + 0.08 };
  const [x0, z0] = [hero.x, hero.z];
  go(s, 0, 100, hero, 'lean', -8, outQuad);
  s.tween(100, 330, (u) => {
    hero.x = mix(x0, spot.x, u);
    hero.z = mix(z0, spot.z, u) + Math.sin(Math.PI * u) * round;
    hero.lift = 4 * u * (1 - u) * high;
  }, hero.type === 'r' ? inOut : linear);
  if (side > 0) go(s, 60, 180, hero, 'turn', 180);
  go(s, 400, 100, hero, 'lean', 0, outBack(2));
  if (side > 0) go(s, 270, 150, victim, 'turn', 180);
  go(s, 290, 150, victim, 'head', 180);
  shake(s, 290, 220, victim, 'lift', 0.09, thereAndBack);
  st.noise(s, 425, hero.type === 'r' ? 'thud' : 'tap', spot.x, 0.7);
  return { side, spot };
}
/** One hop on to the square, and a breath. */
function take(s: Scene, t: number, st: Stage, hero: Figure, to: Spot, side: number) {
  let h: Spot | undefined;
  s.tween(t, 260, (u) => {
    h ??= { x: hero.x, z: hero.z };
    hero.x = mix(h.x, to.x, u);
    hero.z = mix(h.z, to.z, u);
    hero.lift = 4 * u * (1 - u) * (hero.type === 'r' ? 0.14 : 0.36);
  }, linear);
  st.noise(s, t + 250, hero.type === 'r' ? 'thud' : 'tap', to.x, 0.9);
  go(s, t, 250, hero, 'roll', 0);
  go(s, t + 180, 200, hero, 'lean', 0, outBack(2));
  shake(s, t + 270, 380, hero, 'roll', 8, ring(1.8, 2.8));
  for (const l of ['leg', 'arm', 'head'] as const) bow(s, t + 200, 240, hero, l, 0, outBack(2.4));
  if (side > 0 || hero.turn) go(s, t + 170, 200, hero, 'turn', 0);
}
/** Paper never falls straight: side to side, and to bed with the others. */
function toss(s: Scene, t: number, dur: number, f: Figure, g: Bed, high = 1.5, spin = 0) {
  let a: { x: number; z: number; lift: number; roll: number; lean: number; yaw: number } | undefined;
  s.tween(t, dur, (_, u) => {
    a ??= { x: f.x, z: f.z, lift: f.lift, roll: f.roll, lean: f.lean, yaw: f.yaw };
    const v = outQuad(u);
    f.grounded = false;
    f.x = mix(a.x, g.x, v) + Math.sin(u * 15) * 0.35 * (1 - u);
    f.z = mix(a.z, g.z, v);
    f.lift = mix(a.lift, g.lift, inQuad(u)) + Math.sin(Math.PI * Math.min(1, u * 1.25)) * high;
    f.roll = (a.roll + spin * v) * (1 - v) + Math.sin(u * 15 + 1) * 24 * (1 - u) + (spin ? spin * v * (1 - v) : 0);
    f.lean = mix(a.lean, bedLean(f), v) + Math.sin(u * 17) * 26 * (1 - u);
    f.yaw = mix(a.yaw, g.yaw, v);
  }, linear);
}
const bedLean = (f: Figure) => 87.4 - f.role.lean;
/** Lies where the bed is, face up. */
export function tuckIn(f: Figure, g: Bed) {
  f.rest();
  Object.assign(f, { x: g.x, z: g.z, lift: g.lift, yaw: g.yaw, lean: bedLean(f), grounded: false });
  if (f.type === 'r') Object.assign(f, { lean: 0, rise: 0.02 });
}
/** Posted into the page here; delivered to the table there, out from under the edge of the book. */
function delivered(s: Scene, t: number, f: Figure, g: Bed) {
  s.call(t, () => { tuckIn(f, g); f.x = g.side * 5; });
  s.tween(t, 420, (v) => { f.x = mix(g.side * 5, g.x, v); }, outBack(1.1));
}
/** The line a figure tears along; the same for the scene and for the scrap that stays. */
export function rip(beat: Beat, height: number) {
  const r = rng(`${beat.ply}${beat.victim!.id}rip`);
  const angle = Math.PI / 2 + (r() - 0.5) * 0.5;
  return { angle, at: height * (0.48 + r() * 0.08) * Math.sin(angle), seed: r() * 40 };
}
/** Slides down through a slot in the page, in three pulls, waving. */
function sink(s: Scene, t: number, dur: number, f: Figure, pulls = 3) {
  let from: { lift: number; z: number } | undefined;
  s.tween(t, dur, (v) => {
    from ??= { lift: f.lift, z: f.z };
    f.grounded = false;
    const deep = f.role.height * f.role.size * 1.04;
    const lean = (f.role.lean + f.lean) * RAD;
    f.lift = from.lift - v * deep * Math.cos(lean);
    f.z = from.z + v * deep * Math.sin(lean);
  }, pulls ? (u) => (u >= 1 ? 1 : (Math.floor(u * pulls) + inOut(clamp(((u * pulls) % 1) * 1.6))) / pulls) : inOut);
}

// ----------------------------------------------------------------------------------------------- knights
/** Torn in two. The paper resists, gives, and for a moment the lower half has not noticed. */
const tear: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.96, 1.2);
  go(s, 100, 160, hero, 'roll', 22, outBack(1.4));
  bow(s, 90, 170, hero, 'leg', 42, outBack(2));
  go(s, 270, 300, hero, 'roll', -8);
  bow(s, 330, 240, hero, 'leg', -20);
  go(s, 560, 110, hero, 'roll', 12, outQuad);
  bow(s, 560, 110, hero, 'head', 20, outQuad);
  // The bite.
  go(s, 670, 90, hero, 'roll', -13, inCubic);
  go(s, 670, 90, hero, 'x', to.x + side * 0.78, inCubic);
  bow(s, 670, 90, hero, 'head', 6, inCubic);
  const CONTACT = 760;
  go(s, CONTACT - 20, 60, victim, 'roll', side * -7, outQuad);
  flinch(s, 330, CONTACT + 130, 1750, st, to, [hero, victim]);
  // Held: 130 ms in which nothing at all moves.
  const RIP = CONTACT + 180;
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
    upper.hold((side > 0 ? 1 : -1) * victim.role.half * 0.6 * Math.cos(victim.turn * RAD), line.at / Math.sin(line.angle));
  });
  st.noise(s, RIP, 'tear', to.x);
  const up = { roll: 0 };
  const swing = (t: number, dur: number, by: number, ease: Ease) => {
    let from: number | undefined;
    s.tween(t, dur, (v) => {
      from ??= up.roll;
      up.roll = mix(from, by, v);
      upper.roll = -side * (7 + up.roll) * Math.cos(upper.turn * RAD);
    }, ease);
  };
  swing(RIP, 80, 9, outQuad);
  swing(RIP + 130, 110, 34, inOut);
  go(s, RIP, 80, hero, 'roll', -5, outQuad);
  go(s, RIP + 130, 160, hero, 'roll', 19, outBack(1.6));
  bow(s, RIP + 130, 160, hero, 'head', 16, outBack(1.6));
  lampShakes(s, RIP + 130, st, 0.35);
  // Free: carried up by the hero, shown to everyone.
  let from: { x: number; z: number; lift: number } | undefined;
  s.tween(RIP + 250, 170, (v) => {
    from ??= { x: upper.x, z: upper.z, lift: upper.lift };
    upper.x = mix(from.x, to.x + side * 0.26, v);
    upper.z = mix(from.z, from.z + 0.16, v);
    upper.lift = mix(from.lift, victim.role.height * 0.62 + 0.42, v);
  }, outCubic);
  // The lower half feels for its head; then it does notice.
  const s0 = RIP + 250;
  s.tween(s0 + 60, 330, (v) => { lower.roll = v * 5; lower.joints.arm = Math.abs(v) * 34; }, ring(1.5, 1.4));
  s.call(s0 + 200, () => st.leave(beat));
  s.call(s0 + 430, () => sinkNow(lower));
  let sank: { lift: number; z: number } | undefined;
  const sinkNow = (f: Figure) => { sank = { lift: f.lift, z: f.z }; f.grounded = false; };
  s.tween(s0 + 430, 330, (v) => { if (sank) { lower.lift = sank.lift - v * 0.82; lower.z = sank.z + v * 0.55; } }, (u) => (u >= 1 ? 1 : (Math.floor(u * 3) + outBack(1)(clamp(((u * 3) % 1) * 1.6))) / 3));
  st.noise(s, s0 + 430, 'slot', to.x, 0.6);
  const throwAt = s0 + 480;
  go(s, throwAt - 90, 90, hero, 'roll', 6, inQuad);
  go(s, throwAt, 110, hero, 'roll', 22, outQuad);
  s.call(throwAt, () => toBed(upper));
  const g = st.bed(beat);
  let a: { x: number; z: number; lift: number; roll: number; lean: number } | undefined;
  const toBed = (f: Figure) => { a = { x: f.x, z: f.z, lift: f.lift, roll: f.roll, lean: f.lean }; };
  s.tween(throwAt, 1000, (_, u) => {
    if (!a) return;
    const v = outQuad(u);
    upper.x = mix(a.x, g.x, v) + Math.sin(u * 15) * 0.35 * (1 - u);
    upper.z = mix(a.z, g.z - 0.6, v);
    upper.lift = mix(a.lift, g.lift, inQuad(u)) + Math.sin(Math.PI * Math.min(1, u * 1.25)) * 1.5;
    upper.roll = a.roll * (1 - v) + Math.sin(u * 15 + 1) * 26 * (1 - u);
    upper.lean = mix(a.lean, bedLean(upper), v) + Math.sin(u * 17) * 30 * (1 - u);
    upper.yaw = g.yaw * v;
  }, linear);
  take(s, s0 + 640, st, hero, to, side);
};
/** Turns his back, thinks about it, and bucks. */
const kick: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 1.02, 0.9);
  go(s, 440, 190, hero, 'turn', side > 0 ? 0 : 180);
  st.noise(s, 450, 'clop', to.x, 0.6);
  // The victim, relieved, looks away again. Then the rocker goes down in front.
  go(s, 560, 120, victim, 'head', 0);
  go(s, 640, 130, hero, 'roll', 17, outQuad);
  bow(s, 640, 130, hero, 'head', 14, outQuad);
  go(s, 790, 90, hero, 'roll', -34, inCubic);
  go(s, 790, 90, hero, 'x', to.x + side * 0.74, inCubic);
  bow(s, 790, 90, hero, 'head', -16, inCubic);
  const HIT = 880;
  st.noise(s, HIT, 'slap', to.x);
  st.noise(s, HIT + 20, 'clop', to.x);
  go(s, HIT - 10, 40, victim, 'bend', 0.55, outQuad);
  go(s, HIT - 10, 40, victim, 'roll', side * 14, outQuad);
  go(s, HIT, 30, victim, 'head', 180);
  flinch(s, 760, HIT + 120, HIT + 900, st, to, [hero, victim]);
  lampShakes(s, HIT + 120, st, 0.4);
  const FLY = HIT + 130;
  s.call(FLY, () => { victim.hold(0, victim.role.height * 0.45); st.leave(beat); });
  toss(s, FLY, 1050, victim, { ...st.bed(beat), z: st.bed(beat).z - victim.role.height * 0.45 }, 2.6, side * 900);
  go(s, FLY + 200, 500, victim, 'bend', 0);
  st.noise(s, FLY, 'flutter', to.x);
  go(s, FLY, 260, hero, 'roll', 10, outBack(2));
  bow(s, FLY + 80, 240, hero, 'head', 0, outBack(2));
  // He never looks round to see where it went.
  go(s, FLY + 330, 200, hero, 'roll', 0);
  take(s, FLY + 420, st, hero, to, side);
};

// ------------------------------------------------------------------------------------------------- pawns
/** Poked over with a pencil; then the glove carries the card to bed. */
const poke: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 1.02);
  const h = victim.role.height;
  go(s, 430, 150, hero, 'roll', 13, outQuad);
  bow(s, 430, 150, hero, 'arm', 30, outQuad);
  const CONTACT = 660;
  go(s, 590, 70, hero, 'roll', -15, inCubic);
  bow(s, 580, 80, hero, 'arm', -76, inCubic);
  go(s, 590, 70, hero, 'x', to.x + side * 0.8, inCubic);
  go(s, CONTACT - 15, 50, victim, 'roll', -6, outQuad);
  go(s, CONTACT - 15, 50, victim, 'bend', -0.3, outQuad);
  st.noise(s, CONTACT, 'poke', to.x);
  const f0 = CONTACT + 130;
  go(s, f0, 150, victim, 'lean', 22, outQuad);
  go(s, f0, 150, victim, 'bend', 0.1, outQuad);
  bow(s, f0, 100, victim, 'arm', 60, outQuad);
  bow(s, f0 + 100, 100, victim, 'arm', -30);
  bow(s, f0 + 200, 100, victim, 'arm', 70);
  // ... nearly saved ...
  go(s, f0 + 150, 170, victim, 'lean', 6);
  const flat = victim.type === 'r' ? 60 : bedLean(victim);
  go(s, f0 + 370, 190, victim, 'lean', flat, inQuad);
  go(s, f0 + 370, 190, victim, 'bend', 0, inQuad);
  go(s, f0 + 370, 190, victim, 'roll', 0);
  // It comes to lie across the square: seen from above, a fallen card must lie askew.
  go(s, f0 + 330, 260, victim, 'yaw', side * 62, inQuad);
  go(s, f0 + 370, 190, victim, 'x', to.x + side * 0.22, inQuad);
  go(s, f0 + 370, 190, victim, 'z', to.z - 0.16, inQuad);
  const SLAP = f0 + 560;
  bow(s, SLAP, 120, victim, 'arm', 8, outQuad);
  s.call(SLAP, () => { victim.grounded = false; });
  st.noise(s, SLAP - 8, 'slap', to.x);
  lampShakes(s, SLAP, st, 0.4);
  flinch(s, 340, SLAP, SLAP + 900, st, to, [hero, victim]);
  go(s, f0, 180, hero, 'roll', 0, outBack(2));
  bow(s, f0 + 60, 260, hero, 'arm', 0, outBack(2));
  // The glove: first its shadow, then itself, in no hurry, finger and thumb.
  const { hand } = st;
  const g = st.bed(beat);
  const up = h * 0.86 * victim.role.size;
  const fallen = side * 62 * RAD;
  const grip = { x: to.x + side * 0.22 - Math.sin(fallen) * up, z: to.z - 0.16 + FOOT - Math.cos(fallen) * up };
  s.call(SLAP - 60, () => { Object.assign(hand, { on: true, x: to.x + 1.6, y: 9.5, z: to.z - 9, lean: 34, roll: 10, pinch: 0 }); });
  reach(s, SLAP - 60, 420, hand, { x: grip.x + 0.1, y: 0.75, z: grip.z - 0.3, roll: 4 }, outCubic);
  reach(s, SLAP + 380, 110, hand, { x: grip.x, y: 0.1, z: grip.z, roll: 0 }, inOut);
  reach(s, SLAP + 480, 80, hand, { pinch: 1 }, outQuad);
  bow(s, SLAP + 120, 200, hero, 'head', 13, inOut);
  const LIFT = SLAP + 640;
  s.call(LIFT, () => { victim.hold(0, h * 0.86); Object.assign(victim, { x: grip.x, z: grip.z - FOOT }); st.leave(beat); });
  st.noise(s, LIFT, 'flutter', to.x, 0.7);
  // Lifted by the collar: it swings, and its arm waves goodbye because nobody is holding it.
  const lay = { x: g.x - Math.sin(g.yaw * RAD) * up, z: g.z + FOOT - Math.cos(g.yaw * RAD) * up };
  s.tween(LIFT, 820, (v, u) => {
    hand.x = mix(grip.x, lay.x, v);
    hand.z = mix(grip.z, lay.z, v);
    hand.y = mix(0.1, g.lift + 0.08, v) + Math.sin(Math.PI * u) * 2.7;
    const air = Math.sin(Math.PI * clamp(u * 1.02));
    victim.x = hand.x;
    victim.lift = hand.y - 0.02;
    victim.z = hand.z - FOOT + 0.02;
    victim.lean = mix(flat, 2, Math.min(1, air * 1.6));
    victim.yaw = mix(side * 62 * (1 - Math.min(1, u * 2.2)), g.yaw, clamp(u * 2 - 1));
    victim.roll = Math.sin(u * 13) * 20 * air;
    victim.joints.arm = 40 * air + Math.sin(u * 34) * 34 * air;
  }, inOut);
  st.noise(s, LIFT + 800, 'tap', g.x, 0.5);
  reach(s, LIFT + 840, 80, hand, { pinch: 0 }, outQuad);
  s.tween(LIFT + 900, 380, (v) => { hand.y = g.lift + 0.08 + v * 9; hand.z = lay.z - v * 9; }, inQuad);
  take(s, LIFT + 240, st, hero, to, side);
};
/** What children do with paper they do not like. */
const ball: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.92);
  go(s, 480, 90, hero, 'lean', 12, outQuad);
  const g = st.bed(beat);
  let t = 600;
  for (const [i, c] of [0.34, 0.66, 1].entries()) {
    go(s, t - 60, 70, hero, 'x', to.x + side * (0.7 - i * 0.05), inQuad);
    bow(s, t - 60, 70, hero, 'arm', -50, inQuad);
    go(s, t, 110, victim, 'crush', c, outCubic);
    st.noise(s, t, 'crumple', to.x, 0.7 + i * 0.15);
    bow(s, t + 80, 90, hero, 'arm', 14, outQuad);
    shake(s, t, 110, hero, 'roll', side * 6, thereAndBack);
    if (!i) go(s, t, 60, victim, 'head', 180);
    t += i === 0 ? 260 : 190;
  }
  flinch(s, 380, 640, 1700, st, to, [hero, victim]);
  // It drops, bounces, and is considered.
  s.call(t, () => { victim.grounded = false; Object.assign(victim, { lean: -victim.role.lean, turn: 0, roll: 0, bend: 0 }); st.leave(beat); });
  s.tween(t, 300, (_, u) => { victim.lift = Math.abs(Math.sin(u * Math.PI * 2)) * 0.22 * (1 - u); victim.z = victim.homeZ - 0.1 * u; victim.roll = u * 90; }, linear);
  st.noise(s, t + 60, 'tap', to.x, 0.5);
  nod(s, t + 60, 320, hero, 'head', 12, thereAndBack);
  const KICK = t + 420;
  go(s, KICK - 130, 90, hero, 'roll', -14, outQuad);
  go(s, KICK - 40, 60, hero, 'roll', 20, inCubic);
  st.noise(s, KICK, 'poke', to.x);
  let a: { x: number; z: number } | undefined;
  s.tween(KICK, 900, (v, u) => {
    a ??= { x: victim.x, z: victim.z };
    victim.x = mix(a.x, g.x, v);
    victim.z = mix(a.z, g.z - 0.3, v);
    victim.lift = mix(0, g.lift + 0.02, u) + Math.abs(Math.sin(u * Math.PI * 2.5)) * 1.5 * (1 - u) ** 1.2;
    victim.roll = 90 - g.side * 900 * v;
  }, outQuad);
  st.noise(s, KICK + 370, 'tap', g.x, 0.4);
  go(s, KICK + 100, 200, hero, 'roll', 0, outBack(2));
  take(s, KICK + 300, st, hero, to, side);
};

// ----------------------------------------------------------------------------------------------- bishops
/** Stamped, cancelled, and posted. */
const post: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.84);
  // He raises the staff and lets everybody read what it says on the end of it.
  bow(s, 440, 220, hero, 'arm', 32, outBack(1.6));
  go(s, 440, 220, hero, 'lift', 0.34, outCubic);
  go(s, 700, 80, hero, 'lift', 0, inCubic);
  bow(s, 700, 80, hero, 'arm', -58, inCubic);
  go(s, 700, 80, hero, 'x', to.x + side * 0.6, inCubic);
  const HIT = 780;
  st.noise(s, HIT, 'stamp', to.x);
  go(s, HIT - 5, 40, victim, 'rise', 0.72, outQuad);
  go(s, HIT, 40, victim, 'fade', 0.12, outQuad);
  s.call(HIT + 5, () => st.leave(beat));
  flinch(s, 330, HIT + 60, 1700, st, to, [hero, victim]);
  lampShakes(s, HIT + 20, st, 0.35);
  go(s, HIT + 140, 180, victim, 'rise', 1, outBack(3));
  bow(s, HIT + 150, 260, hero, 'arm', 0, outBack(2));
  // Down through the slot; the hand goes last.
  bow(s, HIT + 330, 120, victim, 'arm', 70, outQuad);
  sink(s, HIT + 420, 520, victim);
  for (let i = 0; i < 4; i++) bow(s, HIT + 460 + i * 100, 100, victim, 'arm', i % 2 ? 80 : 40);
  st.noise(s, HIT + 420, 'slot', to.x);
  st.noise(s, HIT + 940, 'tap', to.x, 0.5);
  const g = st.bed(beat);
  delivered(s, HIT + 1180, victim, g);
  st.noise(s, HIT + 1190, 'slot', g.x, 0.5);
  take(s, HIT + 900, st, hero, to, side);
};
/** Corrected: a printed slip is pasted over the mistake. */
const slip: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.84);
  go(s, 480, 130, hero, 'roll', side > 0 ? 10 : -10, outQuad);
  bow(s, 480, 130, hero, 'arm', 24, outQuad);
  bow(s, 620, 80, hero, 'arm', -40, inCubic);
  st.noise(s, 690, 'poke', to.x, 0.7);
  const flat = victim.type === 'r' ? 0 : bedLean(victim);
  if (victim.type === 'r') go(s, 740, 230, victim, 'rise', 0.02, inQuad);
  go(s, 740, 230, victim, 'lean', flat, inQuad);
  st.noise(s, 960, 'slap', to.x, 0.8);
  flinch(s, 330, 960, 2100, st, to, [hero, victim]);
  bow(s, 760, 260, hero, 'arm', 0, outBack(2));
  bow(s, 980, 140, victim, 'arm', 40);
  bow(s, 1120, 140, victim, 'arm', 0);
  // The slip comes down like a leaf, and covers a person.
  let paper: Thing;
  s.call(900, () => { paper = st.put('erratum', { x: to.x - side * 1.2, y: 3.4, z: to.z - 1.2, tilt: 70, roll: side * 30, size: 0.88 }); });
  s.tween(900, 520, (v, u) => {
    paper.x = mix(to.x - side * 1.2, to.x, v) + Math.sin(u * 9) * 0.3 * (1 - u);
    paper.y = mix(3.4, 0.075, v);
    paper.z = mix(to.z - 1.2, to.z - 0.02, v);
    paper.tilt = 90 + Math.sin(u * 10) * 26 * (1 - u);
    paper.roll = mix(side * 30, 3, v);
  }, inOut);
  st.noise(s, 1390, 'slap', to.x, 0.6);
  s.call(1425, () => { st.hide(victim); st.leave(beat); paper.on = false; });
  // Smoothed down with the staff, twice, because he is thorough.
  bow(s, 1440, 100, hero, 'arm', -46, outQuad);
  go(s, 1520, 150, hero, 'x', to.x + side * 0.5, inOut);
  go(s, 1670, 130, hero, 'x', to.x + side * 0.74, inOut);
  st.noise(s, 1530, 'slot', to.x, 0.5);
  st.noise(s, 1670, 'slot', to.x, 0.35);
  bow(s, 1800, 200, hero, 'arm', 0, outBack(2));
  take(s, 1840, st, hero, to, side);
};

// ------------------------------------------------------------------------------------------------- rooks
/** Pressed into a concertina; it does not stay pressed. */
const press: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 1.02, 0.2);
  const g = st.bed(beat);
  // Gathers itself, goes up, hangs.
  go(s, 440, 130, hero, 'rise', 0.8, outQuad);
  go(s, 570, 120, hero, 'rise', 1, outBack(3));
  let h: Spot | undefined;
  const high = victim.role.height * 0.8 + 0.5;
  s.tween(570, 250, (v) => {
    h ??= { x: hero.x, z: hero.z };
    hero.x = mix(h.x, to.x, v);
    hero.z = mix(h.z, to.z + 0.1, v);
    hero.lift = v * high;
  }, outCubic);
  st.noise(s, 570, 'whoosh', to.x);
  go(s, 700, 120, victim, 'lean', -6);
  const DOWN = 900;
  s.tween(DOWN, 150, (v) => { hero.lift = mix(high, 0.16, v); }, inCubic);
  go(s, DOWN + 55, 95, victim, 'pleat', 1, inQuad);
  const HIT = DOWN + 150;
  st.noise(s, HIT - 20, 'thud', to.x, 1.3);
  st.noise(s, HIT - 60, 'crumple', to.x, 0.6);
  flinch(s, 330, HIT, HIT + 1100, st, to, [hero, victim]);
  lampShakes(s, HIT, st, 0.6);
  s.tween(HIT, 90, (v) => { hero.rise = 1 - 0.16 * v; }, thereAndBack);
  // 200 ms of peace. Then a spring remembers that it is a spring.
  const BOING = HIT + 290;
  s.tween(HIT + 170, 110, (v, u) => { hero.roll = Math.sin(u * 20) * 3 * v; }, linear);
  st.noise(s, BOING, 'boing', to.x);
  s.tween(BOING, 330, (_, u) => { hero.lift = 0.16 * (1 - u) + 4 * u * (1 - u) * 0.8; hero.roll = side * 9 * Math.sin(Math.PI * u); }, linear);
  s.call(BOING, () => { victim.grounded = false; st.leave(beat); });
  s.tween(BOING, 1000, (_, u) => { victim.pleat = u >= 1 ? 0.8 : 0.8 - 0.5 * Math.cos(u * 26) * (1 - u); }, linear);
  toss(s, BOING, 1000, victim, g, 1.9, -side * 300);
  st.noise(s, BOING + 330, 'thud', to.x);
  s.tween(BOING + 330, 200, (v) => { hero.rise = 1 - 0.12 * v; }, thereAndBack);
  take(s, BOING + 560, st, hero, to, side);
};
/** Put away in a box. The box is asked to let him out; the box is not that kind of box. */
const box: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 1.02, 0.2);
  go(s, 440, 110, hero, 'rise', 0.84, outQuad);
  go(s, 550, 120, hero, 'rise', 1, outBack(3));
  let h: Spot | undefined;
  const high = victim.role.height * 0.8 + 0.4;
  s.tween(550, 260, (v) => {
    h ??= { x: hero.x, z: hero.z };
    hero.x = mix(h.x, to.x, v);
    hero.z = mix(h.z, to.z, v);
    hero.lift = v * high;
  }, outCubic);
  if (side > 0) go(s, 560, 200, hero, 'turn', 0);
  go(s, 660, 130, victim, 'rise', 0.55);
  s.tween(860, 190, (v) => { hero.lift = mix(high, 0, v); }, inQuad);
  const HIT = 1050;
  s.call(HIT - 60, () => { st.hide(victim); st.leave(beat); });
  st.noise(s, HIT - 10, 'thud', to.x);
  flinch(s, 330, HIT, HIT + 1300, st, to, [hero, victim]);
  lampShakes(s, HIT, st, 0.35);
  // Somebody knocks from inside.
  for (const [i, t] of [HIT + 260, HIT + 390, HIT + 640].entries()) {
    shake(s, t, 120, hero, 'roll', i % 2 ? -7 : 7, thereAndBack);
    shake(s, t, 120, hero, 'lift', 0.05, thereAndBack);
    st.noise(s, t, 'knock', to.x, 1 - i * 0.15);
  }
  let flag: Thing;
  s.call(HIT + 780, () => { flag = st.put(`${victim.color}Flag`, { x: to.x + 0.05, y: 0.3, z: to.z - 0.32, tilt: 16, size: 1.1 }); });
  s.tween(HIT + 780, 700, (_, u) => {
    const out = u < 0.25 ? outBack(2)(u * 4) : u < 0.78 ? 1 : 1 - inCubic((u - 0.78) / 0.22);
    flag.y = 0.3 + out * 0.55;
    flag.roll = Math.sin(u * 32) * 16 * out;
    if (u >= 1) flag.on = false;
  }, linear);
  // Swallowed.
  s.tween(HIT + 1490, 260, (v) => { hero.rise = 1 - 0.12 * v; }, thereAndBack);
  st.noise(s, HIT + 1500, 'boing', to.x, 0.4);
};

// ------------------------------------------------------------------------------------------------ queens
/** Folded, and folded, and folded again while turning in the air, until it is something else. */
function origami(s: Scene, st: Stage, hero: Figure, victim: Figure, to: Spot, side: number, card: string, size: number) {
  bow(s, 440, 170, hero, 'arm', 34, outQuad);
  bow(s, 610, 90, hero, 'arm', -36, inCubic);
  st.noise(s, 690, 'poke', to.x, 0.5);
  go(s, 700, 220, victim, 'lift', 0.62, outBack(1.4));
  go(s, 700, 220, victim, 'z', to.z - 0.1);
  s.call(700, () => { victim.grounded = false; });
  flinch(s, 330, 900, 1900, st, to, [hero, victim]);
  const folds: [number, 'foldB' | 'foldA'][] = [[930, 'foldB'], [1120, 'foldA']];
  for (const [t, k] of folds) {
    go(s, t, 130, victim, k, 178, inOut);
    st.noise(s, t + 60, 'fold', to.x);
    shake(s, t + 100, 120, victim, 'lift', 0.06, thereAndBack);
  }
  bow(s, 930, 120, hero, 'arm', 20);
  bow(s, 1110, 120, hero, 'arm', -24);
  const turn0 = side > 0 ? 180 : 0;
  go(s, 1290, 150, victim, 'turn', turn0 + 90, inQuad);
  const made: { it?: Thing } = {};
  const DONE = 1440;
  s.call(DONE, () => { st.hide(victim); made.it = st.put(card, { x: to.x, y: 0.72, z: to.z + 0.12, tilt: 16, turn: 90, size: size * 0.7 }); });
  st.noise(s, DONE, 'fold', to.x);
  s.tween(DONE, 240, (v) => { made.it!.turn = 90 * (1 - v); made.it!.size = mix(size * 0.7, size, v); }, outBack(2.2));
  return { made: made as { it: Thing }, DONE };
}
const dart: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.86);
  const { made, DONE } = origami(s, st, hero, victim, to, side, `${victim.color}Dart`, 0.86);
  const g = st.bed(beat);
  // Aimed. Everyone in the first row leans out of the way.
  const AIM = DONE + 300;
  move2(s, AIM, 170, made, { x: to.x + side * 0.5, z: to.z + 0.3, y: 0.95, tilt: 62 });
  bow(s, AIM, 170, hero, 'arm', 40, outQuad);
  go(s, AIM, 170, hero, 'roll', -6, outQuad);
  const GO = AIM + 330;
  bow(s, GO - 40, 90, hero, 'arm', -44, inCubic);
  go(s, GO - 40, 90, hero, 'roll', 9, inCubic);
  st.noise(s, GO, 'whoosh', to.x);
  s.call(GO, () => st.leave(beat));
  flight(s, GO, 1250, made, g);
  st.noise(s, GO + 1200, 'tap', g.x, 0.5);
  take(s, GO + 330, st, hero, to, side);
};
/** Once round the castle, and down. */
function flight(s: Scene, t: number, dur: number, made: { it: Thing }, g: Bed) {
  let a: [number, number, number] | undefined;
  const way = (u: number): [number, number, number] => {
    const [x, y, z] = a!;
    const v = 1 - u;
    const c1 = [x - g.side * 3.2, 3.4, -4.4];
    const c2 = [g.x + g.side * 1.8, 5.2, -7.2];
    const b = (i: 0 | 1 | 2, p: number, q: number) => v ** 3 * p + 3 * v * v * u * c1[i]! + 3 * v * u * u * c2[i]! + u ** 3 * q;
    return [b(0, x, g.x), b(1, y, g.lift + 0.05), b(2, z, g.z)];
  };
  s.tween(t, dur, (v, u) => {
    const { it } = made;
    a ??= [it.x, it.y, it.z];
    const [x, y, z] = way(v);
    const [x2, y2, z2] = way(Math.min(1, v + 0.02));
    Object.assign(it, { x, y, z });
    if (u < 0.97) {
      const flat = Math.hypot(x2 - x, z2 - z);
      it.turn = Math.atan2(-(x2 - x), -(z2 - z)) / RAD;
      it.tilt = 90 - Math.atan2(y2 - y, flat) / RAD;
      it.roll = Math.sin(u * 9) * 14;
    }
    if (u >= 1) Object.assign(it, { tilt: 90, turn: g.yaw + g.side * -40, roll: 0 });
  }, (u) => u * (0.72 + 0.28 * u));
}
const move2 = (s: Scene, t: number, dur: number, made: { it: Thing }, to: Partial<Record<'x' | 'y' | 'z' | 'tilt' | 'turn' | 'roll' | 'size', number>>, ease: Ease = inOut) => {
  let from: Record<string, number> | undefined;
  s.tween(t, dur, (v) => {
    from ??= Object.fromEntries(Object.keys(to).map((k) => [k, made.it[k as 'x']]));
    for (const [k, w] of Object.entries(to)) made.it[k as 'x'] = mix(from[k]!, w as number, v);
  }, ease);
};
/** Set afloat, with every courtesy. */
const boat: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.86);
  const { made, DONE } = origami(s, st, hero, victim, to, side, `${victim.color}Boat`, 0.95);
  const g = st.bed(beat);
  const t = DONE + 260;
  move2(s, t, 200, made, { y: 0.1, z: to.z + 0.2 }, inQuad);
  st.noise(s, t + 190, 'splash', to.x);
  s.tween(t + 200, 300, (v) => { made.it.y = 0.1 + v * 0.06; made.it.roll = v * 16; }, ring(1.5, 2));
  s.call(t + 200, () => st.leave(beat));
  const GO = t + 420;
  bow(s, GO - 60, 200, hero, 'arm', 34, outBack(2));
  // The tide comes in just for this. It sails over everybody's heads.
  let a: { x: number; z: number } | undefined;
  s.tween(GO, 1350, (v, u) => {
    const { it } = made;
    a ??= { x: it.x, z: it.z };
    it.x = mix(a.x, g.x, v);
    it.z = mix(a.z, g.z, v);
    const swell = Math.sin(Math.PI * Math.min(1, u * 1.1));
    it.y = mix(0.16, g.lift, u) + swell * 1.55 + Math.sin(u * 22) * 0.14 * swell;
    it.roll = Math.sin(u * 22 + 1) * 13 * swell;
    it.turn = g.yaw * v;
  }, inOut);
  st.noise(s, GO + 100, 'splash', to.x, 0.5);
  for (let i = 0; i < 3; i++) bow(s, GO + 200 + i * 130, 130, hero, 'arm', i % 2 ? 34 : 10);
  take(s, GO + 600, st, hero, to, side);
};

// ------------------------------------------------------------------------------------------------- kings
/** The king does not do this himself. He has it done, along the dotted line. */
const snip: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 1.0, 0.3, to.x < 0 ? 1 : -1);
  // The scissors come over the nearer edge of the page, so that the sleeve hides as little as it can.
  const from = -side;
  const g = st.bed(beat);
  bow(s, 440, 160, hero, 'arm', 36, outBack(2));
  s.call(500, () => st.leave(beat));
  const { hand } = st;
  let l: Thing;
  let r: Thing;
  const pose = { x: to.x + from * 4.6, open: 24 };
  const y = 0.2;
  const z = to.z + FOOT - 0.06;
  const place = () => {
    for (const [b, k] of [[l, 1], [r, -1]] as const) Object.assign(b, { x: pose.x, y, z, tilt: 74, turn: 0, roll: from * 90 + k * pose.open });
    Object.assign(hand, { x: pose.x + from * 0.62, y: y + 0.12, z: z + 0.02, lean: 40, roll: from * -28 });
  };
  s.call(520, () => {
    l = st.put('bladeL', { size: 0.62 });
    r = st.put('bladeR', { size: 0.62 });
    Object.assign(hand, { on: true, pinch: 1 });
    place();
  });
  s.tween(520, 380, (v) => { pose.x = mix(to.x + from * 4.6, to.x + from * 1.32, v); place(); }, outCubic);
  flinch(s, 330, 1160, 2300, st, to, [hero, victim]);
  // Snip. Snip. (The victim watches his own ankles.)
  let t = 980;
  for (let i = 0; i < 3; i++) {
    s.tween(t, 75, (v) => { pose.open = mix(24, 2, v); place(); }, inQuad);
    st.noise(s, t + 40, 'snip', to.x);
    s.tween(t + 95, 105, (v) => { pose.open = mix(2, 24, v); pose.x = mix(to.x + from * (1.32 - i * 0.2), to.x + from * (1.12 - i * 0.2), v); place(); }, inOut);
    shake(s, t + 40, 130, victim, 'roll', 4, ring(1.5, 2));
    t += 225;
  }
  const CUT = t + 60;
  s.call(CUT - 130, () => { for (const { slip: x } of victim.slips) Object.assign(x, { lo: ANKLE, seed: -1 }); });
  s.tween(CUT, 300, (v) => { pose.x = to.x + from * (0.72 + v * 5); place(); }, inQuad);
  s.call(CUT + 300, () => { hand.on = l.on = r.on = false; });
  // For a moment he believes that nothing has happened.
  go(s, CUT + 40, 170, victim, 'roll', from * -5, inOut);
  s.call(CUT + 200, () => victim.hold(0, ANKLE));
  go(s, CUT + 210, 200, victim, 'lean', bedLean(victim) * 0.8, inQuad);
  toss(s, CUT + 390, 900, victim, { ...g, z: g.z - ANKLE }, 1.5, from * 200);
  st.noise(s, CUT + 390, 'flutter', to.x);
  lampShakes(s, CUT, st, 0.25);
  bow(s, CUT + 100, 300, hero, 'arm', 0, outBack(2));
  take(s, CUT + 470, st, hero, to, side);
};
export const ANKLE = 0.13;
/** There is a tab marked with an arrow. Things with tabs have their pride. */
const tab: Capture = (s, st, hero, victim, to, beat) => {
  const { side } = approach(s, st, hero, victim, to, 0.98, 0.3);
  let it: Thing;
  s.call(1, () => { it = st.put('tab', { x: to.x, y: 0.05, z: to.z + 0.5, tilt: 90, turn: 180, size: 0.9 }); });
  const pull = (t: number, dur: number, by: number, ease: Ease) => {
    let z0: number | undefined;
    s.tween(t, dur, (v) => { z0 ??= it.z; it.z = mix(z0, to.z + 0.5 + by, v); }, ease);
  };
  bow(s, 440, 140, hero, 'arm', -44, outQuad);
  go(s, 440, 140, hero, 'roll', side > 0 ? 8 : 8, outQuad);
  // One pull: half way down, and up again.
  pull(620, 170, 0.24, outQuad);
  go(s, 620, 170, victim, 'rise', 0.42, outQuad);
  st.noise(s, 620, 'slot', to.x, 0.7);
  pull(840, 130, 0, inQuad);
  go(s, 840, 210, victim, 'rise', 1, outBack(3.2));
  st.noise(s, 850, 'boing', to.x, 0.6);
  // Again, with both hands, and the tab comes off.
  go(s, 1080, 120, hero, 'roll', -5, outQuad);
  pull(1200, 110, 0.2, outQuad);
  go(s, 1200, 110, victim, 'rise', 0.7, outQuad);
  const OFF = 1310;
  st.noise(s, OFF, 'tear', to.x, 0.6);
  s.tween(OFF, 420, (_, u) => { it.y = 0.05 + 4 * u * (1 - u) * 1.1; it.x = to.x + side * u * 0.75; it.z = to.z + 0.7 + u * 0.2; it.roll = u * 400; }, linear);
  go(s, OFF, 170, victim, 'rise', 1, outBack(3.4));
  go(s, OFF, 190, hero, 'roll', 17, outBack(2));
  flinch(s, 330, OFF, 2700, st, to, [hero, victim]);
  s.call(OFF + 200, () => st.leave(beat));
  // Both of them look at it. The victim is so relieved that he sits down.
  go(s, OFF + 300, 200, hero, 'roll', 0, outBack(2));
  bow(s, OFF + 280, 200, hero, 'arm', 0);
  go(s, OFF + 330, 140, victim, 'head', 0);
  nod(s, OFF + 470, 420, victim, 'head', 10, ring(3, 1.4));
  nod(s, OFF + 470, 420, victim, 'arm', 26, ring(3, 1.4));
  const DOWN = OFF + 930;
  go(s, DOWN, 90, victim, 'head', 180);
  go(s, DOWN + 60, 260, victim, 'rise', 0.02, inQuad);
  st.noise(s, DOWN + 310, 'slap', to.x);
  lampShakes(s, DOWN + 320, st, 0.4);
  const g = st.bed(beat);
  s.tween(DOWN + 440, 220, (v) => { victim.grounded = false; victim.shade = 1; victim.lift = -0.1 * v; victim.z = victim.homeZ + v * 0.2; }, inOut);
  delivered(s, DOWN + 660, victim, g);
  st.noise(s, DOWN + 660, 'slot', g.x, 0.5);
  take(s, DOWN + 420, st, hero, to, side);
};

// -------------------------------------------------------------------------------------------- en passant
/** The other pawn is already past when it happens: caught by the edge, it goes round like a door. */
const door: Capture = (s, st, hero, victim, to, beat) => {
  const [x0, z0] = [hero.x, hero.z];
  const past = Math.sign(to.x - x0) || 1;
  const side = victim.homeX - x0 > 0 ? 1 : -1;
  go(s, 0, 110, hero, 'lean', -9, outQuad);
  const hops = 330;
  st.noise(s, 110, 'whoosh', x0, 0.5);
  s.tween(110, hops, (u) => {
    hero.x = mix(x0, to.x, u);
    hero.z = mix(z0, to.z, u);
    hero.lift = 4 * u * (1 - u) * 0.6;
  }, linear);
  bow(s, 110, 200, hero, 'arm', past * -50, outQuad);
  go(s, 110, 200, hero, 'roll', past * -12, outQuad);
  const HIT = 300;
  st.noise(s, HIT, 'slap', victim.homeX, 0.8);
  // Round, and round, slower and slower, with a face on every side.
  s.tween(HIT, 1150, (v) => { victim.turn = side * 1080 * v; victim.lift = 0.05 * (1 - v); }, (u) => 1 - (1 - u) ** 2.6);
  for (const t of [HIT + 90, HIT + 220, HIT + 390, HIT + 640]) st.noise(s, t, 'flutter', victim.homeX, 0.35);
  flinch(s, HIT, HIT, 1700, st, { x: victim.homeX, z: victim.homeZ }, [hero, victim]);
  go(s, 440, 260, hero, 'roll', 0, outBack(2));
  bow(s, 440, 300, hero, 'arm', 0, outBack(2));
  shake(s, 440, 260, hero, 'bend', 0.12, ring(1.5, 3));
  st.noise(s, 430, 'tap', to.x);
  // The capturer turns to see what that noise was.
  go(s, 800, 180, hero, 'turn', 180);
  go(s, 1050, 200, victim, 'head', 180);
  s.tween(HIT + 1150, 420, (v, u) => { victim.roll = v * 13 * (1 - u * 0.3); nodTo(victim, v * 20); }, ring(2, 0.8));
  const DOWN = HIT + 1560;
  go(s, DOWN, 220, victim, 'rise', 0.02, inQuad);
  st.noise(s, DOWN + 210, 'slap', victim.homeX, 0.8);
  s.call(DOWN + 215, () => st.leave(beat));
  go(s, DOWN + 100, 200, hero, 'turn', 0);
  s.tween(DOWN + 340, 160, (v) => { victim.grounded = false; victim.lift = -0.1 * v; }, inOut);
  const g = st.bed(beat);
  delivered(s, DOWN + 500, victim, g);
  st.noise(s, DOWN + 500, 'slot', g.x, 0.5);
};
const nodTo = (f: Figure, v: number) => { f.joints.head = v; };

export const CAPTURES: Record<Manner, Capture> = { tear, kick, poke, ball, post, slip, press, box, dart, boat, snip, tab, door };

/** Calm: the fallen card is posted back through its slot, slowly, like a letter, and delivered to its bed. */
export const posted: Capture = (s, st, hero, victim, to, beat) => {
  st.noise(s, 0, 'slot', to.x, 0.5);
  go(s, 0, 160, victim, 'head', 180);
  sink(s, 60, 760, victim, 0);
  s.tween(0, 760, (u) => { victim.fade = u * 0.3; }, inOut);
  const g = st.bed(beat);
  s.call(830, () => { tuckIn(victim, g); victim.fade = 1; st.leave(beat); });
  s.tween(840, 420, (v) => { victim.fade = 1 - v; }, inOut);
  st.noise(s, 1100, 'tap', to.x, 0.5);
  glide(s, 560, hero, to, st);
};
