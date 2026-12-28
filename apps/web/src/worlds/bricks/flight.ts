/** How a brick falls: thrown, two or three bounces, a last wobble, and exactly there where `heap.ts` says it lies. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Scene } from '../kit/timeline';
import { linear } from '../kit/timeline';
import type { Bit } from './cast';

/** Toys are small and the eye is close: the true value would be over before it is seen. Squares per second squared. */
const G = 42;
const s1 = new Vector3();

export type Throw = { high?: number; spin?: number; luck: number; side?: number; /** Let go, not thrown: it only falls. */ drop?: boolean };
/** Throws a brick from `from` to where `bit` already lies. Returns when it is at rest (ms). */
export function toss(s: Scene, t: number, bit: Bit, from: Matrix4, how: Throw): number {
  const a = new Vector3(), qa = new Quaternion(), z = bit.pos.clone(), qz = bit.quat.clone(), luck = how.luck;
  from.decompose(a, qa, s1);
  const far = Math.hypot(z.x - a.x, z.z - a.z), side = (how.side ?? 0) * Math.min(1, far * 0.3);
  const across = new Vector3(-(z.z - a.z), 0, z.x - a.x).normalize().multiplyScalar(side);
  // Three arcs: the throw, a bounce, a small one. The floor is lower than the board, that makes the first the longest.
  const floor = z.y, first = Math.max(a.y, floor) + (how.drop ? 0.02 : (how.high ?? 0.7) + Math.min(1.1, far * 0.11) * (0.7 + 0.6 * luck));
  const legs: { t0: number; t1: number; from: Vector3; to: Vector3; vy: number }[] = [];
  let now = 0, p = a.clone();
  const bounce = [0, 0.32 + 0.2 * luck, 0.07 + 0.05 * luck];
  const share = [0.74 + 0.1 * luck, 0.95, 1];
  for (let i = 0; i < 3; i++) {
    const to = a.clone().lerp(z, share[i]!).addScaledVector(across, Math.sin(share[i]! * Math.PI));
    to.y = floor;
    const top = i ? floor + bounce[i]! : first, vy = Math.sqrt(2 * G * Math.max(0.01, top - p.y)), d = (vy + Math.sqrt(2 * G * Math.max(0.0001, top - to.y))) / G;
    legs.push({ t0: now, t1: now + d, from: p, to, vy });
    now += d;
    p = to;
  }
  const total = now, axis = new Vector3(luck - 0.5, (luck * 7) % 1 - 0.5, (luck * 13) % 1 - 0.5).normalize();
  const turns = Math.max(1, Math.round((how.spin ?? 1.4) + luck)) * Math.PI * 2 * (luck > 0.5 ? 1 : -1), q = new Quaternion();
  s.tween(t, total * 1000, (_, u) => {
    const x = u * total;
    const l = legs.find((o) => x <= o.t1) ?? legs[2]!, k = x - l.t0, w = Math.min(1, k / (l.t1 - l.t0));
    bit.visible = true;
    bit.pos.lerpVectors(l.from, l.to, w);
    bit.pos.y = u >= 1 ? z.y : l.from.y + l.vy * k - (G * k * k) / 2;
    // It turns fast in the air and loses most of that at each touch.
    const e = 1 - (1 - u) ** 2.2;
    bit.quat.slerpQuaternions(qa, qz, e).premultiply(q.setFromAxisAngle(axis, turns * e));
    bit.scale = 1;
    if (u >= 1) { bit.pos.copy(z); bit.quat.copy(qz); }
  }, linear);
  return t + total * 1000;
}
