/** Modelling tools for the table: turned forms with real bevels, blocks, tubes, sheets that can bend. */
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, IcosahedronGeometry, LatheGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng } from '../../worlds/kit/timeline';

export { rng };

/** Radius, height and (optional) how round this corner is. */
export type Corner = [r: number, y: number, round?: number];

/** Turns a profile around the y axis; every corner with a third number becomes a real bevel. uv: x around, y along. */
export function turned(profile: Corner[], segments = 48) {
  const out: Vector2[] = [];
  profile.forEach(([r, y, round = 0], i) => {
    const p = new Vector2(r, y), a = profile[i - 1], b = profile[i + 1];
    if (!round || !a || !b) return void out.push(p);
    const da = new Vector2(a[0], a[1]).sub(p), db = new Vector2(b[0], b[1]).sub(p);
    const cut = Math.min(round, da.length() * 0.49, db.length() * 0.49);
    da.setLength(cut).add(p);
    db.setLength(cut).add(p);
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      out.push(new Vector2().addScaledVector(da, (1 - u) ** 2).addScaledVector(p, 2 * u * (1 - u)).addScaledVector(db, u * u));
    }
  });
  return new LatheGeometry(out, segments);
}

export const block = (w: number, h: number, d: number, r: number, steps = 3) => new RoundedBoxGeometry(w, h, d, steps, r);

export const curve = (points: [number, number, number][], tension = 0.5) =>
  new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', tension);
export const tube = (path: CatmullRomCurve3, r: number, along: number, around = 6) => new TubeGeometry(path, along, r, around);

/** A grid of points from a function of u and v (0..1), with uv = (u, v). */
export function sheet(nu: number, nv: number, at: (u: number, v: number, out: Vector3) => void) {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), index: number[] = [];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + nu + 1;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  g.setIndex(index);
  const p = new Vector3();
  const bend = (f = at) => {
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
      f(i / nu, j / nv, p);
      p.toArray(pos, k * 3);
      uv[k * 2] = i / nu;
      uv[k * 2 + 1] = j / nv;
    }
    g.attributes.position!.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
  };
  bend();
  return Object.assign(g, { bend });
}

/** A bit of broken crust. */
export function lump(seed: string) {
  const g = new IcosahedronGeometry(1, 1), r = rng(seed), p = g.attributes.position!;
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
    if (!seen.has(key)) seen.set(key, 0.65 + r() * 0.5);
    const k = seen.get(key)!;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
