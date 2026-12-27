/** The acting. Each kind has its own body language; every scene ends exactly at rest. */
import { Color, Object3D, Quaternion, Vector3 } from 'three';
import type { Beat, Square } from '@chess/core';
import { at, mixView, type Stage3D } from '../kit/stage3d';
import {
  clamp, inBack, inCubic, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, outQuint, ring, rng, thereAndBack,
  type Scene, type Scenes,
} from '../kit/timeline';
import { FOOT, squash, tip, type Actor } from './actors';
import { PIVOT } from './models';
import type { Cloth, Place } from './place';
import { settle, type Bit, type Trace } from './traces';

export type Troupe = {
  stage: Stage3D;
  place: Place;
  cloth: Cloth;
  actors: Map<string, Actor>;
  /** Things in the air or on the cloth that belong to no actor. */
  loose: Bit[];
  scenes: Scenes;
  calm(): boolean;
};
type Way = { dx: number; dz: number; dist: number; a: Vector3; b: Vector3 };
const way = (a: Vector3, b: Vector3): Way => {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  return { dx: (b.x - a.x) / (dist || 1), dz: (b.z - a.z) / (dist || 1), dist, a: a.clone(), b: b.clone() };
};
const along = (o: Object3D, w: Way, d: number) => { o.position.x = w.a.x + w.dx * d; o.position.z = w.a.z + w.dz * d; };
const turnTo = (from: number, to: number) => from + ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
const heading = (w: Way) => Math.atan2(-w.dz, w.dx);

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
  constructor(private readonly t: Troupe) {}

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
      s.tween(at, last ? 90 : 60, (_, u) => { a.root.position.y = 0; squash(a.body, 1 - 0.2 * Math.sin(Math.PI * u)); egg.position.y = PIVOT.egg + 0.05 * (1 - u); }, linear);
      if (last) {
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
    s.tween(land, 170, (_, u) => {
      a.root.position.y = 0;
      squash(a.body, 1 - 0.16 * Math.sin(Math.PI * u));
      tip(a.body, w.dx, w.dz, 0.5 * (1 - u) ** 1.5);
    }, linear);
    // Milk has its own idea of when the ride is over.
    this.drops(s, land - 60, a, w, 5);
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
    const land = t + 110 + dur;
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
      if (stop) this.kick(s, at, 0.05);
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
    const dur = 420 + w.dist * 45, lid = a.parts.lid!;
    s.tween(t, dur, (v, u) => {
      along(a.root, w, v * w.dist);
      a.root.position.y = 0.1 * Math.sin(Math.PI * u) ** 0.6;
      tip(a.body, w.dx, w.dz, Math.sin(u * Math.PI * 2) * -0.13);
      a.spin.rotation.y = a.facing + Math.sin(u * Math.PI) * 0.35;
      lid.position.y = PIVOT.lid + 0.022 * Math.abs(Math.sin(u * 30)) * Math.sin(Math.PI * u);
    }, inOut);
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
    for (let i = 0; i < clicks; i++) s.tween(t + 90 + i * beat, beat, (v, u) => {
      along(a.root, w, ((i + v) / clicks) * w.dist);
      const side = i % 2 ? 1 : -1;
      tip(a.body, w.dz * side, -w.dx * side, Math.sin(Math.PI * u) * 0.09);
      a.root.position.y = Math.sin(Math.PI * u) * 0.035;
      crank.rotation.y = c0 + ((i + outBack(2)(u)) / clicks) * Math.PI * 2;
    }, inOut);
    return t + 90 + clicks * beat;
  }

  // Captures ----------------------------------------------------------------------------------------------

  private bit(key: string, tint?: Bit['tint']): Bit {
    const b: Bit = { node: new Object3D(), key, tint, wet: false, pos: new Vector3(), rot: new Object3D().rotation.clone(), scale: new Vector3(1, 1, 1), luck: 0.5 };
    b.node.visible = false;
    this.t.loose.push(b);
    return b;
  }

  /** Breaks the victim into exactly what will lie on the cloth afterwards. */
  private burst(s: Scene, t: number, trace: Trace, from: Vector3, force = 1, skip: Bit[] = []) {
    for (const b of trace.bits) {
      if (skip.includes(b)) continue;
      if (b.wet) spill(s, t + 60 + b.luck * 90, 620, b);
      else if (this.t.calm()) { b.node.visible = false; s.tween(t, 300, (v) => { settle(b); b.node.scale.multiplyScalar(Math.max(0.01, v)); }, outQuad); }
      else fling(s, t, 380 + b.luck * 260, b, from.clone().setY(from.y + b.luck * 0.2), (0.35 + b.luck * 0.75) * force, b.key === 'crumb' ? 1 : 0.8 + b.luck * 1.6);
    }
  }

  capture(s: Scene, beat: Beat, hero: Actor, victim: Actor, trace: Trace): number {
    if (this.t.calm()) return this.gentle(s, beat, hero, victim, trace);
    if (beat.piece === 'r') return this.toast(s, beat, hero, victim, trace);
    if (beat.piece === 'b') return this.sneeze(s, beat, hero, victim, trace);
    return this.knock(s, beat, hero, victim, trace);
  }

  private gentle(s: Scene, beat: Beat, hero: Actor, victim: Actor, trace: Trace) {
    const p = victim.root.position.clone();
    const from = at(beat.from), to = at(beat.to);
    const w = way(from, p);
    s.tween(0, 420, (v) => tip(victim.body, w.dx, w.dz, v * 0.5), inOut);
    s.tween(300, 260, (v) => victim.body.scale.setScalar(1 - v * 0.98), inQuad);
    s.call(560, () => { victim.visible = false; });
    this.burst(s, 420, trace, p);
    return this.travel(s, 520, hero, from, to) + 260;
  }

  /** The toaster does not go to the egg. It aims, and sends breakfast. */
  private toast(s: Scene, beat: Beat, hero: Actor, victim: Actor, trace: Trace) {
    const from = at(beat.from), to = at(beat.to), target = victim.root.position.clone();
    const w = way(from, target);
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
    this.rattle(s, 190, from, 0.3, [hero, victim]);
    s.tween(190, 560, (v) => { hero.heat = v; }, inQuad);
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
    this.kick(s, pop, 0.035);

    const slice = trace.bits.find((b) => b.key === `r${hero.side}:slice` && b !== undefined)!;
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
    // Consequence.
    const heart = target.clone().setY(0.42);
    s.call(go, () => { if (egg) victim.parts.egg!.visible = false; else victim.visible = false; });
    this.burst(s, go, trace, heart, 1, [slice]);
    fling(s, go, 640, slice, new Vector3(hit.x, 0.42, hit.z), 0.75, 1);
    slice.node.visible = false;
    if (egg) {
      // The cup is left with nothing to do. It rocks, considers, and falls over.
      s.tween(go, 420, (_, u) => { squash(victim.body, 1); tip(victim.body, w.dx, w.dz, 0.2 * (1 - u) + ring(1.5, 1.2)(u) * 0.55); }, linear);
      s.tween(go + 420, 170, (v) => tip(victim.body, w.dx, w.dz, 1.5 * v), inQuad);
      s.call(go + 590, () => { victim.visible = false; });
      const cup = trace.bits.filter((b) => b.key === 'shard').slice(5);
      for (const b of cup) { b.node.visible = false; fling(s, go + 580, 300, b, target.clone().add(new Vector3(w.dx * 0.25, 0.08, w.dz * 0.25)), 0.16, 0.6); }
    }
    this.flinch(s, go, target, victim.side, [hero, victim], 480);
    this.kick(s, go, 0.04);

    // Then it comes to collect, in no hurry.
    const start = go + 640;
    s.tween(start - 200, 200, (v) => { hero.spin.rotation.y = mix(aim, face, v); }, inOut);
    const land = this.travel(s, start, hero, from, to);
    s.call(land + 120, () => { s2!.visible = true; s2!.position.y = 0.2; });
    s.tween(land + 130, 230, (v) => { s2!.position.y = mix(0.2, PIVOT.slice - 0.02, v); }, outBack(2.4));
    return land + 420;
  }

  /** The shaker never touches anybody. It leans over, once, twice, and waits. */
  private sneeze(s: Scene, beat: Beat, hero: Actor, victim: Actor, trace: Trace) {
    const from = at(beat.from), to = at(beat.to), target = victim.root.position.clone();
    const w = way(from, target);
    const near = target.clone().addScaledVector(new Vector3(w.dx, 0, w.dz), -0.86);
    const come = w.dist > 1.5 ? this.travel(s, 0, hero, from, near) + 60 : (s.tween(0, 160, (v) => hero.root.position.lerpVectors(from, near, v), inOut), 200);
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
    const r = rng(beat.ply + 'pepper');
    for (let i = 0; i < 36; i++) {
      const b = this.bit('crumb', PEPPER);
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
      this.burst(s, splat, trace, trace.bits[1]!.pos.clone().setY(0.08), 0.42);
      s.tween(splat, 260, (_, u) => tip(vb, w.dx, w.dz, ring(1.5, 1)(u) * 0.3), linear);
      this.flinch(s, boom, target, victim.side, [hero, victim], 760);
      s.tween(splat + 130, 140, (v) => tip(vb, w.dx, w.dz, 1.5 * v), inQuad);
      s.call(splat + 270, () => { victim.visible = false; });
      const land = splat + 200;
      s.tween(land, 330, (v) => hero.root.position.lerpVectors(near, to, v), inOut);
      s.tween(land, 330, (_, u) => tip(hero.body, w.dx, w.dz, Math.sin(Math.PI * u) * 0.14), linear);
      s.tween(boom, 260, (_, u) => tip(hero.body, -w.dx, -w.dz, thereAndBack(u) * 0.22), linear);
      return land + 360;
    }
    s.call(boom, () => { victim.visible = false; });
    this.burst(s, boom, trace, heart, 1.15);
    this.kick(s, boom, 0.05);
    this.rattle(s, boom, target, 0.8, [hero, victim]);
    this.flinch(s, boom, target, victim.side, [hero, victim], 520);
    s.tween(boom, 320, (_, u) => tip(hero.body, -w.dx, -w.dz, thereAndBack(Math.sqrt(u)) * 0.34), linear);
    s.tween(boom + 420, 340, (v, u) => { hero.root.position.lerpVectors(near, to, v); tip(hero.body, w.dx, w.dz, Math.sin(Math.PI * u) * 0.14); }, inOut);
    return boom + 820;
  }

  /** Everybody else, until they get scenes of their own: come close, draw back, strike, stay. */
  private knock(s: Scene, beat: Beat, hero: Actor, victim: Actor, trace: Trace) {
    const from = at(beat.from), to = at(beat.to), target = victim.root.position.clone();
    const w = way(from, target);
    const near = target.clone().addScaledVector(new Vector3(w.dx, 0, w.dz), -0.72);
    const come = w.dist > 1.6 ? this.travel(s, 0, hero, from, near) : (s.tween(0, 140, (v) => hero.root.position.lerpVectors(from, near, v), inOut), 140);
    const v3 = new Vector3();
    s.tween(come + 40, 260, (v) => { tip(hero.body, -w.dx, -w.dz, 0.5 * v); hero.body.position.set(-w.dx * 0.16 * v, 0, -w.dz * 0.16 * v); }, outCubic);
    s.tween(come + 120, 200, (v) => tip(victim.body, w.dx, w.dz, 0.16 * v), outBack(2));
    const hit = come + 390;
    s.tween(hit - 80, 80, (v) => { tip(hero.body, w.dx, w.dz, mix(-0.5, 0.62, v)); hero.body.position.set(w.dx * mix(-0.16, 0.2, v), 0, w.dz * mix(-0.16, 0.2, v)); }, inCubic);
    s.tween(hit, 30, (v) => { squash(victim.body, 1 - 0.15 * v); if (victim.type === 'p') victim.parts.egg!.key = `p${victim.side}:cracked`; }, outQuad);
    const go = hit + 110;
    s.call(go, () => { victim.visible = false; });
    this.burst(s, go, trace, target.clone().setY(0.35));
    this.flinch(s, go, target, victim.side, [hero, victim], 460);
    this.rattle(s, go, target, 0.5, [hero, victim]);
    this.kick(s, go, 0.04);
    s.tween(go + 40, 300, (v) => { tip(hero.body, w.dx, w.dz, 0.62 * (1 - v)); hero.body.position.set(w.dx * 0.2 * (1 - v), 0, w.dz * 0.2 * (1 - v)); }, outBack(1.4));
    s.tween(go + 340, 260, (v, u) => { hero.root.position.copy(v3.lerpVectors(near, to, v)); hero.root.position.y = 0.12 * Math.sin(Math.PI * u); }, inOut);
    return go + 760;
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
    return att + 620;
  }
}
const IDENTITY = new Quaternion();
const MILK = new Color('#f7f2e6'), PEPPER = new Color('#1d1815');
