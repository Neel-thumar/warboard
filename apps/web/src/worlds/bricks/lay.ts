/** Where loose bricks come to lie: each on the floor or flat on another one, and never two in the same place. */
import { Euler, Quaternion, Vector3 } from 'three';
import { PLATE, STUDS, type Part } from './parts';

const U = 1 / STUDS, KNOB = 0.2 * U;
type P2 = readonly [number, number];
/** A brick seen from above, with its lowest and highest point. `flat`: something can lie on it. */
export type Print = { pts: P2[]; x: number; z: number; r: number; low: number; top: number; flat: boolean };
export type Zone = { x0: number; x1: number; z0: number; z1: number };

export const plot = (o: Zone): Print => {
  const x = (o.x0 + o.x1) / 2, z = (o.z0 + o.z1) / 2;
  return { pts: [[o.x0, o.z0], [o.x1, o.z0], [o.x1, o.z1], [o.x0, o.z1]], x, z, r: Math.hypot(o.x1 - x, o.z1 - z), low: -99, top: 99, flat: false };
};
export const disc = (x: number, z: number, r: number): Print =>
  ({ pts: Array.from({ length: 12 }, (_, i) => { const t = (i / 12) * Math.PI * 2, q = r / Math.cos(Math.PI / 12); return [x + Math.cos(t) * q, z + Math.sin(t) * q] as const; }), x, z, r: r * 1.04, low: -99, top: 99, flat: false });

/** Two convex outlines are apart when a line along one of their sides parts them. */
function apart(a: Print, b: Print) {
  if (Math.hypot(a.x - b.x, a.z - b.z) >= a.r + b.r) return true;
  for (const pts of [a.pts, b.pts]) for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!, q = pts[(i + 1) % pts.length]!, nx = q[1] - p[1], nz = p[0] - q[0];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of a.pts) { const d = x * nx + z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const [x, z] of b.pts) { const d = x * nx + z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 || b1 <= a0) return true;
  }
  return false;
}
function covers(a: Print, x: number, z: number) {
  let side = 0;
  return a.pts.every((p, i) => {
    const q = a.pts[(i + 1) % a.pts.length]!, d = Math.sign((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]));
    if (!side) side = d;
    return d === 0 || d === side;
  });
}

/** How a brick lies: its turn, the height of its middle, its outline (along its own x and z) and its full height. */
type Pose = { e: Euler; mid: number; tall: number; w: number; d: number; round: boolean; flat: boolean };
function pose(q: Part, r: () => number, upright: boolean): Pose {
  const h = q.h * PLATE * U, a = q.a * U, b = q.b * U, e = new Euler(0, r() * Math.PI * 2, 0, 'YXZ'), side = r();
  if (q.kind === 'box' || q.kind === 'slope') {
    if (upright || side < 0.55 || q.kind === 'slope') return { e, mid: h / 2, tall: h + (q.studs ? KNOB : 0), w: a, d: b, round: false, flat: q.kind === 'box' };
    e.x = Math.PI / 2;
    return { e, mid: b / 2, tall: b, w: a, d: h, round: false, flat: true };
  }
  const wide = Math.max(a, q.kind === 'cone' ? b : 0);
  if (q.kind === 'ball') { const m = Math.max(h, a) / 2; e.x = 2.2 + side; return { e, mid: m, tall: 2 * m, w: 2 * m, d: 2 * m, round: true, flat: false }; }
  if (q.kind === 'dome') return { e, mid: h / 2, tall: h, w: a, d: a, round: true, flat: false };
  // Flat ones lie flat; tall ones often on their side.
  if (q.kind !== 'mitre' && (upright || h < a * 0.6 || side < 0.3)) return { e, mid: h / 2, tall: h, w: wide, d: wide, round: true, flat: q.kind === 'round' };
  // On its side a cone touches the floor with its whole length, so its narrow end hangs lower.
  const t = q.kind === 'cone' ? Math.atan((a - b) / (2 * h)) : 0, long = h * Math.cos(t) + wide * Math.abs(Math.sin(t));
  e.x = Math.PI / 2 + t;
  return { e, mid: q.kind === 'cone' ? ((a + b) / 4) * Math.cos(t) : a / 2, tall: wide, w: wide, d: long, round: false, flat: false };
}
function outline(o: Pose, x: number, z: number): Print {
  if (o.round) return { ...disc(x, z, o.w / 2), low: 0, top: 0, flat: o.flat };
  const c = Math.cos(o.e.y), s = Math.sin(o.e.y), w = o.w / 2, d = o.d / 2;
  return { pts: ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([u, v]) => [x + u * c + v * s, z - u * s + v * c] as const), x, z, r: Math.hypot(w, d), low: 0, top: 0, flat: o.flat };
}

export type How = {
  r: () => number;
  /** Where to try next; `n` counts the tries. */
  aim(n: number): P2;
  zone: Zone;
  /** What a place costs, apart from its height. */
  cost?(x: number, z: number): number;
  tries?: number;
  /** Knobs up. */
  upright?: boolean;
  /** Nothing on top of anything. */
  floor?: boolean;
};
/** Finds a place for a brick among `there` and adds it. Heights count from the ground the bricks lie on. */
export function lay(q: Part, there: Print[], how: How): { pos: Vector3; quat: Quaternion } {
  const { zone, tries = 40 } = how;
  let best: { p: Print; o: Pose; cost: number } | null = null;
  for (let n = 0; n < tries * 6; n++) {
    if (n >= tries && best) break;
    const o = pose(q, how.r, !!how.upright), [x, z] = how.aim(n), p = outline(o, x, z);
    if (p.pts.some(([a, b]) => a < zone.x0 || a > zone.x1 || b < zone.z0 || b > zone.z1)) continue;
    const under = there.filter((t) => !apart(p, t)), low = Math.max(0, ...under.map((t) => t.top));
    if (low > 50 || (how.floor && low > 0)) continue;
    // It stays up only when its middle is over something flat that carries it.
    if (low > 0 && !under.some((t) => t.flat && t.top > low - 1e-4 && covers(t, x, z))) continue;
    p.low = low; p.top = low + o.tall;
    const cost = low * 1.25 + (how.cost?.(x, z) ?? 0);
    if (!best || cost < best.cost) best = { p, o, cost };
  }
  if (!best) {
    // No room at all: on top of everything, in the middle.
    const o = pose(q, how.r, true), p = outline(o, (zone.x0 + zone.x1) / 2, (zone.z0 + zone.z1) / 2);
    p.low = Math.max(0, ...there.filter((t) => t.top < 50 && !apart(p, t)).map((t) => t.top)); p.top = p.low + o.tall;
    best = { p, o, cost: 0 };
  }
  there.push(best.p);
  return { pos: new Vector3(best.p.x, best.p.low + best.o.mid, best.p.z), quat: new Quaternion().setFromEuler(best.o.e) };
}
