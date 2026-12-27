/** Modelling tools: turned (lathe) forms with real bevels, and sculpted forms made of soft-joined volumes. */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Math.hypot is many times slower, and modelling measures millions of distances. */
export const len = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);

/** What a surface is made of. `wear` = how much an edge is rubbed bare (0..1), broken up by noise in the shader. */
export type Skin = { color: Color; rough: number; metal: number; wear?: number };
export const skin = (hex: string, rough = 0.2, metal = 0): Skin => ({ color: new Color(hex), rough, metal });

/** Place in the pattern texture: strips across the whole width, stacked by v. */
export type Print = { v0: number; v1: number; repeat: number; y0: number; y1: number };
const BLANK = 0.004;

function finish(pos: number[], nor: number[], uv: number[], col: number[], surf: number[], index: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('surf', new BufferAttribute(new Float32Array(surf), 4));
  g.setIndex(index);
  return g;
}

/** One corner of a profile: radius, height, bevel. `skin` and `print` apply from this corner to the next. */
export type Corner = { r: number; y: number; b?: number; skin?: Skin; print?: Print };
export const c = (r: number, y: number, b = 0, more: Partial<Corner> = {}): Corner => ({ r, y, b, ...more });

type Sample = { r: number; y: number; nr: number; ny: number; wear: number; s: Skin; v: number; rep: number; ink: number };

/** Turns a profile (from the bottom centre, outside, to the top) around the y axis. Every corner is a real bevel. */
export function turn(profile: Corner[], segments = 32, base: Skin = skin('#ffffff'), shape?: (angle: number, r: number, y: number) => [number, number]) {
  const out: Sample[] = [];
  let s = base;
  let print: Print | undefined;
  const dir = (a: Corner, b: Corner) => {
    const l = len(b.r - a.r, b.y - a.y) || 1;
    return [(b.r - a.r) / l, (b.y - a.y) / l, l] as const;
  };
  for (let i = 0; i < profile.length; i++) {
    const p = profile[i]!;
    const prev = profile[i - 1];
    const next = profile[i + 1];
    const push = (r: number, y: number, nr: number, ny: number, wear: number) =>
      out.push({ r: Math.max(0, r), y, nr, ny, wear, s, v: print ? print.v0 + ((print.v1 - print.v0) * (y - print.y0)) / (print.y1 - print.y0) : BLANK, rep: print?.repeat ?? 1, ink: print ? 1 : 0 });
    if (!prev || !next) {
      const [dx, dy] = prev ? dir(prev, p) : dir(p, next!);
      if (p.skin) s = p.skin;
      print = p.print;
      push(p.r, p.y, dy, -dx, 0);
      continue;
    }
    const [ax, ay, al] = dir(prev, p);
    const [bx, by, bl] = dir(p, next);
    const cross = ax * by - ay * bx;
    const turnBy = Math.atan2(cross, ax * bx + ay * by);
    const cut = Math.min(p.b || 0.002, al * 0.49, bl * 0.49);
    const convex = cross > 0 ? Math.min(1, Math.abs(turnBy)) : 0;
    push(p.r - ax * (cut + Math.min(0.03, al * 0.1)), p.y - ay * (cut + Math.min(0.03, al * 0.1)), ay, -ax, 0);
    if (p.skin || p.print !== print) { push(p.r - ax * cut, p.y - ay * cut, ay, -ax, 0); s = p.skin ?? s; }
    print = p.print;
    const steps = (p.b ?? 0) > 0.022 ? 4 : (p.b ?? 0) > 0.006 ? 2 : 1;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      // Quadratic corner: close to an arc, and exact where it meets both sides.
      const r = (1 - u) ** 2 * (p.r - ax * cut) + 2 * u * (1 - u) * p.r + u * u * (p.r + bx * cut);
      const y = (1 - u) ** 2 * (p.y - ay * cut) + 2 * u * (1 - u) * p.y + u * u * (p.y + by * cut);
      const a = Math.atan2(-ax, ay) + turnBy * u;
      push(r, y, Math.cos(a), Math.sin(a), convex * Math.sin(Math.PI * (0.25 + u * 0.5)));
    }
    push(p.r + bx * (cut + Math.min(0.03, bl * 0.1)), p.y + by * (cut + Math.min(0.03, bl * 0.1)), by, -bx, 0);
  }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], surf: number[] = [], index: number[] = [];
  const row = segments + 1;
  for (const q of out) for (let j = 0; j <= segments; j++) {
    const a = (j / segments) * Math.PI * 2;
    const [r, y] = shape ? shape(a, q.r, q.y) : [q.r, q.y];
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    nor.push(Math.cos(a) * q.nr, q.ny, Math.sin(a) * q.nr);
    uv.push((j / segments) * q.rep, q.v);
    col.push(q.s.color.r, q.s.color.g, q.s.color.b);
    surf.push(q.s.rough, q.s.metal, q.wear * (q.s.wear ?? 1), q.ink);
  }
  for (let i = 0; i < out.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * row + j;
    index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
  }
  const g = finish(pos, nor, uv, col, surf, index);
  if (shape) g.computeVertexNormals();
  return g;
}

/** A round thing without any corner: normals follow the curve itself. */
export function revolve(points: [number, number][], segments: number, s: Skin) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], surf: number[] = [], index: number[] = [];
  points.forEach(([r, y], i) => {
    const a = points[Math.max(0, i - 1)]!, b = points[Math.min(points.length - 1, i + 1)]!;
    let nr = b[1] - a[1], ny = a[0] - b[0];
    if (r < 1e-4) { nr = 0; ny = i ? 1 : -1; }
    const l = len(nr, ny);
    for (let j = 0; j <= segments; j++) {
      const t = (j / segments) * Math.PI * 2;
      pos.push(Math.cos(t) * r, y, Math.sin(t) * r);
      nor.push((Math.cos(t) * nr) / l, ny / l, (Math.sin(t) * nr) / l);
      uv.push(0, 0);
      col.push(s.color.r, s.color.g, s.color.b);
      surf.push(s.rough, s.metal, 0, 0);
    }
  });
  for (let i = 0; i < points.length - 1; i++) for (let j = 0; j < segments; j++) {
    const a = i * (segments + 1) + j, b = a + segments + 1;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return finish(pos, nor, uv, col, surf, index);
}
/** Paint a over b: t = 0 is all b. */
export const blend = (a: Skin, b: Skin, t: number): Skin => (t <= 0 ? b : t >= 1 ? a : {
  color: b.color.clone().lerp(a.color, t), rough: b.rough + (a.rough - b.rough) * t, metal: b.metal + (a.metal - b.metal) * t,
  wear: (b.wear ?? 1) + ((a.wear ?? 1) - (b.wear ?? 1)) * t,
});

// Volumes -------------------------------------------------------------------------------------------

export type Sdf = (x: number, y: number, z: number) => number;
export const ball = (x: number, y: number, z: number, r: number): Sdf => (a, b, d) => len(a - x, b - y, d - z) - r;
export const blob = (x: number, y: number, z: number, rx: number, ry: number, rz: number): Sdf => (a, b, d) => {
  const px = (a - x) / rx, py = (b - y) / ry, pz = (d - z) / rz;
  const k0 = len(px, py, pz);
  const k1 = len(px / rx, py / ry, pz / rz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
type P3 = [number, number, number];
/** A limb from a to b with a radius at each end. */
export const limb = (a: P3, ra: number, b: P3, rb: number, flat = 1): Sdf => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const l2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const u = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l2));
    return len(px - dx * u, py - dy * u, (pz - dz * u) / flat) - (ra + (rb - ra) * u);
  };
};
/** A bent tube through points with radii. */
export const tube = (points: P3[], radii: number[], steps = 10): Sdf => {
  const parts: Sdf[] = [];
  const get = (i: number, d: number) => points[Math.min(points.length - 1, Math.max(0, i))]![d]!;
  const sample = (t: number): [P3, number] => {
    const k = Math.min(points.length - 2, Math.floor(t)), u = t - k;
    const f = (d: number) => {
      const [a, b, e, g] = [get(k - 1, d), get(k, d), get(k + 1, d), get(k + 2, d)];
      return 0.5 * (2 * b + (e - a) * u + (2 * a - 5 * b + 4 * e - g) * u * u + (3 * b - a - 3 * e + g) * u ** 3);
    };
    return [[f(0), f(1), f(2)], radii[k]! + (radii[k + 1]! - radii[k]!) * u];
  };
  for (let i = 0; i < steps; i++) {
    const [a, ra] = sample((i / steps) * (points.length - 1));
    const [b, rb] = sample(((i + 1) / steps) * (points.length - 1));
    parts.push(limb(a, ra, b, rb));
  }
  return (x, y, z) => { let d = 9; for (const p of parts) d = Math.min(d, p(x, y, z)); return d; };
};
export const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r = 0): Sdf => (a, b, d) => {
  const qx = Math.abs(a - x) - hx + r, qy = Math.abs(b - y) - hy + r, qz = Math.abs(d - z) - hz + r;
  return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qy, qz)) - r;
};
/** Upright drum. */
export const drum = (x: number, y: number, z: number, r: number, h: number, b = 0): Sdf => (a, e, d) => {
  const q = len(a - x, d - z) - r + b, w = Math.abs(e - y) - h + b;
  return len(Math.max(q, 0), Math.max(w, 0)) + Math.min(0, Math.max(q, w)) - b;
};
/** Joined with a fillet of about k. */
export const join = (k: number, ...parts: Sdf[]): Sdf => (x, y, z) => {
  let d = parts[0]!(x, y, z);
  for (let i = 1; i < parts.length; i++) {
    const e = parts[i]!(x, y, z);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
};
export const cut = (k: number, a: Sdf, b: Sdf): Sdf => (x, y, z) => {
  const d = a(x, y, z), e = -b(x, y, z);
  const h = Math.max(k - Math.abs(d - e), 0) / k;
  return Math.max(d, e) + h * h * k * 0.25;
};
/** Same on both sides of the z = 0 plane. */
export const twin = (a: Sdf): Sdf => (x, y, z) => a(x, y, Math.abs(z));

/** Turns a volume into a smooth mesh (surface nets, then each point is moved exactly onto the surface). */
export function sculpt(name: string, lo: P3, hi: P3, step: number, sdf: Sdf, paint: (p: Vector3, n: Vector3) => Skin, print?: (p: Vector3, n: Vector3) => [number, number, number]) {
  // Both houses use the same moulds: the second one only needs its paint.
  let form = moulds.get(name);
  if (!form) moulds.set(name, (form = cast(lo, hi, step, sdf)));
  const { pos, nor, bends, index } = form;
  const uv: number[] = [], col: number[] = [], surf: number[] = [];
  const p = new Vector3(), n = new Vector3();
  for (let i = 0; i < bends.length; i++) {
    p.fromArray(pos, i * 3);
    n.fromArray(nor, i * 3);
    const s = paint(p, n), t = print?.(p, n) ?? [0, 0, 0];
    col.push(s.color.r, s.color.g, s.color.b);
    surf.push(s.rough, s.metal, Math.max(0, Math.min(1, (bends[i]! - 0.28) * 1.6)) * (s.wear ?? 1), t[2]);
    uv.push(t[0], t[1]);
  }
  return finish(pos, nor, uv, col, surf, index);
}
type Mould = { pos: number[]; nor: number[]; bends: number[]; index: number[] };
const moulds = new Map<string, Mould>();
export const breakMoulds = () => moulds.clear();

function cast(lo: P3, hi: P3, step: number, sdf: Sdf): Mould {
  const nx = Math.ceil((hi[0] - lo[0]) / step) + 1, ny = Math.ceil((hi[1] - lo[1]) / step) + 1, nz = Math.ceil((hi[2] - lo[2]) / step) + 1;
  const f = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Blocks far from the surface are filled with one value.
  const B = 4;
  const far = step * B * 1.05;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = (B - 1) / 2;
    const d = sdf(lo[0] + (i + m) * step, lo[1] + (j + m) * step, lo[2] + (k + m) * step);
    const skip = Math.abs(d) > far;
    for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++)
      f[id(ii, jj, kk)] = skip ? d : sdf(lo[0] + ii * step, lo[1] + jj * step, lo[2] + kk * step);
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [], nor: number[] = [], bends: number[] = [], index: number[] = [];
  const p = new Vector3(), n = new Vector3();
  const e = step * 0.35;
  const grad = () => {
    // Four samples at the corners of a tetrahedron.
    const a = sdf(p.x + e, p.y - e, p.z - e), b = sdf(p.x - e, p.y - e, p.z + e), c = sdf(p.x - e, p.y + e, p.z - e), d = sdf(p.x + e, p.y + e, p.z + e);
    n.set(a - b - c + d, -a - b + c + d, -a + b - c + d).normalize();
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let count = 0, sx = 0, sy = 0, sz = 0, inside = 0;
    for (let q = 0; q < 8; q++) if (f[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]! < 0) inside++;
    if (!inside || inside === 8) continue;
    for (let a = 0; a < 8; a++) for (let axis = 0; axis < 3; axis++) {
      if (a & (1 << axis)) continue;
      const b = a | (1 << axis);
      const fa = f[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]!, fb = f[id(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]!;
      if (fa < 0 === fb < 0) continue;
      const u = fa / (fa - fb);
      sx += (a & 1) + (axis === 0 ? u : 0);
      sy += ((a >> 1) & 1) + (axis === 1 ? u : 0);
      sz += (a >> 2) + (axis === 2 ? u : 0);
      count++;
    }
    p.set(lo[0] + (i + sx / count) * step, lo[1] + (j + sy / count) * step, lo[2] + (k + sz / count) * step);
    grad();
    const d = sdf(p.x, p.y, p.z);
    p.addScaledVector(n, -Math.max(-step, Math.min(step, d)));
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(p.x, p.y, p.z);
    nor.push(n.x, n.y, n.z);
    // How sharply convex the surface is here: a bevel shows as a high value.
    const h = 0.022;
    const bend = (sdf(p.x + h, p.y, p.z) + sdf(p.x - h, p.y, p.z) + sdf(p.x, p.y + h, p.z) + sdf(p.x, p.y - h, p.z) + sdf(p.x, p.y, p.z + h) + sdf(p.x, p.y, p.z - h)) / (h * 2);
    bends.push(bend);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = f[id(i, j, k)]! < 0;
    const quad = (b: boolean, q: number, r: number, s: number, t: number) => {
      if (a === b) return;
      if (a) index.push(q, r, s, q, s, t);
      else index.push(q, s, r, q, t, s);
    };
    quad(f[id(i + 1, j, k)]! < 0, vert[id(i, j - 1, k - 1)]!, vert[id(i, j, k - 1)]!, vert[id(i, j, k)]!, vert[id(i, j - 1, k)]!);
    quad(f[id(i, j + 1, k)]! < 0, vert[id(i - 1, j, k - 1)]!, vert[id(i - 1, j, k)]!, vert[id(i, j, k)]!, vert[id(i, j, k - 1)]!);
    quad(f[id(i, j, k + 1)]! < 0, vert[id(i - 1, j - 1, k)]!, vert[id(i, j - 1, k)]!, vert[id(i, j, k)]!, vert[id(i - 1, j, k)]!);
  }
  return { pos, nor, bends, index };
}

export const put = (g: BufferGeometry, x = 0, y = 0, z = 0, scale = 1, ry = 0) =>
  g.applyMatrix4(new Matrix4().makeRotationY(ry).scale(new Vector3(scale, scale, scale)).setPosition(x, y, z));
export const weld = (...parts: BufferGeometry[]): BufferGeometry => {
  const g = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return g;
};
