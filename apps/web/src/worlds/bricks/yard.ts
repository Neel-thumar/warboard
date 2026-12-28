/** The floor around the board, shared out: what lies in one part never reaches into another. All of it without a DOM, so it can be tested. */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Color } from '@chess/core';
import { rng } from '../kit/timeline';
import { disc, lay, plot, type Print, type Zone } from './lay';
import { PLATE, STUDS, type Part } from './parts';

/** The floor, seen from the top of the board's plates. */
export const FLOOR = -0.27;
/** Heaps beside the board on wide screens; behind it on tall ones, where there is nothing beside it. */
export type Ground = 'wide' | 'tall';
export type Lying = { pos: Vector3; quat: Quaternion };
const U = 1 / STUDS;
const turned = (o: Zone, on: boolean): Zone => (on ? { x0: -o.x1, x1: -o.x0, z0: -o.z1, z1: -o.z0 } : o);
const zone = (x0: number, x1: number, z0: number, z1: number): Zone => ({ x0, x1, z0, z1 });

/** Places of the toys, for the player who sits at the front. For the other one everything is turned by half a circle. */
export const TOYS = {
  wide: { box: [8.9, -4.4], stack: [-6.25, 1.35], snail: [5.75, 1.9], booklet: [-10.2, -0.9], spill: zone(4.75, 7.7, -7, -3) },
  tall: { box: [7.4, -8.6], stack: [0.1, -8.9], snail: [-3.6, -8.4], booklet: [7.4, 1.5], spill: zone(1.9, 5.95, -10.6, -7.75) },
} as const;
/** The tower with its loose bricks. */
const around = ([x, z]: readonly [number, number]) => zone(x - 2, x + 0.75, z - 1.2, z + 1.5);

// ----- the captured -----
const side = (c: Color) => (c === 'w' ? 1 : -1);
/** The heaps belong to whoever took: White's on White's right, Black's on the other side; both in the far half, where the picture is widest. */
export const spot = (taker: Color, ground: Ground, flipped: boolean) => {
  const far = flipped ? 1 : -1;
  return ground === 'wide' ? new Vector3(6.05 * side(taker), 0, 1.5 * far) : new Vector3(3.2 * side(taker), 0, 6.2 * far);
};
/** Its column of plates. */
export const foot = (taker: Color, ground: Ground, flipped: boolean) => {
  const far = flipped ? 1 : -1;
  return ground === 'wide' ? new Vector3(5.9 * side(taker), 0, 3.6 * far) : new Vector3(1.25 * side(taker), 0, 6.45 * far);
};
export function heapYard(taker: Color, ground: Ground, flipped: boolean): { zone: Zone; there: Print[] } {
  const k = side(taker), wide = ground === 'wide';
  const x0 = wide ? 4.7 : 1.8, x1 = wide ? 7.9 : 5.2, z0 = wide ? -2.95 : -7.65, z1 = wide ? 1.3 : -4.75;
  return {
    zone: { x0: k > 0 ? x0 : -x1, x1: k > 0 ? x1 : -x0, z0: flipped ? -z1 : z0, z1: flipped ? -z0 : z1 },
    there: [plot(turned(around(TOYS[ground].stack), flipped))],
  };
}

// ----- the tower -----
/** The bricks from `from` on, on the floor around the tower. */
export function loose(parts: readonly Part[], ground: Ground, flipped: boolean, from: number, seed: string): Lying[] {
  const [sx, sz] = TOYS[ground].stack, k = flipped ? -1 : 1, r = rng(seed), x = sx * k, z = sz * k, there: Print[] = [disc(x, z, 0.56)];
  return parts.map((q, i) => {
    if (i < from) return { pos: new Vector3(), quat: new Quaternion() };
    const o = lay(q, there, {
      r, zone: turned(around(TOYS[ground].stack), flipped), upright: true, floor: true, tries: 14,
      aim: () => { const a = r() * Math.PI * 2, d = 0.6 + r() * 1.5; return [x + Math.cos(a) * d, z + Math.sin(a) * d]; },
      cost: (a, b) => Math.hypot(a - x, b - z) * 0.3,
    });
    o.pos.y += FLOOR;
    return o;
  });
}

// ----- the box -----
/** Outside, in squares: half its length and depth, and its height. */
export const BOX = { x: 1.38, z: 1.1, y: 0.92, yaw: 0.24 };
/** The box on its way over: it turns about its lower edge and slides back a little. `u` 0 = standing, 1 = on its side. */
export function boxAt(ground: Ground, flipped: boolean, u: number, out = new Matrix4()): Matrix4 {
  const k = flipped ? -1 : 1, [bx, bz] = TOYS[ground].box, a = u * (Math.PI / 2);
  const along = (-BOX.x + BOX.x * Math.cos(a) + 0.7 * u) * k;
  // Past its balance the open edge would go into the floor.
  const lift = BOX.x * Math.sin(a) + Math.max(0, -Math.cos(a)) * BOX.y;
  const quat = new Quaternion().setFromEuler(new Euler(0, BOX.yaw, a * k, 'YXZ'));
  return out.compose(new Vector3(bx * k + along * Math.cos(BOX.yaw), FLOOR + lift, bz * k - along * Math.sin(BOX.yaw)), quat, new Vector3(1, 1, 1));
}
/** Everything in the box, packed as a child would: thrown in, but each brick has its place. */
export function boxed(parts: readonly Part[], ground: Ground, flipped: boolean): Lying[] {
  const r = rng('box'), there: Print[] = [], m = boxAt(ground, flipped, 0), inside = zone(-1.15, 1.15, -0.77, 0.77), quat = new Quaternion().setFromRotationMatrix(m);
  // The large ones first, or they find no floor.
  const order = parts.map((_, i) => i).sort((a, b) => parts[b]!.a * parts[b]!.b - parts[a]!.a * parts[a]!.b), out: Lying[] = [];
  for (const i of order) {
    const o = lay(parts[i]!, there, { r, zone: inside, upright: true, tries: 160, aim: () => [(r() - 0.5) * 2.1, (r() - 0.5) * 1.4] });
    o.pos.y += 0.1;
    out[i] = { pos: o.pos.applyMatrix4(m), quat: o.quat.premultiply(quat) };
  }
  return out;
}
/** Everything out of the box, across the floor towards the board. */
export function spilt(parts: readonly Part[], ground: Ground, flipped: boolean, seed: string): Lying[] {
  const r = rng(seed), k = flipped ? -1 : 1, at = TOYS[ground], m = boxAt(ground, flipped, 1), p = new Vector3();
  const there: Print[] = [];
  const corner = (y: number, z: number) => { p.set(0, y, z).applyMatrix4(m); return [p.x, p.z] as const; };
  const pts = [corner(0, -BOX.z), corner(BOX.y, -BOX.z), corner(BOX.y, BOX.z), corner(0, BOX.z)], cx = (pts[0]![0] + pts[2]![0]) / 2, cz = (pts[0]![1] + pts[2]![1]) / 2;
  there.push({ pts, x: cx, z: cz, r: Math.hypot(BOX.y / 2, BOX.z), low: -99, top: 99, flat: false });
  for (const c of ['w', 'b'] as const) { const f = foot(c, ground, flipped); there.push(disc(f.x, f.z, 0.52)); }
  const mouth = (at.box[0] - BOX.x + 0.7 - BOX.y) * k, z0 = at.box[1] * k;
  return parts.map((q) => {
    const o = lay(q, there, {
      r, zone: turned(at.spill, flipped), upright: true, tries: 9,
      aim: (n) => { const d = r() * (1.7 + n * 0.02), w = 0.8 + d * 0.5; return [mouth - k * d, z0 + (r() - 0.5) * 2 * w]; },
      cost: (x, z) => Math.hypot(x - mouth, (z - z0) * 0.7) * 0.12,
    });
    o.pos.y += FLOOR;
    return o;
  });
}
