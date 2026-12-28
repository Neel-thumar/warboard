/** Bricks are solid: wherever they come to lie, none is inside another, in the floor or under the board. */
import { getTimeline, restoreGame, tellStory, type Beat, type Move } from '@chess/core';
import { Chess } from 'chess.js';
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { remains } from './heap';
import { PLATE, STUDS, type Part } from './parts';
import { FLOOR, TOYS, boxed, loose, spilt, type Ground, type Lying } from './yard';

const U = 1 / STUDS, SKIN = 0.008;
type Solid = Lying & { part: Part };
/** Whether a point (in the brick's own frame, squares) is inside its plastic, a hair below the surface. */
function inside(q: Part, p: Vector3) {
  const h = (q.h * PLATE * U) / 2 - SKIN, a = (q.a * U) / 2, b = (q.b * U) / 2;
  if (Math.abs(p.y) > h) return false;
  const u = p.y / (h + SKIN), side = Math.hypot(p.x, p.z);
  if (q.kind === 'box') return Math.abs(p.x) < a - SKIN && Math.abs(p.z) < b - SKIN;
  if (q.kind === 'slope') return Math.abs(p.x) < a - SKIN && Math.abs(p.z) < b - SKIN && u < -p.x / a;
  if (q.kind === 'cone') return side < a + (b - a) * (u + 1) / 2 - SKIN;
  if (q.kind === 'round') return side < a - SKIN;
  return side < a * Math.sqrt(Math.max(0, 1 - u * u)) - SKIN;
}
const N = 5;
function faults(all: Solid[]) {
  const out: string[] = [], back = all.map((s) => new Matrix4().compose(s.pos, s.quat, new Vector3(1, 1, 1)).invert()), p = new Vector3(), l = new Vector3();
  const size = all.map(({ part: q }) => Math.hypot(Math.max(q.a, q.b), q.h * PLATE, q.b) * U / 2);
  all.forEach((s, i) => {
    const near = all.map((_, j) => j).filter((j) => j !== i && all[j]!.pos.distanceTo(s.pos) < size[i]! + size[j]!), { part: q } = s, w = Math.max(q.a, q.b) * U;
    for (let x = 0; x <= N; x++) for (let y = 0; y <= N; y++) for (let z = 0; z <= N; z++) {
      p.set((x / N - 0.5) * w, (y / N - 0.5) * q.h * PLATE * U * 0.99, (z / N - 0.5) * w);
      if (!inside(q, p)) continue;
      p.applyQuaternion(s.quat).add(s.pos);
      if (p.y < FLOOR - 0.004) out.push(`${i} ${q.kind} is in the floor`);
      if (Math.max(Math.abs(p.x), Math.abs(p.z)) < 4.42) out.push(`${i} ${q.kind} is under the board`);
      for (const j of near) if (inside(all[j]!.part, l.copy(p).applyMatrix4(back[j]!))) out.push(`${i} ${q.kind} is in ${j} ${all[j]!.part.kind}`);
    }
  });
  return [...new Set(out)];
}
/** A game in which nearly everything is taken. */
function slaughter(seed: number): readonly Beat[] {
  const chess = new Chess(), moves: Move[] = [];
  while (moves.length < 160 && !chess.isGameOver()) {
    const all = chess.moves({ verbose: true }), takes = all.filter((m) => m.captured), from = takes.length ? takes : all;
    seed = (seed * 48271) % 2147483647;
    const m = from[(seed >> 4) % from.length]!;
    chess.move(m);
    moves.push({ from: m.from, to: m.to, ...(m.promotion && { promotion: m.promotion }) } as Move);
  }
  return tellStory(getTimeline(restoreGame(moves)!));
}
const BRICKS: Part[] = ([[4, 3], [4, 3], [3, 3], [4, 3], [3, 3], [4, 3], [2, 3], [2, 3], [6, 1], [4, 1], [2, 3], [3, 3], [6, 1]] as const)
  .map(([a, h]) => ({ kind: 'box' as const, a, b: 2, h, x: 0, y: 0, z: 0, tone: 0 as const, studs: true }));
const with_ = (at: Lying[], from = 0) => at.map((o, i) => ({ ...o, part: BRICKS[i]! })).slice(from);

describe.each(['wide', 'tall'] as const)('on a %s floor', (ground: Ground) => {
  it.each([[11, false], [77, true], [4242, false], [90, true]] as const)('nothing lies inside anything else (game %i, turned: %s)', (seed, flipped) => {
    const beats = slaughter(seed), heaps = remains(beats, ground, flipped);
    expect(heaps.length).toBeGreaterThan(12);
    const lying = heaps.flatMap((h) => h.bits.slice(1)), tower = with_(loose(BRICKS.slice(0, 7), ground, flipped, 0, `${seed}`)), spill = with_(spilt(BRICKS, ground, flipped, `${seed}`));
    expect(faults([...lying, ...tower, ...spill])).toEqual([]);
  });
  it('going back and on again leaves the same heap', () => {
    const beats = slaughter(5), see = (n: number) => remains(beats.slice(0, n), ground, false).map((h) => h.bits.map((b) => [...b.pos.toArray(), ...b.quat.toArray()]));
    const all = see(beats.length), half = see(20);
    remains(slaughter(6), ground, false)[0]!.bits[1]!.pos.set(9, 9, 9);
    expect(see(20)).toEqual(half);
    expect(see(beats.length)).toEqual(all);
    expect(all.slice(0, half.length)).toEqual(half);
  });
  it.each([false, true])('the box holds what is in it (turned: %s)', (flipped) => {
    const all = with_(boxed(BRICKS, ground, flipped)), [x, z] = TOYS[ground].box, k = flipped ? -1 : 1;
    expect(faults(all)).toEqual([]);
    for (const b of all) {
      expect(Math.hypot(b.pos.x - x * k, b.pos.z - z * k)).toBeLessThan(1.4);
      expect(b.pos.y - FLOOR).toBeLessThan(1);
    }
  });
});
