/**
 * Everything the pieces do. A piece is a stack: its bricks are held together only by their knobs, so in every movement the upper
 * ones come a little later than the lower ones, gaps open and close again with a click. That is the whole style of this world.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Beat, Color, PieceSymbol } from '@chess/core';
import { clamp, inOut, inQuad, linear, mix, outCubic, outQuad, rng, type Scene } from '../kit/timeline';
import { at } from '../kit/stage3d';
import type { Actor, Bit } from './cast';
import { toss } from './flight';
import { BUILD as PARTS, PLATE } from './parts';
import { U } from './shapes';

export type Troupe = {
  actors: Map<string, Actor>;
  /** Bricks that belong to a scene, not to the pile. */
  loose: Bit[];
  calm(): boolean;
  kick(x: number, y: number, z: number): void;
};
const w = new Vector3();
const TAU = Math.PI * 2;

/** How late a brick is, by its height: 0 at the foot, 1 at the top. */
const heights = new Map<PieceSymbol, number[]>();
export const heightOf = (a: Actor) => {
  let h = heights.get(a.type);
  if (!h) { const top = Math.max(...a.parts.map((q) => q.y)); heights.set(a.type, (h = a.parts.map((q) => q.y / top))); }
  return h;
};
/** A shift in the room, as the piece itself sees it. */
const inside = (a: Actor, x: number, z: number, out: Vector3) => {
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  out.x = x * c - z * s; out.z = x * s + z * c;
};

type Style = { high: number; lag: number; dur(d: number): number; ease: (u: number) => number; spin?: number; rock?: number; nod?: number; rumble?: number };
const STYLE: Record<PieceSymbol, Style> = {
  p: { high: 0.4, lag: 0.4, dur: (d) => 330 + 55 * d, ease: inOut },
  n: { high: 1.35, lag: 0.3, dur: (d) => 470 + 30 * d, ease: (u) => mix(u, inOut(u), 0.5), nod: 0.42 },
  b: { high: 0.3, lag: 0.55, dur: (d) => 380 + 48 * d, ease: inOut, spin: TAU },
  r: { high: 0.1, lag: 0.6, dur: (d) => 340 + 52 * d, ease: inOut, rumble: 0.02 },
  q: { high: 0.42, lag: 0.75, dur: (d) => 430 + 48 * d, ease: inOut, spin: TAU },
  k: { high: 0.2, lag: 0.3, dur: (d) => 540 + 40 * d, ease: inOut, rock: 0.09 },
};

/** From here to there in the manner of its kind. Returns when the last brick has clicked. */
export function travel(s: Scene, t: number, a: Actor, from: Vector3, to: Vector3, over: Partial<Style> = {}): number {
  const y = { ...STYLE[a.type], ...over }, late = heightOf(a), d = Math.hypot(to.x - from.x, to.z - from.z), dur = Math.min(860, y.dur(d));
  const pos = (u: number, out: Vector3) => {
    const e = y.ease(clamp(u));
    out.lerpVectors(from, to, e);
    const arc = Math.sin(Math.PI * clamp(u));
    out.y = mix(from.y, to.y, e) + y.high * (arc > 0 ? arc ** 0.8 : 0) + (y.rumble && u > 0 && u < 1 ? y.rumble * Math.abs(Math.sin(e * d * 5 * Math.PI)) : 0);
    return out;
  };
  const lead = new Vector3(), own = new Vector3(), span = 1 + y.lag, dir = Math.atan2(to.x - from.x, to.z - from.z);
  s.call(t, () => { a.open = true; });
  s.tween(t, dur, (_, u) => {
    const x = u * span;
    pos(x, lead);
    a.pos.copy(lead);
    const wave = Math.sin(Math.PI * clamp(x));
    if (y.rock) { a.lean.x = Math.cos(dir) * y.rock * Math.sin(clamp(x) * TAU); a.lean.z = Math.sin(dir) * y.rock * Math.sin(clamp(x) * TAU); }
    if (y.nod) { const n = y.nod * Math.sin(clamp(x) * TAU) * -1; a.lean.x = Math.sin(dir) * -n; a.lean.z = Math.cos(dir) * -n; }
    let least = 0;
    a.joints.forEach((j, i) => {
      const k = late[i]!, v = x - y.lag * k;
      pos(v, own);
      inside(a, own.x - lead.x, own.z - lead.z, j.p);
      j.p.x *= 0.5; j.p.z *= 0.5;
      // A brick can be lifted off the one below, but never pushed into it.
      least = Math.max(least, own.y - lead.y);
      j.p.y = Math.max(0, own.y - lead.y) + wave * 0.022 * k * a.parts.length * 0.35;
      if (y.spin) j.turn = y.spin * (inOut(clamp(v)) - (clamp(v) >= 1 ? 1 : 0));
    });
    if (u >= 1) { a.pos.copy(to); a.lean.x = a.lean.z = 0; a.close(); }
  }, linear);
  return click(s, t + dur, a, 0.7 + y.high * 0.35);
}

/** The stack has landed: a small jump runs up through it and every joint closes again. */
export function click(s: Scene, t: number, a: Actor, power = 1): number {
  const late = heightOf(a), dur = 190;
  s.tween(t, dur, (_, u) => {
    a.open = u < 1;
    a.joints.forEach((j, i) => { const v = clamp(u * 1.6 - late[i]! * 0.6); j.p.y = 0.05 * power * late[i]! * Math.sin(Math.PI * v) * (1 - v * 0.4); });
    if (u >= 1) a.close();
  }, linear);
  return t + dur * 0.55;
}

/** A shock through the board: everybody hops, the nearest first. */
export function shock(s: Scene, t: number, actors: Iterable<Actor>, centre: Vector3, not: Actor[], power = 1) {
  for (const a of actors) {
    if (!a.visible || not.includes(a)) continue;
    const d = Math.hypot(a.pos.x - centre.x, a.pos.z - centre.z), late = heightOf(a), t0 = t + d * 46, h = (0.2 * power) / (1 + d * 0.28);
    s.tween(t0, 330, (_, u) => {
      a.open = u < 1;
      a.pos.y = h * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.5)));
      a.joints.forEach((j, i) => { const v = clamp(u * 1.35 - late[i]! * 0.35); j.p.y = h * 0.5 * late[i]! * Math.sin(Math.PI * v); });
      if (u >= 1) { a.pos.y = 0; a.close(); }
    }, linear);
  }
}

type Fall = { dir: Vector3; power: number; order?: 'all' | 'top'; gap?: number; high?: number; lift?: boolean };
/** The victim comes apart into its own bricks, and each finds its place on the pile. */
export function burst(s: Scene, t: number, victim: Actor, bits: Bit[], how: Fall, calm: boolean): number {
  const n = bits.length, late = heightOf(victim), r = rng(victim.id + victim.square), order = victim.parts.map((_, i) => i);
  if (how.order === 'top') order.sort((a, b) => victim.parts[b]!.y - victim.parts[a]!.y);
  let end = t;
  s.call(t, () => { victim.open = true; });
  order.forEach((i, rank) => {
    const bit = bits[i]!, t0 = t + rank * (how.gap ?? 0), luck = r();
    victim.close();
    const from = victim.brickAt(i, new Matrix4()).clone();
    s.call(t0, () => { victim.joints[i]!.on = false; bit.visible = true; if (rank === n - 1) victim.visible = false; });
    if (calm) {
      // No flying: it is gone here and lies there.
      const p = bit.pos.clone(), q = bit.quat.clone(), a = new Vector3().setFromMatrixPosition(from);
      s.tween(t0, 420, (_, u) => {
        const here = u < 0.5;
        bit.pos.copy(here ? a : p); if (here) bit.pos.y -= 0.12 * u; bit.quat.copy(q);
        bit.scale = here ? 1 - u * 2 : u * 2 - 1;
        if (u >= 1) { bit.pos.copy(p); bit.scale = 1; }
      }, linear);
      end = Math.max(end, t0 + 420);
      return;
    }
    // First out, the way the blow went; then down in arcs.
    const out = new Vector3().setFromMatrixPosition(from), a = r() * TAU, k = how.power * (0.35 + 0.65 * late[i]!);
    if (how.lift) {
      const q0 = new Quaternion().setFromRotationMatrix(from), up = out.clone().add(new Vector3(Math.cos(a) * 0.5, 0.75 + r() * 0.35, Math.sin(a) * 0.5)), q = new Quaternion();
      s.tween(t0, 260, (v) => { bit.pos.lerpVectors(out, up, v); bit.quat.copy(q0).premultiply(q.setFromAxisAngle(w.set(0, 1, 0), v * 3)); bit.scale = 1; }, outCubic);
      const m1 = new Matrix4().compose(up, q0.clone().premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 3)), new Vector3(1, 1, 1));
      end = Math.max(end, toss(s, t0 + 260, bit, m1, { luck, high: 0.25, spin: 1 }));
      return;
    }
    from.setPosition(out.x + how.dir.x * 0.12 * k + Math.cos(a) * 0.05, out.y, out.z + how.dir.z * 0.12 * k + Math.sin(a) * 0.05);
    end = Math.max(end, toss(s, t0 + 16, bit, from, { luck, high: (how.high ?? 0.5) * (0.5 + 0.9 * late[i]!) * (0.6 + 0.8 * r()), spin: 1 + k, side: (r() - 0.5) * 2.6 * how.power }));
  });
  return end;
}

export type Capture = { s: Scene; hero: Actor; victim: Actor; bits: Bit[]; beat: Beat; stage: Troupe };
/** Returns when the deed is done; the last bricks may still roll. */
export function capture({ s, hero, victim, bits, beat, stage }: Capture): number {
  const from = at(beat.from), to = at(beat.to), prey = at(beat.capture!.square), calm = stage.calm();
  const dir = prey.clone().sub(from).setY(0).normalize(), d = from.distanceTo(prey);
  const others = [hero, victim];
  const hit = (t: number, power: number) => {
    if (!calm) s.effect(t, () => stage.kick(dir.x * 0.05 * power, -0.07 * power, dir.z * 0.05 * power));
    shock(s, t + 10, stage.actors.values(), prey, others, 0.55 * power);
  };
  if (beat.capture!.enPassant) {
    // It walks past, and only the click with which it lands knocks the other one over.
    const t = travel(s, 0, hero, from, to, { high: 0.55 });
    hit(t - 60, 0.7);
    return Math.max(t, burst(s, t - 40, victim, bits, { dir: prey.clone().sub(to).normalize(), power: 1, order: 'top', gap: 45 }, calm) - 420);
  }
  const near = to.clone().addScaledVector(dir, -Math.min(d * 0.6, 0.86));
  switch (hero.type) {
    case 'n': {
      // Straight up, over everybody's head, and down on top.
      const t = travel(s, 0, hero, from, to, { high: 2.5, dur: () => 720, nod: 0.62, ease: (u) => u * u * (3 - 2 * u) }), at0 = t - 200;
      hit(at0, 1.5);
      return Math.max(t, burst(s, at0, victim, bits, { dir, power: 1.5, high: 1.15 }, calm) - 520);
    }
    case 'r': {
      // It needs no arc, only a run-up.
      const back = from.clone().addScaledVector(dir, -0.22);
      const t1 = travel(s, 0, hero, from, back, { high: 0, dur: () => 190, rumble: 0 });
      const run = 250 + d * 42, t2 = t1 + run;
      travel(s, t1, hero, back, to, { high: 0.02, lag: 0.35, dur: () => run, ease: (u) => u ** 2.1, rumble: 0.02 });
      hit(t2 - 90, 1.7);
      return Math.max(t2 + 120, burst(s, t2 - 95, victim, bits, { dir, power: 2.2, high: 0.45 }, calm) - 480);
    }
    case 'b': {
      // One clean cut: the upper half slides off, looks surprised, and falls.
      const t1 = travel(s, 0, hero, from, near), late = heightOf(victim), side = new Vector3(-dir.z, 0, dir.x).multiplyScalar((beat.ply % 2 ? 1 : -1) * 0.34);
      const t2 = travel(s, t1 + 40, hero, near, to, { high: 0.05, dur: () => 230, spin: TAU * 1.5, ease: outQuad });
      s.tween(t1 + 110, 330, (v) => {
        victim.open = true;
        victim.joints.forEach((j, i) => { if (late[i]! > 0.42) { inside(victim, side.x * v, side.z * v, j.p); j.p.y = -0.02 * v; j.roll = 0.16 * v * Math.sign(side.z || 1); } });
      }, outCubic);
      hit(t1 + 430, 0.8);
      const top = burst(s, t1 + 430, victim, bits, { dir: side.clone().normalize(), power: 0.8, order: 'top', gap: 26, high: 0.35 }, calm);
      return Math.max(t2, top - 520);
    }
    case 'q': {
      // She does not touch anybody. She turns, and the other one comes undone.
      const t1 = travel(s, 0, hero, from, near), n = victim.parts.length, gap = Math.min(70, 620 / n);
      const late = heightOf(hero);
      s.tween(t1, 520 + n * gap * 0.5, (_, u) => { hero.open = u < 1; hero.joints.forEach((j, i) => { j.turn = TAU * 2 * inOut(u) * (i % 2 ? 1 : -1); j.p.y = 0.07 * late[i]! * Math.sin(Math.PI * u); }); if (u >= 1) hero.close(); }, linear);
      const end = burst(s, t1 + 130, victim, bits, { dir, power: 1, order: 'top', gap, lift: true }, calm);
      const t2 = travel(s, t1 + 230 + n * gap, hero, near, to, { dur: () => 320, spin: 0, high: 0.16 });
      return Math.max(t2, end - 560);
    }
    case 'k': {
      // Two polite knocks. At the second, manners are over.
      const t1 = travel(s, 0, hero, from, near);
      let t = t1;
      for (const k of [0.55, 1]) {
        s.tween(t, 200, (_, u) => { const v = Math.sin(Math.PI * u); hero.lean.x = dir.x * 0.3 * v * k; hero.lean.z = dir.z * 0.3 * v * k; }, linear);
        const t0 = t + 100;
        s.tween(t0, 180, (_, u) => { victim.open = true; const v = Math.sin(TAU * 2 * u) * (1 - u) * 0.07 * k; victim.lean.x = dir.x * v; victim.lean.z = dir.z * v; if (u >= 1) victim.lean.x = victim.lean.z = 0; }, linear);
        t += 260;
      }
      hit(t - 60, 0.7);
      const end = burst(s, t - 60, victim, bits, { dir, power: 0.6, order: 'top', gap: 40, high: 0.3 }, calm);
      const t2 = travel(s, t + 60 + bits.length * 28, hero, near, to, { dur: () => 360 });
      return Math.max(t2, end - 560);
    }
    default: {
      // Small, brave, head first.
      const t1 = travel(s, 0, hero, from, near, { dur: () => 300, high: 0.3 });
      s.tween(t1, 230, (_, u) => { const v = u < 0.45 ? -inQuad(u / 0.45) * 0.35 : -0.35 + 0.95 * outCubic(clamp((u - 0.45) / 0.3)); const k = u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1; hero.lean.x = dir.x * v * k; hero.lean.z = dir.z * v * k; }, linear);
      hit(t1 + 150, 0.9);
      const end = burst(s, t1 + 150, victim, bits, { dir, power: 1.1, high: 0.6 }, calm);
      const t2 = travel(s, t1 + 240, hero, near, to, { dur: () => 250, high: 0.28 });
      return Math.max(t2, end - 560);
    }
  }
}

/** King and rook change places: he walks, and the rook, who cannot jump, jumps. */
export function castle(s: Scene, king: Actor, rook: Actor, beat: Beat): number {
  const c = beat.castle!, a = travel(s, 0, king, at(beat.from), at(beat.to));
  return Math.max(a, travel(s, 170, rook, at(c.from), at(c.to), { high: 2.3, dur: () => 620, lag: 0.45, rumble: 0 }));
}

/** The pawn opens like a box, and what it always wanted to be is built on the same spot, brick by brick, from below. */
export function promote(s: Scene, t: number, a: Actor, type: PieceSymbol, sources: Vector3[], calm: boolean, stage: Troupe): number {
  const old = a.parts.length, r = rng(a.id + type), here = a.pos;
  s.call(t, () => { a.open = true; });
  s.tween(t, 420, (v, u) => a.joints.forEach((j, i) => {
    const k = i / Math.max(1, old - 1);
    j.p.y = v * (0.35 + 1.5 * k); j.turn = v * 5 * (i % 2 ? 1 : -1); j.scale = u < 0.72 ? 1 : Math.max(0, 1 - (u - 0.72) / 0.28);
  }), outCubic);
  const t1 = t + 430;
  s.call(t1, () => { a.dress(type); a.yaw = a.facing; a.open = true; for (const j of a.joints) j.on = false; });
  // `dress` runs only later; what will be built is known now.
  const parts = PARTS[type], n = parts.length, gap = Math.min(120, 1900 / n), fly = calm ? 200 : 460;
  let t2 = t1;
  parts.forEach((q, i) => {
    const t0 = t1 + i * gap, src = sources[i % sources.length]!, turn = (r() - 0.5) * 9, tip = (r() - 0.5) * 7, off = new Vector3(), high = 1.5 + r() * 1.1;
    s.tween(t0, fly, (_, u) => {
      const j = a.joints[i];
      if (!j || a.type !== type) return;
      j.on = true;
      if (calm) { j.p.set(0, 0.5 * (1 - u), 0); j.scale = u; } else {
        inside(a, src.x + (r2(i) - 0.5) - here.x, src.z + (r2(i + 9) - 0.5) - here.z, off);
        const e = u < 0.82 ? inOut(u / 0.82) : 1, y = q.y * PLATE * U;
        // It arrives above its place and is pressed down from there.
        j.p.set(off.x * (1 - e), (1 - e) * -y + Math.sin(Math.PI * Math.min(1, u / 0.82) * 0.86) * high * (1 - e * 0.55) + (u < 0.82 ? 0.2 * e : 0.2 * (1 - inQuad((u - 0.82) / 0.18))), off.z * (1 - e));
        j.turn = turn * (1 - e); j.roll = tip * (1 - e); j.scale = Math.min(1, u * 6);
      }
      if (u >= 1) { j.p.set(0, 0, 0); j.turn = j.roll = 0; j.scale = 1; }
    }, linear);
    // Each click presses the ones below a little.
    t2 = t0 + fly;
  });
  s.call(t2 + 1, () => a.close());
  if (!calm) s.effect(t2 - 20, () => stage.kick(0, -0.06, 0));
  shock(s, t2, stage.actors.values(), at(a.square).copy(here), [a], 0.8);
  return click(s, t2 + 5, a, 1.6);
}
const r2 = (i: number) => (Math.sin(i * 91.7) * 43758.5) % 1;

/** Something points at the king: his cross jumps off, turns over, and he catches it just in time. */
export function alarm(s: Scene, t: number, king: Actor, by: Vector3): number {
  const n = king.parts.length, away = king.pos.clone().sub(by).setY(0).normalize();
  s.call(t, () => { king.open = true; });
  s.tween(t, 560, (_, u) => {
    const j = Math.sin(TAU * 5 * u) * (1 - u) * 0.05;
    king.lean.x = away.x * (0.13 * Math.sin(Math.PI * Math.min(1, u * 1.4)) + j); king.lean.z = away.z * (0.13 * Math.sin(Math.PI * Math.min(1, u * 1.4)) + j);
    king.joints.forEach((q, i) => {
      if (i >= n - 2) { const v = clamp((u - 0.08) / 0.8); q.p.y = 0.62 * Math.sin(Math.PI * v); q.turn = TAU * outQuad(v); }
      else q.p.y = 0.02 * (i / n) * Math.abs(Math.sin(TAU * 4 * u)) * (1 - u);
    });
    if (u >= 1) { king.lean.x = king.lean.z = 0; loosen(king); }
  }, linear);
  return t + 560;
}
/** While he is in check nothing on him sits quite as it should. */
export function loosen(king: Actor) {
  king.close();
  king.open = true;
  const n = king.parts.length;
  king.joints.forEach((q, i) => { q.p.y = i >= n - 2 ? 0.075 : 0; if (i >= n - 2) { q.turn = 0.5; q.pitch = 0.07; } });
}

/** They are built where they stand: bricks rain down, file by file, and every one finds its place. */
export function arrive(s: Scene, actors: Iterable<Actor>, calm: boolean) {
  for (const a of actors) {
    const late = heightOf(a), r = rng(a.id), wave = Math.abs(a.pos.x) * 95 + (Math.abs(a.pos.z) < 3 ? 420 : 0) + (a.color === 'b' ? 130 : 0);
    a.open = true;
    for (const j of a.joints) j.on = false;
    a.parts.forEach((_, i) => {
      const t0 = wave + late[i]! * 620 + r() * 90, high = calm ? 0.35 : 3.4 + r() * 2, turn = calm ? 0 : (r() - 0.5) * 7, dx = calm ? 0 : (r() - 0.5) * 1.1, dz = calm ? 0 : (r() - 0.5) * 1.1;
      s.tween(t0, calm ? 260 : 430, (_, u) => {
        const j = a.joints[i]!, f = 1 - inQuad(Math.min(1, u / 0.72)), b = u > 0.72 ? 0.09 * Math.sin((Math.PI * (u - 0.72)) / 0.28) : 0;
        j.on = true;
        j.p.set(dx * (1 - outQuad(u)), high * f + b * (0.3 + late[i]!), dz * (1 - outQuad(u)));
        j.turn = turn * (1 - outCubic(Math.min(1, u / 0.8)));
        j.scale = calm ? u : Math.min(1, u * 8);
        if (u >= 1) { j.p.set(0, 0, 0); j.turn = 0; j.scale = 1; }
      }, linear);
    });
  }
  s.call(s.end + 1, () => { for (const a of actors) a.close(); });
}

/** Silent signs: the king of that side does them. */
export function sign(s: Scene, king: Actor, gesture: string, foe: Color) {
  const n = king.parts.length, z = foe === 'b' ? -1 : 1;
  s.call(0, () => { king.open = true; });
  if (gesture === 'gasp') s.tween(0, 620, (_, u) => { king.joints.forEach((j, i) => { j.p.y = (i / n) * 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.2)) * (1 - 0.3 * u); }); }, linear);
  else if (gesture === 'laugh') s.tween(0, 900, (_, u) => king.joints.forEach((j, i) => { j.p.y = Math.abs(Math.sin(TAU * 3 * u + i * 0.25)) * 0.06 * (i / n) * (1 - u) * 3; }), linear);
  else if (gesture === 'salute') s.tween(0, 760, (_, u) => king.joints.forEach((j, i) => { if (i >= n - 2) { j.p.y = 0.45 * Math.sin(Math.PI * u); j.turn = TAU * inOut(u); } }), linear);
  else s.tween(0, 720, (_, u) => { king.lean.z = z * 0.3 * Math.sin(Math.PI * u); }, linear);
  s.call(s.end + 1, () => { king.lean.x = king.lean.z = 0; king.close(); });
}
