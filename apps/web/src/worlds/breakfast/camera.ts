/**
 * Where to stand to see a fight. The table is crowded, so no fixed angle works: this tries many, keeps the one from
 * which the actors are least covered (also by each other), and then steps back until they fit the free picture.
 */
import { Vector3 } from 'three';
import type { Stage3D, View } from '../kit/stage3d';
import type { Insets } from '../types';

/** A thing in the way or a thing to be seen: an upright cylinder on the cloth. */
export type Post = { at: Vector3; tall: number; wide: number };
export type Shot = {
  /** Degrees to either side of the player's seat that the camera may go. */
  round?: number;
  /** Height angle it would like, and the steepest it accepts when it is crowded. */
  pitch?: number; steep?: number;
  /** Share of the free picture the actors may fill. */
  fill?: { w: number; h: number };
};

const eye = new Vector3(), v = new Vector3();
/** 0..1: how much of `who` cannot be seen from `eye`. */
function covered(who: Post, posts: Post[]) {
  const dx = who.at.x - eye.x, dz = who.at.z - eye.z, l = Math.hypot(dx, dz) || 1;
  let hit = 0, all = 0;
  for (const h of [0.2, 0.5, 0.85]) for (const side of [-0.6, 0, 0.6]) {
    const x = who.at.x - (dz / l) * side * who.wide, z = who.at.z + (dx / l) * side * who.wide, y = h * who.tall;
    // The upper half tells who it is.
    const weight = h > 0.4 ? 1.5 : 0.6;
    all += weight;
    for (const p of posts) {
      if (p === who) continue;
      const ax = x - eye.x, az = z - eye.z;
      const u = ((p.at.x - eye.x) * ax + (p.at.z - eye.z) * az) / (ax * ax + az * az);
      if (u < 0 || u > 0.99) continue;
      if (Math.hypot(eye.x + ax * u - p.at.x, eye.z + az * u - p.at.z) < p.wide * 1.05 && eye.y + (y - eye.y) * u < p.tall + 0.12) { hit += weight; break; }
    }
  }
  return hit / all;
}
const place = (view: View) => {
  const yaw = (view.yaw * Math.PI) / 180, pitch = (view.pitch * Math.PI) / 180;
  return eye.set(view.target.x + Math.sin(yaw) * Math.cos(pitch) * view.distance, view.target.y + Math.sin(pitch) * view.distance, view.target.z + Math.cos(yaw) * Math.cos(pitch) * view.distance);
};

/** Distance and target such that all posts lie in the middle of what the interface leaves free. */
export function fit(stage: Stage3D, edges: Insets, view: View, posts: Post[], fill: { w: number; h: number }, least = 2.6) {
  const W = stage.width, H = stage.height, w = Math.max(80, W - edges.left - edges.right), h = Math.max(80, H - edges.top - edges.bottom);
  const box = () => {
    stage.aim(view);
    const b = { l: 9, r: -9, t: -9, b: 9 };
    for (const p of posts) for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, p.tall]) {
      v.set(p.at.x + x * p.wide * 0.8, p.at.y + y, p.at.z + z * p.wide * 0.8).project(stage.camera);
      b.l = Math.min(b.l, v.x); b.r = Math.max(b.r, v.x); b.t = Math.max(b.t, v.y); b.b = Math.min(b.b, v.y);
    }
    return b;
  };
  let lo = least, hi = 60;
  for (let i = 0; i < 14; i++) {
    view.distance = (lo + hi) / 2;
    const b = box();
    if (((b.r - b.l) / 2) * W <= w * fill.w && ((b.t - b.b) / 2) * H <= h * fill.h) hi = view.distance; else lo = view.distance;
  }
  view.distance = hi;
  const cx = ((edges.left + w / 2) / W) * 2 - 1, cy = 1 - ((edges.top + h / 2) / H) * 2, right = new Vector3(), up = new Vector3();
  for (let i = 0; i < 4; i++) {
    const b = box(), half = Math.tan((view.fov * Math.PI) / 360) * view.distance;
    right.setFromMatrixColumn(stage.camera.matrixWorld, 0);
    up.setFromMatrixColumn(stage.camera.matrixWorld, 1);
    view.target.addScaledVector(right, ((b.l + b.r) / 2 - cx) * half * (W / H)).addScaledVector(up, ((b.t + b.b) / 2 - cy) * half);
  }
  return view;
}

export function clearView(stage: Stage3D, edges: Insets, home: View, seen: Post[], others: Post[], shot: Shot = {}): View & { hidden: number } {
  const { round = 60, pitch = 27, steep = 50, fill = stage.width < stage.height ? { w: 0.8, h: 0.5 } : { w: 0.5, h: 0.62 } } = shot;
  const middle = new Vector3();
  for (const p of seen) middle.add(p.at);
  middle.divideScalar(seen.length).setY(Math.max(...seen.map((p) => p.tall)) * 0.45);
  const at = (yaw: number, high: number): View => ({ ...home, target: middle.clone(), yaw: home.yaw + yaw, pitch: high });
  // One honest measure of the distance is enough to compare angles.
  const far = fit(stage, edges, at(0, pitch), seen, fill).distance, posts = [...seen, ...others];
  let best = at(0, pitch), least = Infinity, hidden = 1;
  for (let high = pitch; high <= steep + 0.1; high += 5) for (let yaw = -round; yaw <= round; yaw += 6) {
    const view = { ...at(yaw, high), distance: far };
    place(view);
    let cost = Math.abs(yaw) * 0.0022 + (high - pitch) * 0.006;
    let worst = 0;
    for (const s of seen) { const c = covered(s, posts); cost += c; worst = Math.max(worst, c); }
    // Nobody may stand right in front of the lens either.
    for (const o of others) if (Math.hypot(o.at.x - eye.x, o.at.z - eye.z) < 0.9 && eye.y < o.tall + 0.7) cost += 0.6;
    if (cost < least) { least = cost; best = view; hidden = worst; }
  }
  return { ...fit(stage, edges, { ...best, target: middle.clone() }, seen, fill), hidden };
}
