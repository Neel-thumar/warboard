/** The plastic itself: every kind of brick from parts.ts as a mesh with rounded edges, knobs and the soft dark of its joints. */
import { BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Shape, Vector2, Vector3 } from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PieceSymbol } from '@chess/core';
import { BUILD, PLATE, STUDS, type Part } from './parts';

/** Studs to squares. */
export const U = 1 / STUDS;
const EDGE = 0.075, KNOB = { r: 0.3, h: 0.2 };

/** A profile from the axis below to the axis above; corners are rounded by EDGE. */
function lathe(points: [number, number][], around: number, edge = EDGE) {
  const out: Vector2[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i]!;
    if (i === 0 || i === n - 1 || x < 1e-4) { out.push(new Vector2(x, y)); continue; }
    const a = points[i - 1]!, b = points[i + 1]!;
    const la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y);
    const turn = ((a[0] - x) * (b[0] - x) + (a[1] - y) * (b[1] - y)) / (la * lb);
    if (turn < -0.94) { out.push(new Vector2(x, y)); continue; }
    const e = Math.min(edge, la * 0.45, lb * 0.45);
    for (const t of [0, 0.5, 1]) {
      // A quadratic curve through the cut corner.
      const p = (1 - t) ** 2, q = 2 * t * (1 - t), r = t * t;
      out.push(new Vector2(
        p * (x + ((a[0] - x) / la) * e) + q * x + r * (x + ((b[0] - x) / lb) * e),
        p * (y + ((a[1] - y) / la) * e) + q * y + r * (y + ((b[1] - y) / lb) * e),
      ));
    }
  }
  return new LatheGeometry(out, around);
}
const curve = (n: number, f: (u: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

function prism(shape: Shape, depth: number) {
  const e = EDGE * 0.9;
  const g = new ExtrudeGeometry(shape, { depth: depth - 2 * e, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2 + e);
  return g;
}
const bare = (g: BufferGeometry) => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (k !== 'position') o.deleteAttribute(k);
  return o;
};
export const knob = (x = 0, y = 0, z = 0, around = 14) =>
  lathe([[KNOB.r, 0], [KNOB.r, KNOB.h], [0, KNOB.h]], around, 0.06).translate(x, y, z);

/** Around its own foot (x, z in the middle, y = 0 below), in studs. */
function mould(q: Part, fine: number): BufferGeometry {
  const h = q.h * PLATE, a = q.a / 2, b = q.b / 2, n = Math.round((q.a > 2 ? 36 : q.a > 1 ? 24 : 14) * fine);
  const list: BufferGeometry[] = [];
  // Neighbouring bricks never quite touch: this hairline is what makes a stack a stack.
  const gap = q.h >= 1 ? 0.016 : 0;
  switch (q.kind) {
    case 'round': case 'cone':
      list.push(lathe([[0, gap], [a, gap], [b, h - gap], [0, h - gap]], n));
      for (let i = 0; i < (q.rim ?? 0); i++) { const t = ((i + 0.5) / q.rim!) * Math.PI * 2; list.push(knob(Math.cos(t) * (b - 0.4), h - gap, Math.sin(t) * (b - 0.4), 10)); }
      if (q.studs) for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) list.push(knob(x, h - gap, z));
      break;
    case 'dome': list.push(lathe([[0, gap], [a, gap], ...curve(9, (u) => [a * Math.cos(u * Math.PI / 2), 0.14 + (h - 0.14) * Math.sin(u * Math.PI / 2)] as [number, number])], n)); break;
    case 'ball': {
      const flat = 0.42;
      list.push(lathe(curve(14, (u) => { const t = -Math.PI / 2 + flat + u * (Math.PI - flat); return [Math.max(0, a * Math.cos(t)), h / 2 + (h / 2) * Math.sin(t)]; }), n));
      break;
    }
    case 'mitre':
      list.push(lathe([[0, gap], [a * 0.8, gap], ...curve(13, (u) => {
        const v = u ** 0.92;
        return [a * Math.max(0, Math.sqrt(Math.max(0, 1 - ((v - 0.24) / 0.79) ** 2)) * (1 - 0.32 * Math.max(0, v - 0.24))), 0.12 + (h - 0.12) * v] as [number, number];
      }).slice(1)], n));
      break;
    case 'box': case 'slope': {
      const s = new Shape(), t = h - gap;
      s.moveTo(-a, gap); s.lineTo(a, gap);
      if (q.kind === 'slope') { s.lineTo(a, gap + Math.min(0.32, h * 0.4)); s.lineTo(-a + Math.min(0.12, a * 0.2), t); } else s.lineTo(a, t);
      s.lineTo(-a, t); s.closePath();
      list.push(prism(s, q.b));
      if (q.studs) for (let x = -a + 0.5; x < a; x++) for (let z = -b + 0.5; z < b; z++) list.push(knob(x, t, z));
    }
  }
  const g = list.length > 1 ? mergeGeometries(list.map(bare))! : bare(list[0]!);
  return mergeVertices(toCreasedNormals(g, 0.62), 1e-4);
}

/** Bricks of the same mould share one shape. */
export const nameOf = (q: Part) => `${q.kind}:${q.a}:${q.b}:${q.h}${q.studs ? ':s' : ''}${q.rim ? `:${q.rim}` : ''}`;
/** Where a part sits in its piece, seen from the middle of the brick itself, so that it can tumble. In squares. */
export const middle = (q: Part) => new Vector3(q.x, (q.y + q.h / 2) * PLATE, q.z).multiplyScalar(U);
export const seat = (q: Part, out = new Matrix4()) => {
  const m = middle(q);
  if (q.lean) out.makeRotationX((q.lean * Math.PI) / 2); else out.makeRotationY(q.turn ?? 0);
  return out.setPosition(m);
};
const cache = new Map<string, BufferGeometry>();
export function brick(q: Part, fine = 1): BufferGeometry {
  const key = nameOf(q) + fine;
  let g = cache.get(key);
  if (!g) {
    g = mould(q, fine).translate(0, (-q.h * PLATE) / 2, 0).scale(U, U, U);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    cache.set(key, g);
  }
  return g;
}

/** How much of the sky a point sees between the other bricks of its piece. */
function shade(p: Vector3, n: Vector3, parts: readonly Part[], self: number) {
  let open = 0, all = 0;
  const d = new Vector3(), t1 = new Vector3(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize(), t2 = new Vector3().crossVectors(n, t1);
  for (let i = 0; i < 13; i++) {
    const z = i ? 0.28 + 0.62 * ((i * 0.618) % 1) : 1, r = Math.sqrt(1 - z * z), a = i * 2.39996;
    d.copy(n).multiplyScalar(z).addScaledVector(t1, r * Math.cos(a)).addScaledVector(t2, r * Math.sin(a));
    all += z;
    let hit = 1;
    if (d.y < 0) hit = Math.min(hit, (p.y / -d.y) / 1.6); // the board below
    for (let s = 1; s <= 4; s++) {
      const x = p.x + d.x * s * 0.22, y = p.y + d.y * s * 0.22, zz = p.z + d.z * s * 0.22;
      let inside = false;
      for (let k = 0; k < parts.length && !inside; k++) {
        if (k === self) continue;
        const q = parts[k]!, u = (y / PLATE - q.y) / q.h;
        if (u < 0 || u > 1) continue;
        const dx = x - q.x, dz = zz - q.z;
        inside = q.kind === 'box' || q.kind === 'slope' ? Math.abs(dx) < q.a / 2 && Math.abs(dz) < q.b / 2
          : Math.hypot(dx, dz) < (q.kind === 'cone' ? q.a + (q.b - q.a) * u : q.kind === 'round' ? q.a : q.a * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))) / 2;
      }
      if (inside) { hit = Math.min(hit, s / 5); break; }
    }
    open += Math.min(1, hit) * z;
  }
  return open / all;
}

/** A whole piece in one mesh, for all that stand still. `tone` says per point which of the four plastics it is. */
export function whole(type: PieceSymbol, fine = 1): BufferGeometry {
  const parts = BUILD[type], m = new Matrix4(), p = new Vector3(), n = new Vector3();
  return mergeGeometries(parts.map((q, i) => {
    const g = brick(q, fine).clone().applyMatrix4(seat(q, m)), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), count = pos.count;
    const dark = new Float32Array(count * 3), tone = new Float32Array(count).fill(q.tone);
    for (let v = 0; v < count; v++) {
      p.fromBufferAttribute(pos, v).multiplyScalar(STUDS);
      n.fromBufferAttribute(nor, v);
      const o = 0.3 + 0.7 * shade(p.addScaledVector(n, 0.03), n, parts, i);
      dark.fill(o, v * 3, v * 3 + 3);
    }
    g.setAttribute('color', new BufferAttribute(dark, 3));
    g.setAttribute('tone', new BufferAttribute(tone, 1));
    return g;
  }))!;
}

/** The knobs of the board: many, small and seen from above, so a plain cylinder with a cut edge has to do. */
export function boardKnob() {
  const g = mergeVertices(toCreasedNormals(bare(mergeGeometries([
    bare(new CylinderGeometry(KNOB.r - 0.045, KNOB.r, 0.05, 12, 1, true).translate(0, KNOB.h - 0.025, 0)),
    bare(new CylinderGeometry(KNOB.r, KNOB.r, KNOB.h - 0.05, 12, 1, true).translate(0, (KNOB.h - 0.05) / 2, 0)),
    bare(new CylinderGeometry(KNOB.r - 0.045, KNOB.r - 0.045, 0.001, 12, 1, false).translate(0, KNOB.h, 0)),
  ])!), 0.5), 1e-4);
  return g.scale(U, U, U);
}
