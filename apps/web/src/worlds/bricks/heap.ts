/** What is left of the fallen. The same game always leaves the same bricks in the same places. */
import { Quaternion, Vector3 } from 'three';
import type { Beat, Color } from '@chess/core';
import { rng } from '../kit/timeline';
import type { Bit } from './cast';
import { lay } from './lay';
import { BUILD, PLATE, STUDS } from './parts';
import { FLOOR, foot, heapYard, spot, type Ground } from './yard';

export type Remains = { bits: Bit[]; ply: number; taker: Color };
const UP = new Vector3(0, 1, 0);

/** Everything laid down so far, so that a new capture only has to find places for its own bricks. */
type Kept = { yard: Record<Color, ReturnType<typeof heapYard>>; list: { key: string; one: Remains; had: number; tower: number }[] };
const kept = new Map<string, Kept>();
/** Bricks move about while they fall; what is kept must not. */
const copy = (o: Remains): Remains => ({ ...o, bits: o.bits.map((b) => ({ ...b, pos: b.pos.clone(), quat: b.quat.clone() })) });

export function remains(past: readonly Beat[], ground: Ground, flipped: boolean): Remains[] {
  const name = `${ground}${flipped}`;
  let k = kept.get(name);
  if (!k) kept.set(name, (k = { yard: { w: heapYard('w', ground, flipped), b: heapYard('b', ground, flipped) }, list: [] }));
  const { yard, list } = k, taken = past.flatMap((beat, ply) => (beat.capture ? [{ beat, ply, victim: beat.capture, key: `${ply}${beat.capture.id}${beat.capture.type}${beat.color}` }] : []));
  let same = 0;
  while (same < list.length && list[same]!.key === taken[same]?.key) same++;
  // Another game, or a step back: what came after is lifted off again.
  while (list.length > same) { const { one, had } = list.pop()!; yard[one.taker].there.length = had; }
  for (const { beat, ply, victim, key } of taken.slice(same)) {
    const taker = beat.color, before = list.filter((o) => o.one.taker === taker), base = before.at(-1)?.tower ?? 0, had = yard[taker].there.length;
    const c = spot(taker, ground, flipped), f = foot(taker, ground, flipped), r = rng(`${ply}${victim.id}`), color = victim.id[0] as Color;
    const { zone, there } = yard[taker], reach = 0.55 + 0.14 * Math.sqrt(before.length * 8), [sx, sz] = ground === 'wide' ? [0.85, 1.2] : [1.15, 0.7];
    const plate = (BUILD[victim.type][0]!.h * PLATE) / STUDS;
    const bits = BUILD[victim.type].map((part, i): Bit => {
      const bit = { part, color, visible: true, scale: 1 };
      // The column of plates: one for every piece taken. It is what both players see growing.
      if (i === 0) return { ...bit, pos: new Vector3(f.x + (r() - 0.5) * 0.035, FLOOR + base + plate / 2, f.z + (r() - 0.5) * 0.035), quat: new Quaternion().setFromAxisAngle(UP, r() * 6) };
      const at = lay(part, there, {
        r, zone, tries: 16,
        aim: (n) => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (reach + n * 0.03); return [c.x + Math.cos(a) * d * sx, c.z + Math.sin(a) * d * sz]; },
        cost: (x, z) => Math.hypot(x - c.x, z - c.z) * 0.22,
      });
      at.pos.y += FLOOR;
      return { ...bit, ...at };
    });
    list.push({ key, one: { bits, ply, taker }, had, tower: base + plate });
  }
  return list.map((o) => copy(o.one));
}
