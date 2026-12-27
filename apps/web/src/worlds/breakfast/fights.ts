/**
 * How they take each other. Two ways each, used in turn; every one is an idea about the object, not about violence.
 * A fight flies things to the result that `traceOf` has already decided, and ends with the winner on its square.
 */
import { Color, Quaternion, Vector3, type Object3D } from 'three';
import type { Beat } from '@chess/core';
import { at } from '../kit/stage3d';
import { clamp, inBack, inCubic, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, rng, thereAndBack, type Scene } from '../kit/timeline';
import { TALL, squash, tip, type Actor } from './actors';
import { along, fling, heading, keys, turnTo, way, type Acts, type Way } from './acts';
import { PIVOT } from './measure';
import { MILK, PEPPER, TEA, settle, type Trace } from './traces';

export type Fight = { a: Acts; s: Scene; beat: Beat; hero: Actor; victim: Actor; trace: Trace; variant: 0 | 1 };
type Ring = Fight & { from: Vector3; to: Vector3; target: Vector3; w: Way };

/** Plays a capture and returns when it is over. */
export function capture(f: Fight): number {
  const r: Ring = { ...f, from: at(f.beat.from), to: at(f.beat.to), target: f.victim.root.position.clone().setY(0), w: way(at(f.beat.from), f.victim.root.position) };
  f.a.duel = { near: r.target.clone().addScaledVector(new Vector3(r.w.dx, 0, r.w.dz), -Math.min(1, r.w.dist)), target: r.target };
  if (f.a.t.calm()) return gentle(r);
  const pair = {
    p: f.victim.type === 'p' ? [tap, taps] : [headbutt, bowl], n: [stamp, flood], b: [sneeze, bury],
    r: [toast, bulldoze], q: [pour, boilOver], k: [grind, whack],
  }[f.hero.type];
  return pair[f.variant]!(r);
}

// Common words of the language ----------------------------------------------------------------------------

/** Goes up to the victim and stops `gap` before it. */
function approach(f: Ring, gap: number, t = 0): [number, Vector3] {
  const { a, s, hero, victim, from, target } = f;
  // Straight up or down the table one of the two would hide the other: then it comes round to the side.
  const free = (p: Vector3) => ![...a.t.actors.values()].some((o) => o !== hero && o !== victim && o.visible && Math.hypot(o.root.position.x - p.x, o.root.position.z - p.z) < 0.5);
  // It prefers the side with fewer bystanders, for its own comfort and for the camera's.
  const crowd = (side: number) => {
    let n = side === Math.sign(target.x) ? -0.1 : 0;
    for (const o of a.t.actors.values()) if (o !== hero && o !== victim && o.visible) n += Math.max(0, 1.7 - Math.hypot(o.root.position.x - target.x + side * 0.9, o.root.position.z - target.z));
    return n;
  };
  if (Math.abs(f.w.dz) > 0.72) for (const side of crowd(1) <= crowd(-1) ? [1, -1] : [-1, 1]) {
    const dx = side * 0.88, dz = Math.sign(f.w.dz) * 0.47, p = new Vector3(target.x - dx * gap, 0, target.z - dz * gap);
    if (Math.abs(p.x) > 4.2 || !free(p)) continue;
    f.w = { ...f.w, dx, dz };
    break;
  }
  const near = target.clone().addScaledVector(new Vector3(f.w.dx, 0, f.w.dz), -gap);
  a.duel = { near, target };
  const far = way(from, near).dist;
  if (far > 0.6) return [a.approach(s, t, hero, from, near) + 40, near];
  s.tween(t, 220, (v, u) => { hero.root.position.lerpVectors(from, near, v); hero.root.position.y = 0.06 * Math.sin(Math.PI * u); }, inOut);
  return [t + 230, near];
}
/** The last step onto the square, over whatever is lying there. */
function enter({ s, a, hero, to, w }: Ring, t: number, near: Vector3) {
  const w2 = way(near, to), high = hero.type === 'r' ? 0.03 : 0.2;
  s.tween(t, 330, (v, u) => {
    along(hero.root, w2, v * w2.dist);
    hero.root.position.y = high * Math.sin(Math.PI * u);
    tip(hero.body, w2.dist ? w2.dx : w.dx, w2.dist ? w2.dz : w.dz, 0.16 * Math.sin(Math.PI * u));
  }, inOut);
  a.step(s, t + 325, hero, 0.6);
  return t + 360;
}
/** The end of somebody: gone, and in pieces exactly where the trace says. */
function smash({ a, s, hero, victim, trace, target }: Ring, t: number, force = 1, height = 0.42, skip: Parameters<Acts['burst']>[5] = []) {
  s.call(t, () => { victim.visible = false; });
  a.burst(s, t, trace, target.clone().setY(height), force, skip);
  a.crash(s, t, victim);
  a.flinch(s, t, target, victim.side, [hero, victim], 480);
  a.kick(s, t, 0.04 * force);
  a.rattle(s, t, target, 0.7 * force, [hero, victim]);
}
/** Rocks away from the blow, comes back, thinks about it, and goes. Returns when it hits the cloth. */
function topple({ s, victim, w, a }: Ring, t: number, rock = true) {
  let k = t;
  if (rock) {
    k = keys(s, t, 0, [[170, 0.42, outQuad], [190, -0.2, inOut], [170, 0.5, inOut], [130, 0.56, linear]], (v) => tip(victim.body, w.dx, w.dz, v));
    a.cue(s, t + 330, victim.side === 'w' ? 'china' : 'iron', 0.4, victim.root.position.x);
  }
  s.tween(k, 170, (v) => { tip(victim.body, w.dx, w.dz, mix(rock ? 0.56 : 0, 1.45, v)); victim.root.position.x = w.b.x + w.dx * 0.12 * v; victim.root.position.z = w.b.z + w.dz * 0.12 * v; }, inQuad);
  return k + 165;
}
/** Turns to face something, or back. */
const face = (s: Scene, t: number, dur: number, o: Actor, to: number) => {
  let a: number | null = null, b = 0;
  s.tween(t, dur, (v) => { if (a === null) { a = o.spin.rotation.y; b = turnTo(a, to); } o.spin.rotation.y = mix(a, b, v); }, inOut);
};
const eyes = (o: Actor) => o.parts.egg ?? o.body;

/** Calm: nothing flies. One steps in, the other bows out and is gone; the cloth remembers. */
function gentle(f: Ring) {
  const { a, s, hero, victim, trace, from, to, w } = f;
  s.tween(0, 320, (v) => tip(victim.body, w.dx, w.dz, 0.3 * v), inOut);
  s.tween(320, 380, (v) => { victim.body.scale.setScalar(1 - 0.98 * v); victim.body.position.y = 0.02 * v; }, inQuad);
  s.call(700, () => { victim.visible = false; });
  a.burst(s, 560, trace, f.target);
  a.crash(s, 640, victim, 0.4);
  s.tween(420, 620, (v) => hero.root.position.lerpVectors(from, to, v), inOut);
  return 1100;
}

// Egg ----------------------------------------------------------------------------------------------------

/** Easter rules: both bow, one tap, and then everybody waits to find out who has won. */
function tap(f: Ring) { return duel(f, [0.3]); }
/** The same, between two who have waited for this all year. */
function taps(f: Ring) { return duel(f, f.beat.facts.includes('firstBlood') ? [0.3] : [0.12, 0.2, 0.42]); }
function duel(f: Ring, blows: number[]) {
  const { a, s, hero, victim, target } = f;
  const GAP = 0.8, [t0, near] = approach(f, GAP);
  const { w } = f;
  // The first time nobody has any manners yet, and it is over before it is understood.
  const first = f.beat.facts.includes('firstBlood');
  // A bow. Manners first.
  if (!first) s.tween(t0, 300, (_, u) => { const k = 0.2 * Math.sin(Math.PI * u); tip(hero.body, w.dx, w.dz, k); }, inOut);
  if (!first) s.tween(t0 + 130, 300, (_, u) => { const k = 0.2 * Math.sin(Math.PI * u); tip(victim.body, -w.dx, -w.dz, k); }, inOut);
  let t = t0 + (first ? 60 : 440);
  const lean = (v: number) => { tip(hero.body, w.dx, w.dz, v); tip(victim.body, -w.dx, -w.dz, v * 0.92); };
  // At this angle the shells touch.
  const MEET = 0.315;
  blows.forEach((force, i) => {
    const last = i === blows.length - 1;
    t = keys(s, t, i ? 0.05 : 0, [[last ? 230 : 120, -force, outQuad], [last ? 90 : 30, -force], [last ? 75 : 85, MEET, inCubic]], lean);
    a.cue(s, t, 'tok', 0.4 + force, target.x);
    if (!last) t = keys(s, t, MEET, [[130, 0.05, outQuad], [60, 0.05]], lean);
  });
  const hit = t;
  a.kick(s, hit, 0.02);
  s.call(hit, () => { if (victim.parts.egg) victim.parts.egg.key = `p${victim.side}:cracked`; });
  // Held. Neither moves; nobody at the table breathes. Then one of them leans back to check itself.
  const verdict = hit + (first ? 260 : 380);
  s.tween(verdict - 130, 200, (v) => tip(hero.body, w.dx, w.dz, mix(MEET, -0.12, v)), inOut);
  s.tween(verdict + 90, 260, (_, u) => tip(eyes(hero), Math.cos(u * 6), Math.sin(u * 6), 0.18 * Math.sin(Math.PI * u)), linear);
  s.tween(verdict - 60, 180, (v) => tip(victim.body, -w.dx, -w.dz, mix(MEET * 0.92, 0, v)), inOut);
  a.cue(s, verdict + 60, 'crack', 0.7, target.x);
  s.tween(verdict + 60, 150, (_, u) => tip(eyes(victim), w.dz, -w.dx, Math.sin(u * 30) * 0.05), linear);
  const go = verdict + (first ? 170 : 250);
  s.call(go, () => { if (victim.parts.egg) victim.parts.egg.visible = false; });
  const cup = f.trace.bits.filter((b) => b.key === 'shard').slice(4);
  a.burst(s, go, f.trace, target.clone().setY(0.4), 0.55, cup);
  a.cue(s, go, 'splat', 0.8, target.x);
  a.flinch(s, go, target, victim.side, [hero, victim], 420);
  s.tween(go, 260, (_, u) => tip(victim.body, w.dx, w.dz, ring(1.5, 1.2)(u) * 0.4), linear);
  s.tween(go + 260, 150, (v) => tip(victim.body, w.dx, w.dz, 1.5 * v), inQuad);
  s.call(go + 410, () => { victim.visible = false; });
  a.cue(s, go + 400, victim.side === 'w' ? 'smash' : 'clang', 0.4, target.x);
  for (const b of cup) fling(s, go + 400, 300, b, target.clone().add(new Vector3(w.dx * 0.25, 0.08, w.dz * 0.25)), 0.16, 0.6);
  s.tween(go, 200, (v) => tip(hero.body, w.dx, w.dz, mix(-0.12, 0, v)), inOut);
  return enter(f, go + 330, near) + 40;
}

/** An egg against a piece of cookware. It shuts whatever it has instead of eyes, and runs. */
function headbutt(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const reach = victim.type === 'r' ? 0.72 : 0.6, [t0, near] = approach(f, reach + 0.25);
  const { w } = f;
  let t = keys(s, t0, 0, [[230, -0.45, outQuad], [130, -0.5], [85, 0.62, inCubic]], (v) => tip(hero.body, w.dx, w.dz, v));
  const close = target.clone().addScaledVector(new Vector3(w.dx, 0, w.dz), -reach);
  s.tween(t - 85, 85, (v) => { hero.root.position.lerpVectors(near, close, v); hero.root.position.y = 0.12 * v; }, inCubic);
  a.cue(s, t, 'tok', 1, target.x);
  a.cue(s, t, victim.side === 'w' ? 'china' : 'iron', 0.7, target.x);
  a.kick(s, t, 0.03);
  // Held contact, then everything has to be paid for: the egg sees stars.
  t += 130;
  s.tween(t, 260, (v) => { hero.root.position.lerpVectors(close, near, v); hero.root.position.y = 0.12 * (1 - v); tip(hero.body, w.dx, w.dz, 0.62 * (1 - v)); }, outCubic);
  s.tween(t + 60, 900, (_, u) => tip(eyes(hero), Math.cos(u * 17), Math.sin(u * 17), 0.4 * (1 - u) ** 0.8 * Math.min(1, u * 8)), linear);
  const down = topple(f, t);
  smash(f, down, 0.8, 0.2);
  return enter(f, down + 420, near) + 40;
}

/** It gets out of its cup, takes a run-up, and goes for all ten. */
function bowl(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const gap = 1.02, [t0, near] = approach(f, gap);
  const { w } = f;
  const egg = hero.parts.egg!, p = new Vector3(), q = new Quaternion(), flat = new Quaternion(), roll = new Vector3(w.dz, 0, -w.dx);
  flat.setFromUnitVectors(new Vector3(0, 1, 0), roll);
  const size = 0.19 * 1.24;
  const place = (d: number, y: number, lie: number, turn: number) => {
    hero.root.updateMatrixWorld(true);
    p.set(near.x + w.dx * d, y, near.z + w.dz * d);
    egg.position.copy(hero.spin.worldToLocal(p));
    q.setFromAxisAngle(roll, turn);
    const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -hero.spin.rotation.y);
    egg.quaternion.copy(yaw).multiply(q).multiply(new Quaternion().slerpQuaternions(new Quaternion(), flat, lie)).multiply(yaw.invert());
  };
  const top = 0.25;
  s.tween(t0, 110, (v) => squash(hero.body, 1 - 0.3 * v), outQuad);
  s.tween(t0 + 110, 280, (_, u) => { squash(hero.body, 1); place(0.3 * u, mix(top, size, u) + 0.9 * u * (1 - u), outQuad(u), 0); }, linear);
  a.cue(s, t0 + 380, 'tok', 0.6, near.x);
  // Back a little for the run-up; that is where the character is.
  s.tween(t0 + 390, 240, (v) => place(mix(0.3, 0.16, v), size, 1, -(0.14 / size) * v), inOut);
  const run = t0 + 660, reach = gap - (victim.type === 'r' ? 0.62 : 0.46);
  s.tween(run, 210, (v) => place(mix(0.16, reach, v), size, 1, -0.7 + ((reach - 0.16) / size) * 1.4 * v), inQuad);
  a.cue(s, run, 'roll', 0.8, target.x);
  const hit = run + 210;
  a.cue(s, hit, victim.side === 'w' ? 'china' : 'iron', 0.9, target.x);
  // Its feet go one way and it goes the other: over the egg, towards us all.
  s.tween(hit, 260, (v, u) => { tip(victim.body, -w.dx, -w.dz, 1.35 * v); victim.root.position.x = target.x + w.dx * 0.26 * u; victim.root.position.z = target.z + w.dz * 0.26 * u; victim.root.position.y = 0.16 * Math.sin(Math.PI * u); }, inQuad);
  smash(f, hit + 260, 0.75, 0.2);
  // Home into the cup, backwards, as if it were nothing.
  s.tween(hit, 380, (v) => place(mix(reach, 0.3, v), size, 1, 3 - 3 * v), outQuad);
  s.tween(hit + 400, 300, (_, u) => place(0.3 * (1 - u), mix(size, top, u) + 1.1 * u * (1 - u), 1 - inQuad(u), 0), linear);
  s.call(hit + 701, () => { egg.position.set(0, PIVOT.egg, 0); egg.quaternion.identity(); });
  s.tween(hit + 702, 260, (_, u) => { squash(hero.body, 1 - 0.2 * Math.sin(Math.PI * Math.min(1, u * 2))); tip(egg, w.dx, w.dz, ring(2, 2)(u) * 0.4); }, linear);
  a.cue(s, hit + 700, 'tok', 0.7, near.x);
  return enter(f, hit + 800, near) + 40;
}

// Creamer ------------------------------------------------------------------------------------------------

/** Rears to its full height, waits until everybody has seen it, and puts its feet down. */
function stamp(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const [t0, near] = approach(f, 0.86);
  const { w } = f;
  const now = hero.facing, go = turnTo(now, heading(w));
  face(s, t0, 150, hero, go);
  s.tween(t0 + 60, 170, (v) => tip(eyes(victim), w.dx, w.dz, 0.24 * v), outCubic);
  const rise = (v: number) => { tip(hero.body, -w.dx, -w.dz, v); hero.body.position.set(w.dx * 0.32 * v, 0.24 * Math.max(0, v), w.dz * 0.32 * v); };
  let t = keys(s, t0 + 40, 0, [[300, 0.8, outBack(1.3)], [210, 0.86, linear], [90, -0.5, inCubic]], rise);
  a.cue(s, t0 + 60, 'neigh', 0.7, near.x);
  a.cue(s, t, victim.side === 'w' ? 'china' : 'iron', 1, target.x);
  // The first one only makes it shorter.
  s.tween(t, 70, (v) => { victim.body.scale.set(1 + 0.1 * v, 1 - 0.3 * v, 1 + 0.1 * v); }, outQuad);
  if (victim.type === 'p') s.call(t, () => { victim.parts.egg!.key = `p${victim.side}:cracked`; });
  a.kick(s, t, 0.03);
  a.rattle(s, t, target, 0.6, [hero, victim]);
  t = keys(s, t + 90, -0.5, [[190, 0.62, outQuad], [70, 0.66], [80, -0.62, inCubic]], rise);
  smash(f, t, 1.05, 0.25);
  t = keys(s, t + 120, -0.62, [[260, 0, inOut]], rise);
  face(s, t + 40, 300, hero, now);
  return enter(f, t + 40, near) + 60;
}

/** It empties itself. Nobody has ever been hurt by milk, but nobody has ever been able to stand in it either. */
function flood(f: Ring) {
  const { a, s, hero, victim, trace, target } = f;
  const [t0, near] = approach(f, 0.98);
  const { w } = f;
  const now = hero.facing, go = turnTo(now, heading(w));
  face(s, t0, 160, hero, go);
  s.tween(t0 + 110, 260, (v) => { tip(hero.body, w.dx, w.dz, 0.88 * v); hero.body.position.set(-w.dx * 0.16 * v, 0.3 * v, -w.dz * 0.16 * v); }, inOut);
  const start = t0 + 330, mouth = new Vector3(near.x + w.dx * 0.5, 0.62, near.z + w.dz * 0.5);
  a.stream(s, start, 620, () => mouth, new Vector3(mouth.x + w.dx * 0.12, 0.02, mouth.z + w.dz * 0.12), MILK, 0.085, 0.02);
  a.cue(s, start, 'pour', 1, target.x);
  // The wave: one flood that reaches the feet, passes under them and goes on.
  const wave = a.bit('wet', MILK), away = new Vector3(w.dx, 0, w.dz);
  s.tween(start + 90, 900, (v, u) => {
    wave.node.visible = u < 1;
    wave.node.position.copy(near).addScaledVector(away, mix(0.55, 1.05, v)).setY(0.012);
    wave.node.scale.set(mix(0.1, 0.92, v), 0.16 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.08)) + 0.012, mix(0.1, 0.8, v));
    wave.node.rotation.y = 0.5 + 0.12 * u;
  }, outQuad);
  const lift = start + 300;
  // Off its feet: it bobs, turns round once with some dignity, and is set down where there is no longer any milk.
  s.tween(lift, 760, (_, u) => {
    const k = Math.min(1, u * 3);
    victim.root.position.copy(target).addScaledVector(away, 0.36 * u).setY(0.13 * k + 0.035 * Math.sin(u * 15));
    victim.spin.rotation.y = victim.facing + u * 3.6;
    tip(victim.body, Math.cos(u * 8), Math.sin(u * 8), 0.24 * k);
  }, linear);
  const drop = lift + 760;
  s.tween(drop, 150, (v) => { tip(victim.body, w.dx, w.dz, 1.4 * v); victim.root.position.y = 0.13 * (1 - v); }, inQuad);
  const milk = trace.bits.filter((b) => b.wet && b.tint === MILK);
  for (const b of milk) { b.node.visible = false; s.tween(drop - 60, 260, (v) => { settle(b); b.node.scale.multiplyScalar(mix(0.8, 1, v)); }, outQuad); }
  smash(f, drop + 145, 0.7, 0.16, milk);
  s.tween(start + 640, 300, (v) => { tip(hero.body, w.dx, w.dz, 0.88 * (1 - v)); hero.body.position.set(-w.dx * 0.16 * (1 - v), 0.3 * (1 - v), -w.dz * 0.16 * (1 - v)); }, inOut);
  face(s, drop + 420, 300, hero, now);
  return enter(f, drop + 420, near) + 60;
}

// Shaker -------------------------------------------------------------------------------------------------

/** The shaker never touches anybody. It leans over, once, twice, and waits. */
function sneeze(f: Ring) {
  const { s, beat, hero, victim, trace, to, target, a: act } = f;
  const [come, near] = approach(f, 0.86), { w } = f;
  const egg = victim.type === 'p';
  const lift = Math.max(0.34, { p: 0.5, n: 0.72, b: 0.9, r: 0.6, q: 0.85, k: 1 }[victim.type]);

  // Over the victim's head, upside down, two shakes of pepper.
  const tilt = 2.05;
  s.tween(come, 210, (v) => {
    tip(hero.body, w.dx, w.dz, tilt * v);
    hero.body.position.set(-w.dx * 0.1 * v, lift * v, -w.dz * 0.1 * v);
  }, outBack(1.1));
  const shake = come + 215;
  s.tween(shake, 280, (_, u) => {
    const k = Math.sin(u * Math.PI * 6);
    hero.body.position.y = lift + 0.09 * k;
    tip(hero.body, w.dx, w.dz, tilt + 0.16 * k);
  }, linear);
  act.cue(s, shake, 'shake', 0.8, target.x);
  const r = rng(beat.ply + 'pepper');
  for (let i = 0; i < 36; i++) {
    const b = act.bit('crumb', PEPPER);
    const x = target.x + (r() - 0.5) * 0.85, z = target.z + (r() - 0.5) * 0.85, size = 0.03 + r() * 0.03, top = lift + 0.32;
    const spin = r() * 9;
    s.tween(shake + 20 + Math.floor(r() * 3) * 88 + r() * 40, 260, (_, u) => {
      b.node.visible = u > 0 && u < 1;
      b.node.position.set(mix(target.x + w.dx * 0.1, x, u), mix(top, 0.02, u * u), mix(target.z + w.dz * 0.1, z, u));
      b.node.rotation.set(spin * u, spin, 0);
      b.node.scale.setScalar(size);
    }, linear);
  }
  const back = shake + 285;
  s.tween(back, 230, (v) => {
    tip(hero.body, w.dx, w.dz, tilt * (1 - v));
    hero.body.position.set(-w.dx * 0.1 * (1 - v), lift * (1 - v), -w.dz * 0.1 * (1 - v));
  }, inOut);
  s.tween(back + 230, 300, (_, u) => tip(hero.body, w.dx, w.dz, ring(2, 3)(u) * -0.14), linear);

  // Ah. Ahh. AHH.
  const vb = victim.body;
  s.tween(shake + 60, 280, (_, u) => tip(vb, w.dz, -w.dx, Math.sin(u * 34) * 0.05), linear);
  const breaths: [number, number, number, number][] = [[shake + 210, 130, 1.08, 0.14], [shake + 370, 130, 1.15, 0.26], [shake + 530, 150, 1.24, 0.42]];
  let prev = [1, 0];
  for (const [t0, d, size, lean] of breaths) {
    const [p, l] = prev as [number, number];
    s.tween(t0, d, (v) => { vb.scale.set(mix(p, size, v) * 0.98, mix(p, size, v), mix(p, size, v) * 0.98); tip(vb, w.dx, w.dz, mix(l, lean, v)); }, outBack(1.6));
    prev = [size, lean];
  }
  // The pause in which everybody nearby already knows.
  const sneeze = shake + 530 + 150 + 150;
  const heart = target.clone().setY(egg ? 0.5 : 0.45);
  s.tween(sneeze, 75, (v) => { squash(vb, mix(1.24, 0.74, v)); tip(vb, -w.dx, -w.dz, mix(-0.42, 0.75, v)); }, inQuad);
  const boom = sneeze + 75;
  act.cue(s, shake + 210, 'ah', 0.4, target.x);
  act.cue(s, shake + 370, 'ah', 0.6, target.x);
  act.cue(s, shake + 530, 'ah', 0.9, target.x);
  act.cue(s, boom - 30, 'sneeze', 1, target.x);
  act.puff(s, boom, heart, 0.7, 0.35, 0.4, 0.55, 560);
  if (egg) {
    // The egg leaves the cup, reaches the top, has time to look around, and comes down.
    const e = victim.parts.egg!;
    const up = 470;
    s.tween(boom, 200, (_, u) => { squash(vb, 0.74 + 0.26 * outBack(2)(u)); tip(vb, -w.dx, -w.dz, 0.75 * (1 - u) ** 2); }, linear);
    s.tween(boom, up, (_, u) => {
      const h = u < 0.45 ? outCubic(u / 0.45) : u < 0.6 ? 1 : 1 - inQuad((u - 0.6) / 0.4);
      e.position.y = PIVOT.egg + 1.25 * h - 0.2 * inQuad(u);
      e.position.x = 0; e.position.z = 0;
      tip(e, w.dz, -w.dx, u * Math.PI * 2.5);
      const side = (trace.bits[1]!.pos);
      const f = inQuad(u);
      e.position.x += (side.x - target.x) * f;
      e.position.z += (side.z - target.z) * f;
    }, linear);
    const splat = boom + up;
    s.call(splat, () => { e.visible = false; });
    act.cue(s, splat, 'splat', 1, target.x);
    act.cue(s, splat + 260, 'china', 0.6, target.x);
    act.burst(s, splat, trace, trace.bits[1]!.pos.clone().setY(0.08), 0.42);
    s.tween(splat, 260, (_, u) => tip(vb, w.dx, w.dz, ring(1.5, 1)(u) * 0.3), linear);
    act.flinch(s, boom, target, victim.side, [hero, victim], 760);
    s.tween(splat + 130, 140, (v) => tip(vb, w.dx, w.dz, 1.5 * v), inQuad);
    s.call(splat + 270, () => { victim.visible = false; });
    const land = splat + 200;
    s.tween(land, 330, (v) => hero.root.position.lerpVectors(near, to, v), inOut);
    s.tween(land, 330, (_, u) => tip(hero.body, w.dx, w.dz, Math.sin(Math.PI * u) * 0.14), linear);
    s.tween(boom, 260, (_, u) => tip(hero.body, -w.dx, -w.dz, thereAndBack(u) * 0.22), linear);
    return land + 360;
  }
  s.call(boom, () => { victim.visible = false; });
  act.burst(s, boom, trace, heart, 1.15);
  act.crash(s, boom, victim);
  act.kick(s, boom, 0.05);
  act.rattle(s, boom, target, 0.8, [hero, victim]);
  act.flinch(s, boom, target, victim.side, [hero, victim], 520);
  s.tween(boom, 320, (_, u) => tip(hero.body, -w.dx, -w.dz, thereAndBack(Math.sqrt(u)) * 0.34), linear);
  s.tween(boom + 420, 340, (v, u) => { hero.root.position.lerpVectors(near, to, v); tip(hero.body, w.dx, w.dz, Math.sin(Math.PI * u) * 0.14); }, inOut);
  return boom + 820;
}

/** Off with the hat. When a shaker takes its cap off, all of it comes out. */
function bury(f: Ring) {
  const { a, s, beat, hero, victim, target } = f;
  const [t0, near] = approach(f, 0.86), cap = hero.parts.cap!, tall = TALL[victim.type];
  const { w } = f;
  // Two turns, and it is off; held to the chest, as one does.
  s.tween(t0, 260, (v) => { cap.rotation.y = v * Math.PI * 4; cap.position.y = 0.16 * v; }, inOut);
  a.cue(s, t0, 'crank', 0.5, near.x);
  s.tween(t0 + 260, 170, (v) => { cap.position.set(-0.36 * v, mix(0.16, 0.02, v), 0); }, inOut);
  const lift = tall * 0.8 + 0.2, tilt = 2.2, over = t0 + 380;
  const bend = (v: number) => { tip(hero.body, w.dx, w.dz, tilt * v); hero.body.position.set(-w.dx * 0.1 * v, lift * v, -w.dz * 0.1 * v); };
  s.tween(over, 230, bend, outBack(1.1));
  s.call(over, () => { cap.visible = false; });
  const start = over + 190, pour = 520, heap = a.bit('heap', PEPPER), r = rng(beat.ply + 'heap');
  a.cue(s, start, 'sand', 1, target.x);
  for (let i = 0; i < 46; i++) {
    const b = a.bit('crumb', PEPPER), x = (r() - 0.5) * 0.24, z = (r() - 0.5) * 0.24, size = 0.035 + r() * 0.045;
    s.tween(start + r() * pour, 190, (_, u) => {
      b.node.visible = u < 1;
      b.node.position.set(target.x + x * (0.4 + u), mix(lift + 0.45, tall * 0.5 * (1 - u), u * u), target.z + z * (0.4 + u));
      b.node.scale.setScalar(size);
      b.node.rotation.set(u * 9, x * 20, 0);
    }, linear);
  }
  s.tween(start + 90, pour, (v) => { heap.node.visible = true; heap.node.position.copy(target).setY(0); heap.node.scale.set(0.25 + 0.27 * v, tall * 1.02 * v + 0.01, 0.25 + 0.27 * v); }, linear);
  s.tween(start + pour + 60, 240, (v) => bend(1 - v), inOut);
  // A neat hill. One might think it had always been there.
  const quiet = start + pour + 330;
  const shake = (t: number, dur: number, k: number) => s.tween(t, dur, (_, u) => { heap.node.position.set(target.x + Math.sin(u * 60) * 0.012 * k, 0, target.z); heap.node.scale.y = tall * 1.02 * (1 + 0.05 * k * Math.sin(Math.PI * u)); }, linear);
  shake(quiet, 130, 1);
  a.cue(s, quiet, 'ah', 0.3, target.x);
  shake(quiet + 210, 170, 2.2);
  a.cue(s, quiet + 210, 'ah', 0.7, target.x);
  const boom = quiet + 540;
  s.tween(boom, 60, (v) => { heap.node.scale.set(0.52 + 0.9 * v, tall * (1 - 0.95 * v), 0.52 + 0.9 * v); }, linear);
  s.call(boom + 61, () => { heap.node.visible = false; });
  a.cue(s, boom, 'sneeze', 1, target.x);
  for (let i = 0; i < 4; i++) a.puff(s, boom + i * 24, target.clone().add(new Vector3((r() - 0.5) * 0.7, 0.3 + r() * 0.3, (r() - 0.5) * 0.5)), 0.75, 0.4, 0.42, 0.12, 620);
  smash(f, boom, 1.2, 0.4);
  s.tween(boom, 320, (_, u) => tip(hero.body, -w.dx, -w.dz, thereAndBack(Math.sqrt(u)) * 0.36), linear);
  // Hat on. Nothing has happened.
  s.call(boom + 300, () => { cap.visible = true; });
  s.tween(boom + 300, 260, (v, u) => { cap.position.set(-0.36 * (1 - v), 0.2 * Math.sin(Math.PI * u), 0); cap.rotation.y = v * Math.PI * 2; }, inOut);
  a.cue(s, boom + 540, 'click', 0.4, near.x);
  return enter(f, boom + 480, near) + 40;
}

// Toaster ------------------------------------------------------------------------------------------------

/** The toaster does not go to the egg. It aims, and sends breakfast. */
function toast({ s, beat, hero, victim, trace, a: act }: Ring) {
  const from = at(beat.from), to = at(beat.to), target = victim.root.position.clone();
  const w = way(from, target);
  act.duel = { near: from, target };
  const { s1, s2, knob } = hero.parts as Record<string, Object3D>;
  const egg = victim.type === 'p';
  const face = hero.facing;
  // The long side turns to the target, so that everybody sees both barrels.
  const aim = turnTo(face, Math.abs(w.dx) > Math.abs(w.dz) ? face + (w.dx * w.dz >= 0 ? 0.5 : -0.5) : face);

  // Lever down: the slices go in, the wires begin to glow.
  s.tween(0, 190, (v) => {
    knob!.position.y = mix(0.46, 0.25, v);
    s1!.position.y = mix(PIVOT.slice, 0.27, v);
    s2!.position.y = mix(PIVOT.slice - 0.02, 0.27, v);
    squash(hero.body, 1 - 0.05 * v);
    hero.spin.rotation.y = mix(face, aim, v);
  }, inBack(1.2));
  s.tween(190, 130, (_, u) => squash(hero.body, 0.95 + 0.05 * outBack(3)(u)), linear);
  act.rattle(s, 190, from, 0.3, [hero, victim]);
  s.tween(190, 560, (v) => { hero.heat = v; }, inQuad);
  act.cue(s, 150, 'click', 0.8, from.x);
  act.cue(s, 200, 'hum', 0.5, from.x);
  // It hums, and leans back to aim.
  s.tween(320, 430, (v, u) => {
    tip(hero.body, -w.dx, -w.dz, 0.2 * v);
    hero.lean.position.set(Math.sin(u * 95) * 0.006 * u, 0, Math.cos(u * 83) * 0.004 * u);
  }, inOut);
  // The victim has noticed. It leans to look, and then rather wishes it had not.
  const eye = victim.parts.egg ?? victim.body;
  s.tween(230, 170, (v) => tip(eye, -w.dx, -w.dz, 0.3 * v), outBack(1.5));
  s.tween(520, 110, (v) => tip(eye, -w.dx, -w.dz, mix(0.3, -0.22, v)), outCubic);
  s.tween(630, 130, (_, u) => tip(eye, w.dx + Math.sin(u * 40) * 0.3, w.dz + Math.cos(u * 40) * 0.3, 0.22), linear);

  // Fire.
  const pop = 780;
  s.tween(pop, 60, (v) => {
    knob!.position.y = mix(0.25, 0.46, v);
    s1!.position.y = mix(0.27, PIVOT.slice + 0.16, v);
    hero.lean.position.set(0, 0, 0);
  }, outCubic);
  s.tween(pop + 60, 260, (v) => { s1!.position.y = mix(PIVOT.slice + 0.16, PIVOT.slice, v); }, outBack(2));
  s.tween(pop, 420, (_, u) => {
    tip(hero.body, -w.dx, -w.dz, 0.2 * (1 - u) + ring(1.6, 3)(u) * 0.42);
    hero.body.position.set(-w.dx * 0.16 * thereAndBack(Math.sqrt(u)), 0.07 * Math.max(0, Math.sin(u * Math.PI * 1.5)) * (1 - u), -w.dz * 0.16 * thereAndBack(Math.sqrt(u)));
    hero.heat = (1 - u) ** 2;
  }, linear);
  act.kick(s, pop, 0.035);
  act.cue(s, pop, 'pop', 1, from.x);

  const slice = [...trace.bits].reverse().find((b) => b.key === `r${hero.side}:slice`)!;
  const mouth = new Vector3(from.x + w.dx * 0.1, 0.75, from.z + w.dz * 0.1);
  const hit = new Vector3(target.x - w.dx * 0.17, 0.5, target.z - w.dz * 0.17);
  const flight = 150 + w.dist * 42, contact = pop + 30 + flight, hold = 130, go = contact + hold;
  const roll = (w.dx * Math.cos(aim) - w.dz * Math.sin(aim)) >= 0 ? -1 : 1;
  s.call(pop, () => { s2!.visible = false; });
  slice.node.visible = false;
  s.tween(pop + 20, flight + 10, (_, u) => {
    slice.node.visible = true;
    slice.node.position.lerpVectors(mouth, hit, u);
    slice.node.position.y += Math.sin(Math.PI * u) * (0.32 + w.dist * 0.07) - 0.18 * u;
    slice.node.rotation.set(0.25, aim, roll * (0.35 + Math.PI * 2 * u), 'YXZ');
    slice.node.scale.setScalar(1);
  }, linear);
  // Contact, held: nobody on the table moves.
  s.tween(contact, 45, (v) => {
    squash(victim.body, 1 - 0.16 * v);
    tip(victim.body, w.dx, w.dz, 0.2 * v);
    if (egg) { victim.parts.egg!.key = `p${victim.side}:cracked`; tip(eye, w.dx, w.dz, 0.12); }
  }, outQuad);
  act.cue(s, contact, egg ? 'crack' : 'clink', 0.8, target.x);
  // Consequence.
  const heart = target.clone().setY(0.42);
  s.call(go, () => { if (egg) victim.parts.egg!.visible = false; else victim.visible = false; });
  const cup = egg ? trace.bits.filter((b) => b.key === 'shard').slice(4) : [];
  act.burst(s, go, trace, heart, 1, [slice, ...cup]);
  fling(s, go, 640, slice, new Vector3(hit.x, 0.42, hit.z), 0.75, 1);
  slice.node.visible = false;
  if (egg) {
    // The cup is left with nothing to do. It rocks, considers, and falls over.
    s.tween(go, 420, (_, u) => { squash(victim.body, 1); tip(victim.body, w.dx, w.dz, 0.2 * (1 - u) + ring(1.5, 1.2)(u) * 0.55); }, linear);
    s.tween(go + 420, 170, (v) => tip(victim.body, w.dx, w.dz, 1.5 * v), inQuad);
    s.call(go + 590, () => { victim.visible = false; });
    for (const b of cup) fling(s, go + 580, 300, b, target.clone().add(new Vector3(w.dx * 0.25, 0.08, w.dz * 0.25)), 0.16, 0.6);
  }
  act.crash(s, go, victim);
  act.flinch(s, go, target, victim.side, [hero, victim], 480);
  act.kick(s, go, 0.04);

  // Then it comes to collect, in no hurry.
  const start = go + 640;
  s.tween(start - 200, 200, (v) => { hero.spin.rotation.y = mix(aim, face, v); }, inOut);
  const land = act.travel(s, start, hero, from, to);
  act.cue(s, land + 130, 'click', 0.4, to.x);
  s.call(land + 120, () => { s2!.visible = true; s2!.position.y = 0.2; });
  s.tween(land + 130, 230, (v) => { s2!.position.y = mix(0.2, PIVOT.slice - 0.02, v); }, outBack(2.4));
  return land + 420;
}

/** No toast. It simply comes, and the cloth comes with it. */
function bulldoze(f: Ring) {
  const { a, s, hero, victim, from, to, target, w } = f;
  const { ruck, ruckHeight } = a.t.cloth;
  // It leans back a long way. The others have seen this before.
  let t = keys(s, 0, 0, [[330, -0.24, outQuad], [150, -0.26, linear]], (v) => { tip(hero.body, w.dx, w.dz, v); hero.body.position.set(w.dx * 0.6 * v, 0, w.dz * 0.6 * v); });
  s.tween(120, 180, (v) => tip(eyes(victim), -w.dx, -w.dz, 0.28 * v), outBack(1.5));
  a.cue(s, t, 'shove', 1, from.x);
  const room = way(target, to).dist < 0.1 ? 0.42 : 0.1;
  const run = 330 + w.dist * 60, reach = w.dist - 1.0;
  s.tween(t, run, (v, u) => {
    const d = v * (w.dist);
    along(hero.root, w, d);
    hero.body.position.set(0, 0, 0);
    tip(hero.body, w.dx, w.dz, mix(-0.26, 0.17, Math.min(1, u * 4)));
    hero.lean.position.y = Math.abs(Math.sin(u * 40)) * 0.012;
    ruck.value.set(hero.root.position.x + w.dx * 0.52, hero.root.position.z + w.dz * 0.52, w.dx, w.dz);
    ruckHeight.value = 0.3 * Math.min(1, u * 5);
    // The fold reaches it first: it backs away on tiptoe, faster and faster, and it is not enough.
    const push = Math.max(0, d - Math.max(0, reach));
    const k = Math.min(1, push / 0.9);
    victim.root.position.copy(target).addScaledVector(new Vector3(w.dx, 0, w.dz), k * room);
    victim.root.position.y = Math.abs(Math.sin(d * 14)) * 0.07 * Math.min(1, k * 6) * (1 - k);
    tip(victim.body, -w.dx, -w.dz, k < 0.05 ? 0 : 1.42 * inQuad(k));
    if (k > 0.04) tip(eyes(victim) === victim.body ? victim.lean : eyes(victim), 1, 0, 0);
  }, (u) => u * u * (1.7 - 0.7 * u));
  t += run;
  smash(f, t - 30, 0.9, 0.2);
  a.kick(s, t, 0.06);
  a.rattle(s, t, to, 1.6, [hero, victim]);
  a.step(s, t, hero, 1);
  s.tween(t, 420, (_, u) => { hero.lean.position.y = 0; tip(hero.body, w.dx, w.dz, 0.17 * (1 - u) ** 2 + ring(2, 3)(u) * 0.2); ruckHeight.value = 0.3 * (1 - u) ** 3; }, linear);
  // It rocks back over what it has done. Crunch.
  a.cue(s, t + 480, 'crunch', 0.7, to.x);
  s.tween(t + 460, 300, (_, u) => tip(hero.body, w.dz, -w.dx, 0.08 * Math.sin(u * Math.PI * 2)), linear);
  if (way(target, to).dist > 0.1) return a.travel(s, t + 520, hero, target.clone(), to) + 60;
  return t + 780;
}

// Teapot -------------------------------------------------------------------------------------------------

/** She serves tea. It is a little hot. */
function pour(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const [t0, near] = approach(f, 1.0), lid = hero.parts.lid!;
  const { w } = f;
  const now = hero.facing, go = turnTo(now, heading(w));
  face(s, Math.max(0, t0 - 260), 300, hero, go);
  const tall = TALL[victim.type], lift = tall * 0.62 + 0.1;
  const lean = (v: number) => { tip(hero.body, w.dx, w.dz, 0.8 * v); hero.body.position.set(-w.dx * 0.24 * v, lift * v, -w.dz * 0.24 * v); tip(lid, -1, 0, 0.35 * v); };
  s.tween(t0 + 40, 330, lean, inOut);
  const start = t0 + 330, dur = 640, spout = new Vector3();
  a.stream(s, start, dur, () => { hero.root.updateMatrixWorld(true); return hero.spin.localToWorld(spout.set(0.44, 0.58, 0)); }, target.clone().setY(tall * 0.8), TEA, 0.04, 0.1);
  a.cue(s, start, 'pour', 1, target.x);
  for (let i = 0; i < 7; i++) a.puff(s, start + 150 + i * 105, target.clone().setY(tall * 0.75), 0.42, 0.75, 0.32, 1, 800);
  // It stands quite still and tries to like it. Then the glaze begins to tick.
  s.tween(start + 120, dur, (_, u) => { tip(victim.body, w.dz, -w.dx, Math.sin(u * 95) * 0.035 * u); victim.body.position.x = Math.sin(u * 120) * 0.012 * u; }, linear);
  for (let i = 0; i < 4; i++) a.cue(s, start + 330 + i * i * 45, 'tick', 0.5 + i * 0.12, target.x);
  if (victim.type === 'p') s.call(start + 400, () => { victim.parts.egg!.key = `p${victim.side}:cracked`; });
  s.tween(start + dur, 260, (v) => lean(1 - v), inOut);
  const boom = start + dur + 380;
  smash(f, boom, 0.95);
  a.puff(s, boom, target.clone().setY(0.3), 0.9, 0.8, 0.36, 1, 900);
  // The last drop is for the cloth; the lid closes by itself.
  s.tween(boom - 100, 360, (_, u) => { lid.position.y = PIVOT.lid + Math.abs(Math.sin(u * 11)) * 0.05 * (1 - u); }, linear);
  a.cue(s, boom - 80, 'lid', 0.5, near.x);
  face(s, boom + 280, 300, hero, now);
  return enter(f, boom + 280, near) + 60;
}

/** She has asked twice. The lid goes up, and what goes up is made of iron, or of very good china. */
function boilOver(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const [t0, near] = approach(f, 1.02), lid = hero.parts.lid!, p = new Vector3();
  const { w } = f;
  a.cue(s, t0, 'boil', 1, near.x);
  s.tween(t0, 560, (_, u) => {
    lid.position.y = PIVOT.lid + Math.abs(Math.sin(u * 40)) * 0.07 * u;
    tip(lid, Math.cos(u * 30), Math.sin(u * 30), 0.2 * u);
    hero.body.position.set(Math.sin(u * 90) * 0.012 * u, 0, 0);
    squash(hero.body, 1 + 0.12 * u);
  }, linear);
  for (let i = 0; i < 6; i++) a.puff(s, t0 + 60 + i * 85, () => near.clone().setY(1.0), 0.3 + i * 0.06, 0.7, 0.2 + i * 0.04, 1, 650);
  a.cue(s, t0 + 250, 'whistle', 0.8, near.x);
  const pop = t0 + 570, up = 760, tall = TALL[victim.type];
  a.cue(s, pop, 'pop', 1, near.x);
  for (let i = 0; i < 3; i++) a.puff(s, pop + i * 30, near.clone().setY(0.9), 0.8, 1.3, 0.45, 1, 800);
  s.tween(pop, 260, (_, u) => { hero.body.position.set(0, 0, 0); squash(hero.body, 1 - ring(1.5, 3)(u) * 0.2); }, linear);
  const fly = (x: number, y: number, z: number) => { hero.root.updateMatrixWorld(true); lid.position.copy(hero.spin.worldToLocal(p.set(x, y, z))); };
  // Everybody follows it up. Everybody works out where it is going, one of them a little late.
  s.tween(pop, up, (_, u) => { const h = 4 * 1.9 * u * (1 - u); fly(mix(near.x, target.x, u), mix(0.75, tall * 0.92, u) + h, mix(near.z, target.z, u)); lid.rotation.set(u * 12.6, 0, 0); }, linear);
  s.tween(pop + 120, 240, (v) => tip(eyes(victim), -w.dx, -w.dz, 0.2 * v), outCubic);
  s.tween(pop + 380, 200, (v) => tip(eyes(victim), -w.dx, -w.dz, 0.2 - 0.2 * v), inOut);
  const hit = pop + up;
  a.cue(s, hit, 'gong', 1, target.x);
  a.kick(s, hit, 0.03);
  s.tween(hit, 120, (v) => { victim.body.scale.set(1 + 0.06 * v, 1 - 0.2 * v, 1 + 0.06 * v); fly(target.x, tall * (0.92 - 0.2 * v), target.z); lid.rotation.set(0, 0, 0); }, outCubic);
  const boom = hit + 330;
  smash(f, boom, 0.9);
  // The lid spins on the cloth like a dropped coin, stops, and is fetched.
  const out = target.clone().add(new Vector3(w.dz * 0.1, 0, -w.dx * 0.1));
  s.tween(boom, 140, (v) => fly(mix(target.x, out.x, v), mix(tall * 0.72, 0.1, v), mix(target.z, out.z, v)), inQuad);
  s.tween(boom + 140, 330, (_, u) => { fly(out.x, 0.1 - 0.05 * u, out.z); tip(lid, Math.cos(u * 26), Math.sin(u * 26), 0.4 * (1 - u)); }, linear);
  a.cue(s, boom + 130, 'spin', 0.7, target.x);
  const back = boom + 480;
  s.tween(back, 260, (v, u) => { fly(mix(out.x, near.x, v), mix(0.06, 0.75, v) + 0.35 * Math.sin(Math.PI * u), mix(out.z, near.z, v)); }, inOut);
  s.call(back + 261, () => { lid.position.set(0, PIVOT.lid, 0); lid.rotation.set(0, 0, 0); });
  a.cue(s, back + 255, 'lid', 0.7, near.x);
  return enter(f, back + 290, near) + 60;
}

// Pepper mill --------------------------------------------------------------------------------------------

/** He sits down on the problem and turns the handle. */
function grind(f: Ring) {
  const { a, s, hero, victim, trace, from, to, target, w } = f;
  const crank = hero.parts.crank!, c0 = crank.rotation.y, tall = TALL[victim.type] * (victim.type === 'p' ? 1 : 0.92);
  s.tween(0, 220, (v) => { squash(hero.body, 1 - 0.2 * v); tip(hero.body, -w.dx, -w.dz, 0.1 * v); }, outQuad);
  s.tween(220, 330, (_, u) => {
    along(hero.root, w, u * w.dist);
    hero.root.position.y = mix(0, tall, u) + 4 * 0.55 * u * (1 - u);
    squash(hero.body, 1 + 0.12 * Math.sin(Math.PI * u));
    tip(hero.body, w.dx, w.dz, 0.24 * Math.sin(Math.PI * 2 * u));
  }, linear);
  a.cue(s, 550, hero.side === 'w' ? 'china' : 'iron', 0.9, target.x);
  s.tween(550, 120, (_, u) => { squash(victim.body, 1 - 0.14 * Math.sin(Math.PI * u)); squash(hero.body, 1 - 0.1 * Math.sin(Math.PI * u)); }, linear);
  // Three turns. Everything comes out underneath, finer than it went in.
  const start = 720, turns = 3, one = 250;
  const r = rng(f.beat.ply + 'mill');
  for (let i = 0; i < turns; i++) {
    a.cue(s, start + i * one, 'grind', 0.8, target.x);
    s.tween(start + i * one, one, (v, u) => {
      crank.rotation.y = c0 + (i + v) * Math.PI * 2;
      const k = 1 - ((i + v) / turns) * 0.93;
      victim.body.scale.set(1 + (1 - k) * 0.12, k, 1 + (1 - k) * 0.12);
      hero.root.position.y = tall * k;
      hero.lean.position.set(Math.sin(u * 42) * 0.014, 0, Math.cos(u * 42) * 0.014);
    }, inOut);
  }
  const tint = trace.bits.find((b) => b.key === 'crumb')?.tint ?? PEPPER;
  for (let i = 0; i < 40; i++) {
    const b = a.bit('crumb', tint), an = r() * 6.3, d = 0.3 + r() * 0.35, size = 0.04 + r() * 0.05, t = start + r() * turns * one * 0.95;
    s.tween(t, 260, (_, u) => {
      b.node.visible = u < 1;
      b.node.position.set(target.x + Math.cos(an) * mix(0.2, d, u), 0.12 * (1 - u) + 0.5 * u * (1 - u), target.z + Math.sin(an) * mix(0.2, d, u));
      b.node.scale.setScalar(size);
    }, linear);
  }
  const done = start + turns * one;
  s.call(done, () => { victim.visible = false; hero.lean.position.set(0, 0, 0); });
  a.burst(s, done - 160, trace, target.clone().setY(0.15), 0.45);
  a.crash(s, done - 120, victim, 0.5);
  a.flinch(s, start + 60, target, victim.side, [hero, victim], turns * one);
  s.tween(done, 90, (_, u) => { hero.root.position.y = tall * 0.07 * (1 - u); }, linear);
  s.tween(done + 90, 260, (_, u) => tip(hero.body, 1, 0, ring(2, 2.5)(u) * 0.12), linear);
  void from;
  if (way(target, to).dist > 0.1) return a.travel(s, done + 200, hero, target.clone(), to) + 60;
  return done + 380;
}

/** He has a handle, and there is no rule about what it is for. */
function whack(f: Ring) {
  const { a, s, hero, victim, target } = f;
  const [t0, near] = approach(f, 0.84), crank = hero.parts.crank!, yaw = hero.spin.rotation.y;
  const { w } = f;
  // He winds it back, slowly, like somebody opening an old gate.
  s.tween(t0, 420, (v) => { crank.rotation.y = -2.4 * v; hero.spin.rotation.y = yaw - 0.7 * v; tip(hero.body, -w.dx, -w.dz, 0.16 * v); }, inOut);
  for (let i = 0; i < 4; i++) a.cue(s, t0 + 60 + i * 95, 'crank', 0.5, near.x);
  s.tween(t0 + 200, 180, (v) => tip(eyes(victim), w.dx, w.dz, 0.2 * v), outCubic);
  const swing = t0 + 560;
  s.tween(swing, 130, (v) => { crank.rotation.y = mix(-2.4, 5.2, v); hero.spin.rotation.y = mix(yaw - 0.7, yaw + 0.9, v); tip(hero.body, w.dx, w.dz, mix(-0.16, 0.42, v)); }, inQuad);
  const hit = swing + 100;
  a.cue(s, hit, 'gong', 0.8, target.x);
  a.kick(s, hit, 0.035);
  // It spins where it stands, very fast, then slower, then not like something that is going to stay upright.
  const spin = 780, y0 = victim.spin.rotation.y;
  s.tween(hit, spin, (v, u) => {
    victim.spin.rotation.y = y0 + v * 22;
    const wob = 0.06 + 0.5 * inCubic(u);
    tip(victim.body, Math.cos(v * 22), Math.sin(v * 22), wob);
    victim.root.position.copy(target).add(new Vector3(Math.cos(u * 9) * 0.07 * u, 0, Math.sin(u * 9) * 0.07 * u));
  }, outQuad);
  a.cue(s, hit + 40, 'spin', 0.8, target.x);
  s.tween(hit + 40, 420, (v) => { crank.rotation.y = 5.2 + (Math.PI * 4 - 5.2) * v; hero.spin.rotation.y = mix(yaw + 0.9, yaw, v); tip(hero.body, w.dx, w.dz, 0.42 * (1 - v)); }, outCubic);
  const down = topple(f, hit + spin, false);
  smash(f, down, 0.85, 0.2);
  return enter(f, down + 380, near) + 60;
}
