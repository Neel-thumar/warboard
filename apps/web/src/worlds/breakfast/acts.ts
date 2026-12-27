/** The acting. Each kind has its own body language; every scene ends exactly at rest. */
import { Color, Euler, Object3D, Quaternion, Vector3 } from 'three';
import type { Square } from '@chess/core';
import { at, mixView, type Stage3D, type View } from '../kit/stage3d';
import {
  clamp, inBack, inCubic, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, outQuint, ring, rng, thereAndBack,
  type Ease, type Scene, type Scenes,
} from '../kit/timeline';
import { FOOT, squash, tip, type Actor } from './actors';
import { PIVOT } from './measure';
import type { Post, Shot } from './camera';
import type { Cloth, Place } from './place';
import { MILK, PEPPER, settle, type Bit, type Trace } from './traces';

export type Troupe = {
  stage: Stage3D;
  place: Place;
  cloth: Cloth;
  actors: Map<string, Actor>;
  /** Things in the air or on the cloth that belong to no actor. */
  loose: Bit[];
  scenes: Scenes;
  calm(): boolean;
  /** The best place to see these from; `not` are the actors who are meant by `seen`. */
  frame(seen: Post[], not: Actor[], shot?: Shot): View;
  /** Straight from the player's seat, at this height angle: all of these, inside the free picture. */
  front(seen: Post[], pitch: number, fill: { w: number; h: number }, least?: number): View;
  /** A sound: name, strength 0..1, x on the table for left and right. */
  cue(name: string, strength?: number, x?: number): void;
};
/** Chains movements: each step goes from the last value to the next. Returns the end time. */
export function keys(s: Scene, t: number, from: number, steps: [dur: number, to: number, ease?: Ease][], run: (v: number) => void) {
  for (const [dur, to, ease] of steps) {
    const a = from;
    if (to !== a || !dur) s.tween(t, dur, (v) => run(mix(a, to, v)), ease ?? inOut);
    t += dur;
    from = to;
  }
  return t;
}
export type Way = { dx: number; dz: number; dist: number; a: Vector3; b: Vector3 };
export const way = (a: Vector3, b: Vector3): Way => {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  return { dx: (b.x - a.x) / (dist || 1), dz: (b.z - a.z) / (dist || 1), dist, a: a.clone(), b: b.clone() };
};
export const along = (o: Object3D, w: Way, d: number) => { o.position.x = w.a.x + w.dx * d; o.position.z = w.a.z + w.dz * d; };
export const turnTo = (from: number, to: number) => from + ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
export const heading = (w: Way) => Math.atan2(-w.dz, w.dx);

/** A thing thrown from here to its rest pose, with one small bounce. */
export function fling(s: Scene, t: number, dur: number, bit: Bit, from: Vector3, height: number, spins: number) {
  const rest = new Quaternion().setFromEuler(bit.rot);
  const ax = new Vector3(bit.luck - 0.5, 0.3, 0.6 - bit.luck).normalize();
  const q = new Quaternion();
  bit.node.visible = false;
  s.tween(t, dur, (_, u) => {
    bit.node.visible = true;
    const n = bit.node;
    const land = 0.74;
    const p = Math.min(1, u / land), hop = u > land ? thereAndBack((u - land) / (1 - land)) * 0.14 * height : 0;
    n.position.lerpVectors(from, bit.pos, Math.min(1, u / land) * 0.93 + 0.07 * outQuad(u));
    n.position.y = mix(from.y, bit.pos.y, p * p) + 4 * height * p * (1 - p) + hop;
    n.quaternion.copy(rest).multiply(q.setFromAxisAngle(ax, (1 - outQuad(u)) * spins * Math.PI * 2));
    n.scale.copy(bit.scale);
    if (u >= 1) settle(bit);
  }, linear);
}
export function spill(s: Scene, t: number, dur: number, bit: Bit) {
  bit.node.visible = false;
  s.tween(t, dur, (v, u) => {
    bit.node.visible = true;
    const k = mix(0.18, 1, v);
    bit.node.scale.set(bit.scale.x * k, bit.scale.y * mix(3.2, 1, v), bit.scale.z * k);
    if (u >= 1) settle(bit);
  }, outQuint);
}

export class Acts {
  /** Where the last fight took place: the camera needs to know. */
  duel: { near: Vector3; target: Vector3 } | null = null;
  /** A walk that leads straight into something else: no settling at the end. */
  private brief = false;
  approach(s: Scene, t: number, a: Actor, from: Vector3, to: Vector3) {
    this.brief = true;
    const end = this.travel(s, t, a, from, to);
    this.brief = false;
    return end;
  }
  constructor(readonly t: Troupe) {}

  // Reactions -----------------------------------------------------------------------------------------

  /** The table answers a heavy thing: everybody nearby hops and rattles, later the further away. */
  rattle(s: Scene, t: number, where: Vector3, force: number, except: Actor[] = []) {
    if (this.t.calm()) force *= 0.35;
    for (const o of this.t.actors.values()) {
      if (except.includes(o) || !o.visible) continue;
      const d = Math.hypot(o.root.position.x - where.x, o.root.position.z - where.z);
      const f = force * Math.max(0, 1 - d / 5.5) ** 1.4;
      if (f < 0.02) continue;
      const light = { p: 1.25, n: 0.9, b: 0.9, r: 0.25, q: 0.7, k: 0.6 }[o.type];
      const turn = rng(o.id)() * 6.3;
      s.tween(t + d * 26, 420, (_, u) => {
        o.lean.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u) ** 2 * 0.11 * f * light;
        tip(o.lean, Math.cos(turn), Math.sin(turn), ring(2.5, 2.4)(u) * 0.16 * f * light);
        if (o.type === 'q') o.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 14)) * (1 - u) * 0.05 * f;
      }, linear);
    }
  }
  /** Neighbours lean away from a blow, hold their breath, and come back; friends then bow towards the gap. */
  flinch(s: Scene, t: number, where: Vector3, side: string, except: Actor[], after = 520) {
    for (const o of this.t.actors.values()) {
      if (except.includes(o)) continue;
      const w = way(where, o.root.position);
      if (w.dist > 2.7 || !w.dist) continue;
      const f = 1.75 * (1 - w.dist / 3.6) * (o.type === 'r' ? 0.35 : 1);
      const friend = o.side === side;
      const late = w.dist * 30;
      s.tween(t + late, 130, (v) => tip(o.lean, w.dx, w.dz, v * 0.3 * f), outCubic);
      s.tween(t + late + 130, after - 130, (_, u) => tip(o.lean, w.dx, w.dz, 0.3 * f * (1 + 0.06 * Math.sin(u * 40) * (1 - u))), linear);
      if (friend) {
        s.tween(t + late + after, 420, (v) => tip(o.lean, w.dx, w.dz, mix(0.3, -0.13, v) * f), inOut);
        s.tween(t + late + after + 760, 380, (v) => tip(o.lean, w.dx, w.dz, mix(-0.13, 0, v) * f), inOut);
      } else s.tween(t + late + after, 380, (v) => tip(o.lean, w.dx, w.dz, mix(0.3, 0, v) * f), outBack(1.4));
    }
  }
  kick(s: Scene, t: number, force: number) {
    if (this.t.calm()) return;
    const k = this.t.stage.kick;
    s.tween(t, 260, (_, u) => k.set(0, ring(2.5, 3)(u) * force, 0), linear);
  }

  // Quiet moves: who you are is how you walk --------------------------------------------------------------

  /** Returns the time of arrival. `to` need not be a square: captures stop short. */
  travel(s: Scene, t: number, a: Actor, from: Vector3, to: Vector3): number {
    const w = way(from, to);
    if (w.dist < 0.01) return t;
    if (this.t.calm()) {
      s.tween(t, 420, (v) => along(a.root, w, v * w.dist), inOut);
      return t + 420;
    }
    return { p: this.pawn, n: this.knight, b: this.bishop, r: this.rook, q: this.queen, k: this.king }[a.type].call(this, s, t, a, w);
  }

  /** The egg hops with its cup. In the air it leaves the cup a little, and is always late to land. */
  private pawn(s: Scene, t: number, a: Actor, w: Way) {
    const hops = Math.max(1, Math.round(w.dist * 0.95));
    const egg = a.parts.egg!;
    let at = t;
    for (let i = 0; i < hops; i++) {
      const last = i === hops - 1, air = last ? 250 : 210, down = i ? 60 : 110;
      const y = last && hops > 1 ? 0.44 : 0.32;
      s.tween(at, down, (v) => { squash(a.body, 1 - 0.17 * v); tip(a.body, w.dx, w.dz, v * -0.1); }, outQuad);
      at += down;
      s.tween(at, air, (_, u) => {
        along(a.root, w, ((i + u) / hops) * w.dist);
        a.root.position.y = 4 * y * u * (1 - u);
        squash(a.body, 1 + 0.13 * Math.sin(Math.PI * Math.min(1, u * 1.6)));
        tip(a.body, w.dx, w.dz, mix(0.26, -0.2, u));
        // The egg floats out of its cup on the way down.
        egg.position.y = PIVOT.egg + 0.2 * Math.max(0, Math.sin(Math.PI * clamp((u - 0.25) / 0.95)));
        tip(egg, w.dx, w.dz, 0.3 * Math.sin(u * Math.PI));
      }, linear);
      at += air;
      this.step(s, at, a, last ? 1 : 0.6);
      s.tween(at, last ? 90 : 60, (_, u) => { a.root.position.y = 0; squash(a.body, 1 - 0.2 * Math.sin(Math.PI * u)); egg.position.y = PIVOT.egg + 0.05 * (1 - u); }, linear);
      if (last) {
        if (this.brief) { s.call(at + 91, () => { tip(egg, 0, 1, 0); tip(a.body, 0, 1, 0); egg.position.y = PIVOT.egg; }); return at + 92; }
        // Wobbles like something with a round bottom and a high opinion of itself.
        s.tween(at, 460, (_, u) => {
          tip(egg, w.dx + w.dz * Math.sin(u * 9) * 0.8, w.dz - w.dx * Math.sin(u * 9) * 0.8, ring(2.6, 2.6)(u) * 0.62);
          tip(a.body, w.dx, w.dz, ring(1.5, 4)(u) * 0.2);
          egg.position.y = PIVOT.egg + Math.abs(Math.sin(u * 9)) * 0.012 * (1 - u);
        }, linear);
      }
    }
    return at;
  }

  /** The creamer rears, goes over everybody's head in one bound, lands on its forefeet and shakes itself. */
  private knight(s: Scene, t: number, a: Actor, w: Way) {
    const face = a.facing, go = turnTo(face, heading(w));
    const rear = 210, air = 380;
    s.tween(t, rear, (v) => {
      a.spin.rotation.y = mix(face, go, v);
      tip(a.body, -w.dx, -w.dz, 0.52 * v);
      a.body.position.set(-w.dx * 0.1 * v, 0.03 * v, -w.dz * 0.1 * v);
    }, outBack(1.2));
    // Two gathered strides, carried over the heads of the others.
    s.tween(t + rear, air, (_, u) => {
      along(a.root, w, w.dist * mix(u, u * u * (3 - 2 * u), 0.35));
      a.root.position.y = 1.12 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.02)), 0.8) * (u < 1 ? 1 : 0);
      tip(a.body, w.dx, w.dz, mix(-0.62, 0.5, u) + 0.16 * Math.sin(u * Math.PI * 4));
      squash(a.body, 1 + 0.1 * Math.sin(Math.PI * u));
      a.body.position.set(0, 0, 0);
    }, linear);
    const land = t + rear + air;
    this.step(s, land, a, 1);
    this.step(s, land + 70, a, 0.6);
    s.tween(land, 170, (_, u) => {
      a.root.position.y = 0;
      squash(a.body, 1 - 0.16 * Math.sin(Math.PI * u));
      tip(a.body, w.dx, w.dz, 0.5 * (1 - u) ** 1.5);
    }, linear);
    // Milk has its own idea of when the ride is over.
    this.drops(s, land - 60, a, w, 5);
    if (this.brief) return land + 171;
    s.tween(land + 150, 420, (v, u) => {
      a.spin.rotation.y = mix(go, turnTo(go, face), v) + ring(3, 2)(u) * 0.16;
      tip(a.body, w.dz, -w.dx, ring(3, 2.4)(u) * 0.14);
    }, inOut);
    return land;
  }
  private drops(s: Scene, t: number, a: Actor, w: Way, n: number) {
    const r = rng(a.id + a.square);
    for (let i = 0; i < n; i++) {
      const bit = this.bit('wet', MILK);
      const vx = w.dx * (0.5 + r() * 0.6) + (r() - 0.5) * 0.5, vz = w.dz * (0.5 + r() * 0.6) + (r() - 0.5) * 0.5, up = 1.6 + r() * 1.3, size = 0.02 + r() * 0.022;
      s.tween(t, 430 + r() * 90, (_, u) => {
        const q = u * 0.62;
        bit.node.visible = u > 0 && u < 1;
        if (u < 0.02 || !bit.pos.y) bit.pos.set(a.root.position.x, 0.72, a.root.position.z);
        bit.node.position.set(bit.pos.x + vx * q, Math.max(0.01, 0.7 + a.root.position.y * 0.4 + up * q - 5.2 * q * q), bit.pos.z + vz * q);
        bit.node.scale.set(size, size * (1.4 + 1.2 * u), size);
      }, linear);
    }
  }

  /** The shaker leans into the diagonal and glides like somebody who was expected. */
  private bishop(s: Scene, t: number, a: Actor, w: Way) {
    const dur = 300 + w.dist * 55;
    s.tween(t, 110, (v) => tip(a.body, -w.dx, -w.dz, 0.12 * v), outQuad);
    s.tween(t + 110, dur, (v, u) => {
      along(a.root, w, v * w.dist);
      tip(a.body, w.dx, w.dz, mix(-0.12, 0.34, Math.min(1, u * 3)) * (1 - inCubic(u)));
      a.spin.rotation.y = a.facing + Math.PI * 2 * v;
    }, inOut);
    // Wherever it has been, there is a little pepper for a moment.
    for (let i = 0; i < 9; i++) {
      const b = this.bit('crumb', PEPPER), u0 = (i + 0.5) / 9, side = ((i * 7) % 5) * 0.05 - 0.1;
      s.tween(t + 110 + dur * (0.2 + 0.7 * u0), 420, (_, u) => {
        b.node.visible = u > 0 && u < 1;
        b.node.position.set(w.a.x + w.dx * w.dist * u0 - w.dz * side * (1 + u), 0.95 * (1 - Math.min(1, u * 2.2) ** 2) + 0.012, w.a.z + w.dz * w.dist * u0 + w.dx * side * (1 + u));
        b.node.scale.setScalar(0.045 * (u < 0.7 ? 1 : (1 - u) / 0.3));
      }, linear);
    }
    const land = t + 110 + dur;
    this.cue(s, t + 120, 'slide', 0.5, w.a.x);
    this.step(s, land - 40, a, 0.8);
    if (this.brief) return land;
    s.tween(land - 60, 380, (_, u) => tip(a.body, w.dx, w.dz, ring(2, 3)(u) * 0.22), linear);
    return land;
  }

  /** Tonnes. It cannot hop, so it shoves; the cloth folds up in front, and the whole table feels it stop. */
  private rook(s: Scene, t: number, a: Actor, w: Way) {
    const shoves = clamp(Math.round(w.dist / 1.7), 1, 3), step = w.dist / shoves;
    let at = t;
    const { ruck, ruckHeight } = this.t.cloth;
    for (let i = 0; i < shoves; i++) {
      const wind = i ? 70 : 170, go = 190 + step * 32;
      s.tween(at, wind, (v) => {
        tip(a.body, -w.dx, -w.dz, 0.11 * v);
        a.body.position.set(-w.dx * 0.07 * v, 0, -w.dz * 0.07 * v);
      }, outQuad);
      at += wind;
      this.cue(s, at, 'shove', 0.8, w.a.x);
      s.tween(at, go, (v, u) => {
        along(a.root, w, (i + v) * step);
        tip(a.body, w.dx, w.dz, mix(-0.11, 0.15, Math.min(1, u * 2.2)) * (1 - 0.6 * u));
        a.body.position.set(0, 0, 0);
        const rough = Math.sin(u * 70) * 0.007 * (1 - u);
        a.lean.position.set(-w.dz * rough, Math.abs(rough), w.dx * rough);
        ruck.value.set(a.root.position.x + w.dx * 0.52, a.root.position.z + w.dz * 0.52, w.dx, w.dz);
        ruckHeight.value = 0.25 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.05)) ** 0.7;
      }, (u) => inBack(0.6)(u) * 0.35 + outCubic(u) * 0.65);
      at += go;
      const stop = i === shoves - 1;
      s.tween(at, stop ? 340 : 70, (_, u) => {
        a.lean.position.set(0, 0, 0);
        tip(a.body, w.dx, w.dz, stop ? 0.06 * (1 - u) + ring(2, 4)(u) * 0.13 : 0.06 * (1 - u));
        ruckHeight.value = 0.12 * (1 - u) ** 2 * Math.abs(Math.cos(u * 6));
      }, linear);
      const here = new Vector3(w.a.x + w.dx * (i + 1) * step, 0, w.a.z + w.dz * (i + 1) * step);
      this.rattle(s, at, here, stop ? 1.7 : 0.5, [a]);
      if (stop) { this.kick(s, at, 0.05); this.step(s, at, a, 1); }
      const s1 = a.parts.s1!, s2 = a.parts.s2!;
      s.tween(at, 260, (_, u) => {
        s1.position.y = PIVOT.slice + Math.abs(Math.sin(u * 9)) * 0.07 * (1 - u) ** 2;
        s2.position.y = PIVOT.slice - 0.02 + Math.abs(Math.sin(u * 9 + 0.7)) * 0.06 * (1 - u) ** 2;
      }, linear);
      at += stop ? 0 : 60;
    }
    return at;
  }

  /** The teapot sails. She does not hurry; only her lid gives away that she is nearly boiling. */
  private queen(s: Scene, t: number, a: Actor, w: Way) {
    const dur = 420 + w.dist * 45, lid = a.parts.lid!, go = turnTo(a.facing, heading(w));
    s.tween(t, dur, (v, u) => {
      along(a.root, w, v * w.dist);
      a.root.position.y = 0.16 * Math.sin(Math.PI * u) ** 0.6;
      // Spout first, quite upright, with a slow swell as on water; she never leans into anything.
      a.spin.rotation.y = mix(a.facing, go, Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 0.7);
      tip(a.body, w.dz, -w.dx, Math.sin(u * Math.PI * 3) * 0.07 * Math.sin(Math.PI * u));
      tip(lid, -w.dx, -w.dz, 0.3 * Math.sin(Math.PI * u) ** 2);
      lid.position.y = PIVOT.lid + 0.03 * Math.abs(Math.sin(u * 30)) * Math.sin(Math.PI * u);
    }, inOut);
    this.step(s, t + dur, a, 0.8);
    this.cue(s, t + dur + 60, 'lid', 0.4, w.b.x);
    if (this.brief) return t + dur;
    s.tween(t + dur, 380, (_, u) => {
      a.root.position.y = 0;
      squash(a.body, 1 - ring(1.5, 4)(u) * 0.09);
      lid.position.y = PIVOT.lid + Math.abs(Math.sin(u * 11)) * 0.055 * (1 - u) ** 2;
      tip(lid, 1, 0.3, ring(3, 2)(u) * 0.12);
    }, linear);
    return t + dur;
  }

  /** The old mill winds itself across: one click of the crank, one careful shuffle, and again. */
  private king(s: Scene, t: number, a: Actor, w: Way) {
    const clicks = Math.max(3, Math.round(w.dist * 3)), beat = 150, crank = a.parts.crank!, c0 = crank.rotation.y;
    for (let i = 0; i < clicks; i++) this.cue(s, t + 90 + i * beat, 'crank', 0.6, w.a.x);
    for (let i = 0; i < clicks; i++) s.tween(t + 90 + i * beat, beat, (v, u) => {
      along(a.root, w, ((i + v) / clicks) * w.dist);
      const side = i % 2 ? 1 : -1;
      tip(a.body, w.dz * side, -w.dx * side, Math.sin(Math.PI * u) * 0.09);
      a.root.position.y = Math.sin(Math.PI * u) * 0.035;
      crank.rotation.y = c0 + ((i + outBack(2)(u)) / clicks) * Math.PI * 2;
    }, inOut);
    return t + 90 + clicks * beat;
  }

  // Sound: named by what makes it, so that the world can be mute without anybody noticing here ---------------

  cue(s: Scene, t: number, name: string, strength = 1, x = 0) { s.effect(t, () => this.t.cue(name, strength, x)); }
  /** A foot coming down: china or iron, light or heavy. */
  step(s: Scene, t: number, a: Actor, strength: number) {
    this.cue(s, t, a.type === 'r' ? 'thud' : a.side === 'w' ? 'china' : 'iron', strength * { p: 0.5, n: 0.7, b: 0.5, r: 1, q: 0.6, k: 0.7 }[a.type], a.root.position.x);
  }
  crash(s: Scene, t: number, victim: Actor, strength = 1) {
    const x = victim.root.position.x;
    if (victim.type === 'p') { this.cue(s, t, 'crack', strength, x); this.cue(s, t + 90, 'splat', strength, x); }
    this.cue(s, t, victim.side === 'w' ? 'smash' : 'clang', strength * (victim.type === 'p' ? 0.5 : 1), x);
  }

  // Tools for scenes with loose things -----------------------------------------------------------------------

  bit(key: string, tint?: Bit['tint']): Bit {
    const b: Bit = { node: new Object3D(), key, tint, wet: false, swept: false, pos: new Vector3(), rot: new Euler(), scale: new Vector3(1, 1, 1), luck: 0.5 };
    b.node.visible = false;
    this.t.loose.push(b);
    return b;
  }

  /** Breaks something into exactly what will lie on the cloth afterwards. */
  burst(s: Scene, t: number, trace: Trace, from: Vector3, force = 1, skip: Bit[] = []) {
    for (const b of trace.bits) {
      if (skip.includes(b) || (b.hatch && !skip.length && trace.bits.some((o) => !o.hatch))) continue;
      if (b.wet) spill(s, t + 60 + b.luck * 90, 620, b);
      else if (this.t.calm()) { b.node.visible = false; s.tween(t, 300, (v) => { settle(b); b.node.scale.multiplyScalar(Math.max(0.01, v)); }, outQuad); }
      else fling(s, t, 380 + b.luck * 260, b, from.clone().setY(from.y + b.luck * 0.2), (0.35 + b.luck * 0.75) * force, b.key === 'crumb' ? 1 : 0.8 + b.luck * 1.6);
    }
  }

  /** A breath of steam or dust: rises, widens and is gone. */
  puff(s: Scene, t: number, at: Vector3 | (() => Vector3), size = 0.35, rise = 0.6, strength = 0.35, grey = 1, life = 700) {
    if (this.t.calm()) strength *= 0.6;
    const b = this.bit('steam', new Color(strength, grey, 0));
    const o = new Vector3(), r = rng(`${t}${size}`)();
    s.tween(t, life, (_, u) => {
      if (!b.node.visible) { o.copy(typeof at === 'function' ? at() : at); b.node.visible = true; }
      b.node.position.set(o.x + (r - 0.5) * 0.3 * u, o.y + rise * outQuad(u), o.z);
      b.node.quaternion.copy(this.t.stage.camera.quaternion);
      b.node.scale.setScalar(size * (0.5 + 1.1 * outQuad(u)));
      b.tint!.setRGB(strength * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.8, grey, 0);
      if (u >= 1) b.node.visible = false;
    }, linear);
  }

  /** A liquid falling from one place to another for a while: a row of drops that overlap. */
  stream(s: Scene, t: number, dur: number, from: () => Vector3, to: Vector3, tint: Color, size = 0.05, arc = 0.25) {
    const N = 14;
    for (let i = 0; i < N; i++) {
      const b = this.bit('drop', tint), a = new Vector3();
      s.tween(t, dur + 240, (_, u) => {
        const ms = u * (dur + 240), age = ((ms / 240 + i / N) % 1), born = ms - age * 240;
        b.node.visible = u < 1 && born >= 0 && born < dur;
        if (!b.node.visible) return;
        a.copy(from());
        b.node.position.lerpVectors(a, to, age);
        b.node.position.y = mix(a.y, to.y, age * age) + arc * age * (1 - age) * 2;
        const k = size * (0.75 + 0.35 * Math.sin(i * 2.7 + ms * 0.05));
        b.node.scale.set(k, k * 2.3, k);
      }, linear);
    }
  }

  /** The lamp holds its breath; so does everybody else. */
  hush(s: Scene, t: number, where: Vector3, depth: number, dur: number, except: Actor[]) {
    const { place } = this.t, full = place.light;
    s.tween(t, 260, (v) => { place.light = mix(full, full * (1 - depth), v); place.relight(); }, inOut);
    s.tween(t + dur - 380, 380, (v) => { place.light = mix(full * (1 - depth), full, v); place.relight(); }, inOut);
    for (const o of this.t.actors.values()) {
      if (except.includes(o)) continue;
      const w = way(o.root.position, where), late = w.dist * 38;
      s.tween(t + late, 320, (v) => tip(o.lean, w.dx, w.dz, 0.17 * v), inOut);
      s.tween(t + dur - 340 + late * 0.4, 340, (v) => tip(o.lean, w.dx, w.dz, 0.17 * (1 - v)), inOut);
    }
  }

  // The beginning ---------------------------------------------------------------------------------------

  /**
   * It is dark, and they are at it. Then somebody in the doorway pulls the light cord, and the crockery does what
   * crockery does: nothing whatsoever. One egg is a little late.
   */
  arrive(s: Scene, home: Map<Actor, Square>) {
    const { place, stage } = this.t;
    const relight = () => place.relight();
    if (this.t.calm()) {
      place.light = 0;
      relight();
      s.tween(300, 1500, (v) => { place.light = v; relight(); }, inOut);
      return 1800;
    }
    const click = 1420, still = 760, march = click + still;
    const homeView = stage.home();
    const near = { ...homeView, target: homeView.target.clone().add(new Vector3(0, 0.2, 0)), distance: homeView.distance * 0.7, pitch: homeView.pitch - 15 };
    place.light = 0;
    place.swing.set(0, 0);
    stage.view = near;
    relight();
    s.tween(0, click, (_, u) => { stage.view = mixView(near, { ...near, distance: near.distance * 1.05, yaw: near.yaw + 3 }, u); }, linear);
    const held = { ...near, distance: near.distance * 1.05, yaw: near.yaw + 3 };
    s.tween(march, 1150, (v) => { stage.view = mixView(held, stage.home(), v); }, inOut);

    this.cue(s, click, 'lamp', 1, -3);
    for (let i = 0; i < 15; i++) this.cue(s, 60 + i * 88, ['china', 'iron', 'lid', 'clink'][i % 4]!, 0.3 + 0.3 * ((i * 7) % 5) / 5, ((i * 5) % 7) - 3);
    // The lamp comes on the way old bulbs do, and swings from the pull of the cord.
    s.tween(click, 90, (v) => { place.light = 1.25 * v; relight(); }, outQuad);
    s.tween(click + 90, 260, (v) => { place.light = mix(1.25, 1, v); relight(); }, inOut);
    s.tween(click, 3000, (_, u) => {
      const k = (1 - u) ** 2;
      place.swing.set(Math.sin(u * 13.5) * 1.5 * k, Math.sin(u * 13.5 + 0.5) * 0.4 * k);
      relight();
    }, linear);

    // The brawl: both houses in the middle of the cloth, each in its own way.
    const r = rng('brawl');
    const spots = new Map<Actor, Vector3>();
    for (const [a, square] of home) {
      const h = at(square), back = square[1] === '1' || square[1] === '8';
      spots.set(a, new Vector3(h.x * 0.8 + (r() - 0.5) * 1.1, 0, h.z + (a.side === 'w' ? -1 : 1) * ((back ? 1.2 : 1.75) + r() * 0.95)));
    }
    // Room for elbows: nobody stands inside anybody.
    for (let k = 0; k < 30; k++) for (const [a, p] of spots) for (const [b, q] of spots) {
      if (a === b) continue;
      const need = (FOOT[a.type] + FOOT[b.type]) * 1.12 + 0.06, d = Math.hypot(p.x - q.x, p.z - q.z) || 0.01;
      if (d >= need) continue;
      const m = ((need - d) / d) * 0.5;
      const x = (p.x - q.x) * m, z = (p.z - q.z) * m;
      p.x += x; p.z += z; q.x -= x; q.z -= z;
      for (const o of [p, q]) o.x = clamp(o.x, -3, 3);
    }
    for (const [a, square] of home) {
      const h = at(square), dir = a.side === 'w' ? -1 : 1;
      const back = square[1] === '1' || square[1] === '8';
      const mess = spots.get(a)!;
      const spot = mess.clone(), other = mess.clone().add(new Vector3((r() - 0.5) * 0.16, 0, dir * r() * 0.12));
      const phase = r() * 6.3, speed = 0.8 + r() * 0.5;
      const yaw = a.facing + (r() - 0.5) * 1.5;
      const w = way(h, mess);
      const pose = (u: number) => {
        const t = u * click * 0.001 * speed;
        a.root.position.lerpVectors(spot, other, u);
        a.spin.rotation.y = yaw + Math.sin(t * 5 + phase) * 0.2;
        const hop = Math.abs(Math.sin(t * (a.type === 'r' ? 4.4 : 7.5) + phase));
        const f = { p: 0.3, n: 0.24, b: 0.1, r: 0.03, q: 0.08, k: 0.05 }[a.type];
        a.root.position.y = hop * f;
        const lunge = Math.sin(t * (a.type === 'r' ? 4.4 : 7.5) + phase);
        if (a.type === 'k') { a.parts.crank!.rotation.y = t * 9; tip(a.body, 1, 0, Math.sin(t * 9) * 0.05); }
        else tip(a.body, w.dx * 0.4, dir, lunge * { p: 0.3, n: 0.42, b: 0.45, r: 0.16, q: 0.3 }[a.type as 'p']);
        if (a.type === 'p') a.parts.egg!.position.y = PIVOT.egg + hop * 0.07;
        if (a.type === 'q') a.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(t * 22)) * 0.05;
        if (a.type === 'r') a.parts.s1!.position.y = PIVOT.slice + Math.max(0, lunge) * 0.1;
      };
      pose(0);
      s.tween(0, click + 40, (_, u) => pose(u), linear);
      // Caught. Whatever was in the air drops; whatever was leaning stands up very straight.
      const drop = new Vector3(), q = new Quaternion();
      s.call(click + 41, () => { drop.copy(a.root.position); q.copy(a.body.quaternion); });
      s.tween(click + 42, 110 + r() * 50, (_, u) => {
        a.root.position.y = drop.y * (1 - u * u);
        a.body.quaternion.slerpQuaternions(q, IDENTITY, Math.min(1, u * 1.2));
        if (a.type === 'p') a.parts.egg!.position.y = mix(a.parts.egg!.position.y, PIVOT.egg, u);
        if (a.type === 'q') a.parts.lid!.position.y = mix(a.parts.lid!.position.y, PIVOT.lid, u);
        if (a.type === 'r') a.parts.s1!.position.y = mix(a.parts.s1!.position.y, PIVOT.slice, u);
        squash(a.body, 1 - 0.1 * Math.sin(Math.PI * clamp(u * 2 - 1)));
      }, linear);
      if (a.id === 'wpe2') {
        const egg = a.parts.egg!;
        s.tween(click + 170, 620, (_, u) => tip(egg, Math.cos(u * 5), Math.sin(u * 5), ring(3.2, 1.5)(u) * 0.5), linear);
      }
      // Nobody says anything. They go back to their places as if they had always been going there.
      const late = Math.abs(h.x) * 45 + (back ? 0 : 130) + r() * 90;
      const now = new Vector3(), dur = 560 + r() * 90;
      let y0 = 0;
      s.call(march + late, () => { now.copy(a.root.position).setY(0); y0 = a.spin.rotation.y; });
      s.tween(march + late + 1, dur, (v, u) => {
        a.root.position.lerpVectors(now, h, v);
        const steps = a.type === 'r' ? 3 : 4;
        a.root.position.y = Math.abs(Math.sin(u * Math.PI * steps)) * { p: 0.15, n: 0.13, b: 0.05, r: 0.015, q: 0.04, k: 0.04 }[a.type];
        a.spin.rotation.y = mix(y0, turnTo(y0, a.facing), v);
        tip(a.body, 1, 0, Math.sin(u * Math.PI * steps) * 0.09 * (1 - u));
      }, inOut);
      if (a.type === 'k') s.tween(march + late + 1, dur, (v) => { a.parts.crank!.rotation.y = mix(a.parts.crank!.rotation.y, 0, v); }, inOut);
    }
    // Attention.
    const att = march + 960;
    for (const a of home.keys()) {
      s.tween(att, 210, (_, u) => { a.root.position.y = 0.07 * Math.sin(Math.PI * Math.min(1, u * 1.35)) * (u < 0.74 ? 1 : 0); squash(a.body, 1 + 0.07 * Math.sin(Math.PI * u)); }, linear);
      if (a.type === 'p') s.tween(att + 160, 420, (_, u) => tip(a.parts.egg!, Math.cos(a.facing * 9), 0.6, ring(2.2, 2.6)(u) * 0.3), linear);
    }
    this.kick(s, att + 155, 0.05);
    this.cue(s, att + 155, 'thud', 0.7);
    this.cue(s, att + 160, 'china', 0.6);
    return att + 620;
  }
}
const IDENTITY = new Quaternion();
