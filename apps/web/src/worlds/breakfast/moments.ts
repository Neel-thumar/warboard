/** Small beats around a move: castling, check, first blood, a fallen teapot, a dab of jam, a king alone. */
import { Vector3 } from 'three';
import type { Beat } from '@chess/core';
import { at } from '../kit/stage3d';
import { inOut, linear, mix, outBack, outCubic, outQuad, ring, type Scene } from '../kit/timeline';
import { tip, type Actor } from './actors';
import { way, type Acts } from './acts';
import { PIVOT } from './measure';
import { JAM } from './traces';

/** The king shuffles aside; the toaster cannot jump, so it goes round behind him and lowers its toast as it passes. */
export function castle(a: Acts, s: Scene, t: number, king: Actor, rook: Actor, beat: Beat) {
  const c = beat.castle!, from = at(c.from), to = at(c.to);
  if (a.t.calm()) return Math.max(a.travel(s, t, king, at(beat.from), at(beat.to)), a.travel(s, t, rook, from, to));
  const k = a.travel(s, t, king, at(beat.from), at(beat.to));
  const out = from.z > 0 ? 1 : -1, dir = Math.sign(to.x - from.x), go = t + 330, dur = 760 + Math.abs(to.x - from.x) * 60;
  a.cue(s, go, 'shove', 0.9, from.x);
  const { s1, s2 } = rook.parts;
  s.tween(go, dur, (v, u) => {
    rook.root.position.set(mix(from.x, to.x, v), Math.abs(Math.sin(u * 44)) * 0.008, from.z + out * 0.74 * Math.sin(Math.PI * v) ** 0.7);
    rook.spin.rotation.y = rook.facing + dir * out * 0.4 * Math.cos(Math.PI * v) * Math.sin(Math.PI * u) * -1;
    tip(rook.body, dir, 0, 0.1 * Math.sin(Math.PI * u));
    const bow = Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 0.8 * 0.2;
    s1!.position.y = PIVOT.slice - bow; s2!.position.y = PIVOT.slice - 0.02 - bow;
  }, inOut);
  const land = go + dur;
  a.step(s, land, rook, 1);
  a.kick(s, land, 0.04);
  a.rattle(s, land, to, 1.2, [rook, king]);
  s.tween(land, 320, (_, u) => tip(rook.body, dir, 0, ring(2, 3)(u) * 0.12), linear);
  // He acknowledges it with a quarter turn.
  const crank = king.parts.crank!;
  s.tween(land + 60, 340, (v) => { crank.rotation.y = v * Math.PI * 2; }, outBack(1.4));
  return Math.max(k, land + 420);
}

/** The king has understood. */
export function check(a: Acts, s: Scene, t: number, king: Actor, from: Vector3[]) {
  const c = king.root.position, crank = king.parts.crank!, c0 = crank.rotation.y;
  const calm = a.t.calm();
  from.forEach((f, i) => {
    const w = way(f, c), b = t + i * 330;
    a.cue(s, b, king.side === 'w' ? 'china' : 'iron', 0.7, c.x);
    a.cue(s, b + 40, 'crank', 0.8, c.x);
    s.tween(b, 240, (_, u) => { king.root.position.y = (calm ? 0 : 0.15) * Math.sin(Math.PI * u); tip(king.body, w.dx, w.dz, 0.24 * outCubic(u)); }, linear);
    s.tween(b, 300, (v) => { crank.rotation.y = c0 - (i + v) * 2.4; }, outBack(2));
  });
  const end = t + (from.length - 1) * 330;
  s.tween(end + 260, 380, (v) => { const w = way(from[from.length - 1]!, c); tip(king.body, w.dx, w.dz, 0.24 * (1 - v)); }, inOut);
  s.tween(end + 380, 520, (v) => { crank.rotation.y = c0 - 2.4 * from.length * (1 - v); }, inOut);
  return end + 900;
}
/** Those who say check lean in. */
export function lean(s: Scene, t: number, who: Actor, at: Vector3, dur = 700) {
  const w = way(who.root.position, at);
  s.tween(t, 200, (v) => tip(who.lean, w.dx, w.dz, 0.2 * v), outBack(1.6));
  s.tween(t + dur, 260, (v) => tip(who.lean, w.dx, w.dz, 0.2 * (1 - v)), inOut);
}

/** The first one. Until now it had been a game of some kind. */
export function firstBlood(a: Acts, s: Scene, t: number, where: Vector3, hero: Actor) {
  a.hush(s, t, where, 0.34, 1150, [hero]);
  s.tween(t + 240, 460, (v) => tip(hero.lean, 0, 1, 0.14 * Math.sin(Math.PI * v)), linear);
  return t + 1150;
}
/** A teapot does not break every day. Nobody will be making tea. */
export function silence(a: Acts, s: Scene, t: number, where: Vector3, hero: Actor) {
  a.hush(s, t, where, 0.55, 1900, [hero]);
  for (let i = 0; i < 4; i++) a.puff(s, t + 160 + i * 260, where.clone().setY(0.1), 0.42 - i * 0.06, 1.0, 0.3 - i * 0.05, 1, 1300);
  return t + 1900;
}
/** Three. The jam comes from above, as decorations do. */
export function medal(a: Acts, s: Scene, t: number, hero: Actor) {
  const drop = a.bit('drop', JAM), c = hero.root.position;
  if (!a.t.calm()) s.tween(t, 240, (_, u) => { drop.node.visible = u < 1; drop.node.position.set(c.x, mix(2.6, 0.7, u * u), c.z); drop.node.scale.set(0.07, 0.1, 0.07); }, linear);
  a.cue(s, t + 235, 'jam', 0.8, c.x);
  s.tween(t + 240, 360, (v) => { hero.medal = Math.max(0.01, v); }, outBack(3));
  s.tween(t + 240, 420, (_, u) => tip(hero.body, 0, 1, 0.2 * Math.sin(Math.PI * u)), outQuad);
  return t + 720;
}
/** He is the only one left on his side of the table. He turns the handle. Nothing comes out. */
export function alone(a: Acts, s: Scene, t: number, king: Actor) {
  const crank = king.parts.crank!, c0 = crank.rotation.y;
  a.cue(s, t + 200, 'crank', 0.4, king.root.position.x);
  s.tween(t + 200, 1000, (v) => { crank.rotation.y = c0 + v * Math.PI * 2; }, inOut);
  s.tween(t + 1250, 420, (_, u) => tip(king.body, 0, 1, 0.1 * Math.sin(Math.PI * u)), linear);
  return t + 1500;
}
/** One step before the edge, something moves inside the egg. */
export function stirring(a: Acts, s: Scene, t: number, egg: Actor) {
  const e = egg.parts.egg;
  if (!e) return t;
  a.cue(s, t + 420, 'tok', 0.35, egg.root.position.x);
  s.tween(t + 420, 420, (_, u) => tip(e, 1, 0.4, ring(2.4, 2)(u) * 0.2), linear);
  return t + 860;
}
