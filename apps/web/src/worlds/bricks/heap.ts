/** What is left of the fallen. The same game always leaves the same bricks in the same places. */
import { Euler, Quaternion, Vector3 } from 'three';
import type { Beat, Color } from '@chess/core';
import { rng } from '../kit/timeline';
import type { Bit } from './cast';
import { BUILD, PLATE, type Part } from './parts';
import { U } from './shapes';

/** The floor, seen from the top of the board's plates. */
export const FLOOR = -0.27;
/** Beside the board on wide screens; behind it on tall ones, where there is nothing beside it. */
export type Ground = 'wide' | 'tall';
/** The heaps belong to whoever took: White's on White's right, Black's on the other side; both in the far half, where the picture is widest. */
export const spot = (taker: Color, ground: Ground, flipped: boolean) => {
  const k = taker === 'w' ? 1 : -1;
  if (ground === 'wide') return new Vector3(6.05 * k, 0, flipped ? 1.5 : -1.5);
  return new Vector3(2.75 * k, 0, 6.35 * (flipped ? 1 : -1));
};
export type Remains = { bits: Bit[]; ply: number; taker: Color };

const CELL = 0.09, HALF = 24;
class Field {
  private readonly h = new Float32Array((HALF * 2) ** 2);
  constructor(readonly c: Vector3) {}
  private each(x: number, z: number, r: number, f: (i: number) => void) {
    const cx = (x - this.c.x) / CELL + HALF, cz = (z - this.c.z) / CELL + HALF, k = r / CELL;
    for (let a = Math.max(0, Math.floor(cx - k)); a <= Math.min(HALF * 2 - 1, cx + k); a++)
      for (let b = Math.max(0, Math.floor(cz - k)); b <= Math.min(HALF * 2 - 1, cz + k); b++)
        if ((a + 0.5 - cx) ** 2 + (b + 0.5 - cz) ** 2 <= k * k) f(b * HALF * 2 + a);
  }
  under(x: number, z: number, r: number) { let y = 0; this.each(x, z, r, (i) => { y = Math.max(y, this.h[i]!); }); return y; }
  put(x: number, z: number, r: number, y: number) { this.each(x, z, r, (i) => { this.h[i] = Math.max(this.h[i]!, y); }); }
}

/** How a brick comes to lie: its turn, half its height then, and how much room it takes. */
function lie(q: Part, r: () => number) {
  const h = (q.h * PLATE * U) / 2, a = (Math.max(q.a, q.kind === 'cone' ? q.b : 0) * U) / 2, b = (q.b * U) / 2, spin = r() * Math.PI * 2;
  const e = new Euler(0, spin, 0, 'YXZ');
  if (q.kind === 'box' || q.kind === 'slope') {
    const side = r();
    if (side < 0.55 || q.kind === 'slope') return { e, half: h, room: Math.hypot(a, b) * 0.85 };
    e.x = Math.PI / 2;
    return { e, half: b, room: Math.hypot(a, h) * 0.85 };
  }
  if (q.kind === 'ball') { e.x = 2.2 + r(); return { e, half: Math.min(h, a) * 0.97, room: a * 0.8 }; }
  // Flat ones lie flat; tall ones often on their side, as a cone does.
  if (h < a * 0.6 || r() < 0.3) { if (r() < 0.4) e.x = Math.PI; return { e, half: h, room: a * 0.95 }; }
  e.x = Math.PI / 2 - (q.kind === 'cone' ? Math.atan((a - b) / (2 * h)) : 0);
  return { e, half: (a + (q.kind === 'cone' ? b : a)) / 2, room: Math.max(h, a) * 0.9 };
}

export function remains(past: readonly Beat[], ground: Ground, flipped: boolean): Remains[] {
  const out: Remains[] = [];
  const field: Partial<Record<Color, Field>> = {}, tower = { w: 0, b: 0 }, count = { w: 0, b: 0 };
  past.forEach((beat, i) => {
    const victim = beat.capture;
    if (!victim) return;
    const taker = beat.color, c = spot(taker, ground, flipped), f = (field[taker] ??= new Field(c)), r = rng(`${i}${victim.id}`);
    // The column of plates: one for every piece taken. It is what both players see growing.
    const flip = ground === 'tall' && flipped ? -1 : 1, foot = c.clone().add(ground === 'wide' ? new Vector3((taker === 'w' ? -1 : 1) * 0.15, 0, flipped ? 2.1 : -2.1) : new Vector3((taker === 'w' ? 1 : -1) * -1.5 , 0, -0.1 * flip));
    const parts = BUILD[victim.type], n = count[taker]++;
    const reach = 0.55 + 0.14 * Math.sqrt(n * 8);
    const bits = parts.map((part, k): Bit => {
      const color = victim.id[0] as Color, h = part.h * PLATE * U;
      if (k === 0) {
        const y = tower[taker];
        tower[taker] += h;
        return { part, color, visible: true, scale: 1, pos: new Vector3(foot.x + (r() - 0.5) * 0.035, FLOOR + y + h / 2, foot.z + (r() - 0.5) * 0.035), quat: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), r() * 6) };
      }
      const how = lie(part, r);
      let best = { x: c.x, z: c.z, y: 9, cost: 9e9 };
      for (let t = 0; t < 14; t++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * reach;
        const x = c.x + Math.cos(a) * d * (ground === 'wide' ? 0.85 : 1.15), z = c.z + Math.sin(a) * d * (ground === 'wide' ? 1.35 : 0.62);
        const y = f.under(x, z, how.room * 0.8), cost = y * 1.25 + Math.hypot(x - c.x, z - c.z) * 0.22;
        if (cost < best.cost) best = { x, z, y, cost };
      }
      const sink = best.y > 0.02 ? 0.82 : 1;
      f.put(best.x, best.z, how.room * 0.72, best.y * sink + how.half * 2);
      // What lies on something lies a little askew.
      if (best.y > 0.02) { how.e.x += (r() - 0.5) * 0.55; how.e.z += (r() - 0.5) * 0.55; }
      return { part, color, visible: true, scale: 1, pos: new Vector3(best.x, FLOOR + best.y * sink + how.half, best.z), quat: new Quaternion().setFromEuler(how.e) };
    });
    out.push({ bits, ply: i, taker });
  });
  return out;
}
