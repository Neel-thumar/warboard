/**
 * The brush. A stroke is a line of touches (x, y, half width); pressure is the width, speed is how far the
 * touches lie apart. It becomes a ribbon mesh that the shader fills with hairs, dry gaps, pooled edges and bleeding.
 * One unit is one square of the board. Figures use y up from the feet; the scroll uses y up as well.
 */
import type { GL } from './gl';

/** The five blacks. */
export const TONE = { jiao: 4.4, nong: 2.7, zhong: 1.15, dan: 0.42, qing: 0.15 } as const;

export type Kind = 'ink' | 'bare' | 'seal';
export type Stroke = {
  /** x, y, half width, x, y, half width, ... */
  p: number[];
  tone?: number;
  /** Tone at the end, when the brush runs out. */
  fade?: number;
  dry?: number;
  dryEnd?: number;
  wet?: number;
  kind?: Kind;
  /** Side-loaded brush: how much thinner the ink is on the lit side, 0..0.95. */
  load?: number;
  /** Flat brush: start and end are cut straight. */
  flat?: [0 | 1, 0 | 1];
  /** Seconds-free time: position in the painting order. Strokes with the same step are painted together. */
  step?: number;
  /** How long it takes compared with its length. */
  slow?: number;
  seed?: number;
  /** When it is painted inside the whole, 0..1. Overrides `step`. */
  when?: [number, number];
  /** Flight only: which hairs of the brush this is. p is then (0, 0, w), and so on along the way, w in brush widths. */
  hair?: { lane: number; from: number; to: number };
  /** Keep every touch as a corner instead of a curve. */
  straight?: boolean;
};

const FLOATS = 20;
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

type Touch = { x: number; y: number; w: number };
function sample(s: Stroke): Touch[] {
  const n = s.p.length / 3;
  const at = (i: number): Touch => {
    const k = Math.min(n - 1, Math.max(0, i)) * 3;
    return { x: s.p[k]!, y: s.p[k + 1]!, w: s.p[k + 2]! };
  };
  const out: Touch[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const len = Math.hypot(c.x - b.x, c.y - b.y);
    const steps = s.hair ? 16 : Math.min(24, Math.max(n < 4 ? 7 : 4, Math.ceil(len / 0.05)));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push(s.straight
        ? { x: b.x + (c.x - b.x) * t, y: b.y + (c.y - b.y) * t, w: b.w + (c.w - b.w) * t }
        : { x: spline(a.x, b.x, c.x, d.x, t), y: spline(a.y, b.y, c.y, d.y, t), w: Math.max(0.001, spline(a.w, b.w, c.w, d.w, t)) });
    }
  }
  const z = at(n - 1);
  out.push(z);
  if (out.length === 1) out.push({ ...z, x: z.x + 0.002 });
  return out;
}

export type Mesh = { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; count: number };

/** Builds one mesh; `length` below is the painting time of the whole, used to choose a duration. */
export function mesh(gl: GL, strokes: Stroke[]): Mesh {
  const verts: number[] = [];
  const index: number[] = [];
  // Painting order: each step waits for the one before, longer strokes take longer.
  const sampled = strokes.map(sample);
  const lengths = sampled.map((pts) => pts.reduce((l, p, i) => (i ? l + Math.hypot(p.x - pts[i - 1]!.x, p.y - pts[i - 1]!.y) : 0), 0));
  const steps = strokes.map((s, i) => s.step ?? i);
  const order = [...new Set(steps)].sort((a, b) => a - b);
  const start = new Map<number, number>();
  const span = new Map<number, number>();
  let clock = 0;
  for (const step of order) {
    const need = Math.max(...strokes.map((s, i) => (steps[i] === step ? (0.12 + Math.sqrt(lengths[i]!)) * (s.slow ?? 1) : 0)));
    start.set(step, clock);
    span.set(step, need);
    clock += need * 1.12;
  }

  strokes.forEach((s, k) => {
    const pts = sampled[k]!;
    const len = lengths[k]!;
    const tone = s.tone ?? TONE.nong;
    const fade = s.fade ?? tone;
    const dry = s.dry ?? 0;
    const dryEnd = s.dryEnd ?? dry;
    const wet = s.wet ?? 0.4;
    const kind = s.kind === 'bare' ? 1 : s.kind === 'seal' ? 2 : 0;
    const flat = s.flat ?? [0, 0];
    const loaded = kind + Math.min(0.95, s.load ?? 0);
    const seed = s.seed ?? k + 1;
    const [t0, t1] = s.when ?? [start.get(steps[k]!)! / clock, (start.get(steps[k]!)! + span.get(steps[k]!)!) / clock];
    const lane = s.hair?.lane ?? 0;
    const [u0, u1] = s.hair ? [s.hair.from, s.hair.to] : [0, 1];
    const pad = 0.12;
    const base = verts.length / FLOATS;
    let arc = 0;
    const push = (p: Touch, nx: number, ny: number, a: number, u: number, ext: number) => {
      for (const side of [-1, 1])
        verts.push(p.x, p.y, nx, ny, a, len, side, p.w, tone + (fade - tone) * u, dry + (dryEnd - dry) * u, wet, loaded,
          t0 + (t1 - t0) * u, seed, u1 - u0, lane, u0 + (u1 - u0) * u, ext, flat[0], flat[1]);
    };
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      if (i) arc += Math.hypot(p.x - a.x, p.y - a.y);
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const [dx, dy] = [(b.x - a.x) / l, (b.y - a.y) / l];
      const u = len ? arc / len : 0;
      if (i === 0) {
        const e = (flat[0] ? 0 : p.w) + pad;
        push({ x: p.x - dx * e, y: p.y - dy * e, w: p.w }, -dy, dx, -e, 0, -e);
      }
      push(p, -dy, dx, arc, u, 0);
      if (i === pts.length - 1) {
        const e = (flat[1] ? 0 : p.w) + pad;
        push({ x: p.x + dx * e, y: p.y + dy * e, w: p.w }, -dy, dx, len + e, 1, e);
      }
    });
    const rows = pts.length + 2;
    for (let i = 0; i < rows - 1; i++) {
      const v = base + i * 2;
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  });

  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  for (let i = 0; i < 5; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, i * 16);
  }
  const ibo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, count: index.length };
}
export function freeMesh(gl: GL, m: Mesh) {
  gl.deleteVertexArray(m.vao);
  gl.deleteBuffer(m.vbo);
  gl.deleteBuffer(m.ibo);
}
