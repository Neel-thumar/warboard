/**
 * The paper workshop. Anything drawn is cut out along its own outline with a white margin, gets
 * thickness, creases and a back, and is put into one batch: the whole cast is a single draw call.
 */
import {
  BatchedMesh, BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DoubleSide, FloatType, LinearMipmapLinearFilter,
  Matrix4, MeshDepthMaterial, MeshLambertMaterial, RGBAFormat, ShapeUtils, SRGBColorSpace, Vector2, Vector3, type Material,
} from 'three';
import { rng } from '../kit/timeline';
import { Ink, PAPER, type Draw } from './ink';

export type CardSpec = {
  draw: Draw;
  /** Another print on the back (shares the outline). Default: the front again. */
  back?: Draw;
  /** [left, top, right, bottom] in drawing units, large enough for the art. */
  box: [number, number, number, number];
  /** White margin left by the scissors. */
  margin?: number;
  /** Atlas pixels per drawing unit. */
  res?: number;
  thick?: number;
  /** Creases: [x, z] in drawing units; the card is straight between them. */
  folds?: [number, number][];
  /** Keep only one side of the crease at x = 0. */
  side?: 'left' | 'right';
  /** Print directly on the page: no cutting, transparent. */
  decal?: boolean;
};
type Mesh = { pos: number[]; nor: number[]; uv: number[]; idx: number[] };
type P = [number, number];
type Cut = { spec: CardSpec; loops: P[][]; box: CardSpec['box']; cells: { x: number; y: number }[] };
export type Parts = [card: string, matrix: Matrix4][];


/** Marching squares with interpolation; loops with the inside on the left. */
function trace(alpha: Uint8ClampedArray, w: number, h: number): P[][] {
  const v = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : alpha[(y * w + x) * 4 + 3]! / 255);
  const next = new Map<number, number>();
  const key = (x: number, y: number, side: number) => // 0 top 1 right 2 bottom 3 left
    side === 0 ? ((y + 1) * (w + 2) + x + 1) * 2 : side === 2 ? ((y + 2) * (w + 2) + x + 1) * 2
      : side === 3 ? ((y + 1) * (w + 2) + x + 1) * 2 + 1 : ((y + 1) * (w + 2) + x + 2) * 2 + 1;
  const table: number[][] = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
  const wide = w + 2;
  const full = new Uint8Array(wide * (h + 2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[(y * w + x) * 4 + 3]! > 127) full[(y + 1) * wide + x + 1] = 1;
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const k = (y + 1) * wide + x + 1;
    const c = full[k]! | (full[k + 1]! << 1) | (full[k + wide + 1]! << 2) | (full[k + wide]! << 3);
    if (c === 0 || c === 15) continue;
    const t = table[c]!;
    for (let i = 0; i < t.length; i += 2) next.set(key(x, y, t[i]!), key(x, y, t[i + 1]!));
  }
  const point = (k: number): P => {
    const n = k >> 1;
    const x = (n % (w + 2)) - 1;
    const y = Math.floor(n / (w + 2)) - 1;
    const a = v(x, y);
    const b = k & 1 ? v(x, y + 1) : v(x + 1, y);
    const u = (0.5 - a) / (b - a || 1);
    return k & 1 ? [x, y + u] : [x + u, y];
  };
  const loops: P[][] = [];
  while (next.size) {
    const start = next.keys().next().value!;
    const loop: P[] = [];
    let k: number | undefined = start;
    while (k !== undefined && next.has(k)) {
      loop.push(point(k));
      const n: number = next.get(k)!;
      next.delete(k);
      k = n;
    }
    loops.push(loop);
  }
  return loops;
}
/** Scissors: long straight cuts instead of every pixel. */
function simplify(p: P[], tol: number): P[] {
  const keep = new Uint8Array(p.length);
  const run = (a: number, b: number) => {
    let far = 0;
    let at = -1;
    const [ax, ay] = p[a]!;
    const [bx, by] = p[b % p.length]!;
    const l = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = p[i]!;
      const d = l === 1 && ax === bx ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l;
      if (d > far) [far, at] = [d, i];
    }
    if (far > tol) {
      keep[at] = 1;
      run(a, at);
      run(at, b);
    }
  };
  const mid = p.length >> 1;
  keep[0] = keep[mid] = 1;
  run(0, mid);
  run(mid, p.length);
  return p.filter((_, i) => keep[i]);
}
const area = (p: P[]) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]!; return s + (x * b - a * y) / 2; }, 0);
/** Keeps the part of a polygon with sign * (coordinate - at) >= 0. */
function clip(p: P[], axis: 0 | 1, at: number, sign: number): P[] {
  const out: P[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!;
    const da = sign * (a[axis] - at);
    const db = sign * (b[axis] - at);
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const u = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
  });
  return out;
}

export class Slip {
  readonly m = new Matrix4();
  /** Curvature along the height and the width of the card. */
  bend = 0;
  curl = 0;
  /** 1 = as lit; lower is darker. */
  shade = 1;
  /** Torn: only the part between lo and hi, measured along `angle` in the figure's own space, is left. */
  lo = -99;
  hi = 99;
  angle = Math.PI / 2;
  /** Negative: a clean cut by scissors instead of a ragged tear. */
  seed = 0;
  /** Pressed together like a concertina, 0..1. */
  pleat = 0;
  /** Folded along the creases at 0.48 and 0.96, in radians; positive folds towards the front. */
  foldA = 0;
  foldB = 0;
  /** Screwed up into a ball, 0..1. */
  crush = 0;
  /** How far in front of the figure's own plane this card sits, so that all its cards fold as one. */
  layer = 0;
  /** Old creases that never quite go away. */
  creased = 0;
  /** Bleached towards the colour of the page; 2 shows the red lining instead. */
  fade = 0;
  on = true;
  constructor(readonly deck: Deck, readonly id: number, readonly card: string) {}
  remove() { this.deck.remove(this); }
}

const VERT = /* glsl */ `
uniform highp sampler2D slipTex;
varying vec2 vFig;
flat varying vec4 vTear;
flat varying float vShade;
flat varying vec3 vAge;
flat varying vec2 vFold;
vec4 slip(int k) { return texelFetch(slipTex, ivec2(k, int(getIndirectIndex(gl_DrawID))), 0); }
vec3 turned(vec3 p, float line, float a, float layer) {
  if (a == 0.0 || p.y <= line) return p;
  float dy = p.y - line, z = p.z + layer, c = cos(a), s = sin(a);
  // Folded paper lies on itself, not in itself.
  return vec3(p.x, line + dy * c - z * s, dy * s + z * c - layer + 0.05 * a / 3.1416);
}
vec3 folded(vec3 p, vec4 look, vec4 crease) {
  if (look.w > 0.0) {
    float a = look.w * 1.45, k = p.y / 0.24;
    p.z += (1.0 - abs(mod(k, 2.0) - 1.0)) * 0.24 * sin(a);
    p.y *= cos(a);
  }
  p = turned(p, 0.96, crease.y, crease.w);
  p = turned(p, 0.48, crease.x, crease.w);
  if (crease.z > 0.0) {
    vec3 ball = normalize(vec3(sin(p.x * 13.0 + p.y * 5.0 + 0.4), cos(p.y * 11.0 - p.x * 7.0), sin(p.y * 8.0 + p.x * 17.0 + 1.0)) + 0.01) * (0.17 + 0.07 * sin(p.x * 31.0 + p.y * 23.0));
    float early = sin(crease.z * 3.1416) * 0.16;
    p = mix(p, ball + vec3(0.0, 0.2, 0.0), crease.z * crease.z) + early * vec3(sin(p.y * 14.0), 0.0, cos(p.x * 16.0 + p.y * 9.0));
  }
  return p;
}
`;
const FRAG = /* glsl */ `
varying vec2 vFig;
flat varying vec4 vTear;
flat varying float vShade;
flat varying vec3 vAge;
flat varying vec2 vFold;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f) - 0.5; }
/** Distances from the two torn edges; negative = gone. */
vec2 torn() {
  vec2 n = vec2(cos(vTear.z), sin(vTear.z));
  float t = dot(vFig, vec2(-n.y, n.x)) + vTear.w;
  float d = dot(vFig, n) + (vTear.w < 0.0 ? 0.0 : n1(t * 5.0) * 0.12 + n1(t * 17.0) * 0.045 + n1(t * 60.0) * 0.016);
  return vec2(d - vTear.x, vTear.y - d);
}
`;

export class Deck {
  mesh!: BatchedMesh;
  private readonly cuts = new Map<string, Cut>();
  private readonly geometry = new Map<string, number>();
  private readonly meshes = new Map<string, Mesh>();
  private readonly groups = new Map<string, Parts>();
  private readonly twins = new Map<string, string>();
  private readonly slips = new Set<Slip>();
  private readonly data: DataTexture;
  canvas!: HTMLCanvasElement;
  private white: P = [0, 0];

  private readonly material: MeshLambertMaterial;
  private readonly depth: MeshDepthMaterial | null = null;

  constructor(private readonly slots: number, private readonly decals = false) {
    this.data = new DataTexture(new Float32Array(slots * 16), 4, slots, RGBAFormat, FloatType);
    this.material = new MeshLambertMaterial({ map: new DataTexture(new Uint8Array(4), 1, 1), side: DoubleSide, transparent: decals, depthWrite: !decals });
    this.patch(this.material, true);
    if (!decals) this.patch((this.depth = new MeshDepthMaterial({ side: DoubleSide })), false);
  }
  /** One empty card, so that the graphics card can build the programs while the real ones are being cut. */
  sample() {
    const geo = new BufferGeometry();
    for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) geo.setAttribute(name, new BufferAttribute(new Float32Array(3 * n), n));
    geo.setIndex([0, 1, 2]);
    const mesh = new BatchedMesh(1, 3, 3, this.material);
    mesh.addInstance(mesh.addGeometry(geo));
    mesh.receiveShadow = true;
    mesh.castShadow = !this.decals;
    return mesh;
  }

  add(name: string, spec: CardSpec) {
    const [x0, y0, x1, y1] = spec.box;
    if (this.decals) {
      this.cuts.set(name, { spec, box: spec.box, loops: [[[x0, y0], [x0, y1], [x1, y1], [x1, y0]]], cells: [] });
      return;
    }
    const m = spec.margin ?? 3.4;
    const TRACE = Math.min(1.15, 460 / (x1 - x0));
    const w = Math.ceil((x1 - x0 + m * 4) * TRACE);
    const h = Math.ceil((y1 - y0 + m * 4) * TRACE);
    const ox = -x0 + m * 2;
    const oy = -y0 + m * 2;
    const make = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const art = make();
    const g = art.getContext('2d', { willReadFrequently: true })!;
    g.scale(TRACE, TRACE);
    g.translate(ox, oy);
    spec.draw(new Ink(g));
    const fat = make();
    const f = fat.getContext('2d', { willReadFrequently: true })!;
    for (let i = 0; i < 10; i++) f.drawImage(art, Math.cos(i * 0.6283) * m * TRACE, Math.sin(i * 0.6283) * m * TRACE);
    f.drawImage(art, 0, 0);
    const loops = trace(f.getImageData(0, 0, w, h).data, w, h)
      .map((l) => l.map(([x, y]): P => [x / TRACE - ox, y / TRACE - oy]))
      // y grows downwards, so an outer loop (inside on the left) has a negative area.
      .filter((l) => area(l) < -40)
      .map((l) => simplify(l, 0.4))
      .map((l) => (spec.side ? clip(l, 0, 0, spec.side === 'left' ? -1 : 1) : l))
      .filter((l) => l.length > 2);
    const all = loops.flat();
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    this.cuts.set(name, { spec, loops, cells: [], box: [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1] });
  }
  /** The same card with its two prints exchanged, for figures that have turned round. */
  twin(name: string, of: string) { this.twins.set(name, of); }
  /** One solid object folded from several cards. */
  build(name: string, parts: Parts) { this.groups.set(name, parts); }

  /** Prints the sheet and cuts everything. */
  has(name: string) { return this.geometry.has(name); }
  finish(size: number, anisotropy: number) {
    const canvas = (this.canvas = document.createElement('canvas'));
    const cells: { cut: Cut; draw: Draw; w: number; h: number }[] = [];
    for (const cut of this.cuts.values()) {
      const r = cut.spec.res ?? 2.1;
      const w = Math.ceil((cut.box[2] - cut.box[0]) * r) + 6;
      const h = Math.ceil((cut.box[3] - cut.box[1]) * r) + 6;
      cells.push({ cut, draw: cut.spec.draw, w, h });
      if (cut.spec.back) cells.push({ cut, draw: cut.spec.back, w, h });
    }
    let x = 12;
    let y = 0;
    let row = 0;
    const order = [...cells].sort((a, b) => b.h - a.h);
    const place = new Map<object, P>();
    for (const c of order) {
      if (x + c.w > size) {
        x = 0;
        y += row;
        row = 0;
      }
      place.set(c, [x, y]);
      x += c.w;
      row = Math.max(row, c.h);
    }
    canvas.width = size;
    canvas.height = Math.ceil((y + row) / 256) * 256;
    // Drawn by the processor: a sheet painted on the graphics card is only finished inside the first frame, and stalls it.
    const g = canvas.getContext('2d', { willReadFrequently: true, alpha: this.decals })!;
    if (!this.decals) {
      g.fillStyle = PAPER;
      g.fillRect(0, 0, size, canvas.height);
    }
    for (const c of cells) {
      const [cx, cy] = place.get(c)!;
      c.cut.cells.push({ x: cx + 3, y: cy + 3 });
      const r = c.cut.spec.res ?? 2.1;
      g.save();
      g.beginPath();
      g.rect(cx, cy, c.w, c.h);
      g.clip();
      g.translate(cx + 3, cy + 3);
      g.scale(r, r);
      g.translate(-c.cut.box[0], -c.cut.box[1]);
      c.draw(new Ink(g));
      g.restore();
    }
    if (!this.decals) fibres(g, size, canvas.height);
    this.white = [5 / size, 1 - 5 / canvas.height];

    for (const [name, cut] of this.cuts) this.meshes.set(name, this.cutOut(cut));
    for (const [name, of] of this.twins) {
      const cut = this.cuts.get(of)!;
      this.meshes.set(name, this.cutOut({ ...cut, cells: [...cut.cells].reverse() }));
    }
    for (const [name, parts] of this.groups) this.meshes.set(name, join(parts.map(([n, m]) => [this.meshes.get(n)!, m])));
    let verts = 0;
    let index = 0;
    for (const m of this.meshes.values()) {
      verts += m.pos.length / 3;
      index += m.idx.length;
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = anisotropy;
    map.minFilter = LinearMipmapLinearFilter;
    this.material.map!.dispose();
    this.material.map = map;
    this.mesh = new BatchedMesh(this.slots, verts, index, this.material);
    this.mesh.frustumCulled = this.mesh.perObjectFrustumCulled = this.mesh.sortObjects = false;
    this.mesh.receiveShadow = true;
    if (!this.decals) {
      this.mesh.castShadow = true;
      this.mesh.customDepthMaterial = this.depth!;
    } else this.mesh.renderOrder = 2;
    for (const [name, m] of this.meshes) {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(m.pos), 3));
      geo.setAttribute('normal', new BufferAttribute(new Float32Array(m.nor), 3));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(m.uv), 2));
      geo.setIndex(m.idx);
      this.geometry.set(name, this.mesh.addGeometry(geo));
    }
  }

  private patch(material: Material, lit: boolean) {
    material.onBeforeCompile = (s) => {
      s.uniforms.slipTex = { value: this.data };
      s.vertexShader = s.vertexShader
        .replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERT}`)
        .replace('#include <beginnormal_vertex>', lit ? `#include <beginnormal_vertex>
          vec4 bent = slip(0);
          objectNormal = normalize(objectNormal - vec3(2.0 * bent.y * position.x, 2.0 * bent.x * position.y, 0.0) * objectNormal.z);` : '#include <beginnormal_vertex>')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 look = slip(0);
          vTear = slip(1);
          vShade = look.z;
          vFig = position.xy;
          vec4 crease = slip(2);
          vec4 age = slip(3);
          vFold = crease.xy;
          vAge = vec3(age.xy, look.w + abs(crease.x) + abs(crease.y) + crease.z);
          transformed.z += look.x * position.y * position.y + look.y * position.x * position.x;
          transformed = folded(transformed, look, crease);`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG}`)
        .replace('#include <map_fragment>', `
          float white = 0.0;
          if (vTear.x > -50.0 || vTear.y < 50.0) {
            vec2 e = torn();
            if (min(e.x, e.y) < 0.0) discard;
            float w = 0.035 + 0.05 * (n1(vFig.x * 23.0 + vFig.y * 9.0) + 0.5);
            white = 1.0 - smoothstep(w * 0.8, w, min(e.x * 1.0, e.y * 1.6));
          }
          #include <map_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.94, 0.86), white);
          // The back of a folded sheet is bare paper.
          if ((abs(vFold.x) > 1.57 && vFig.y > 0.48) || (abs(vFold.y) > 1.57 && vFig.y > 0.96)) diffuseColor.rgb = vec3(0.86, 0.82, 0.73);
          if (vAge.x > 0.0) {
            vec2 f = abs(vec2(vFig.y - 0.48, vFig.y - 0.96) + 0.004 * sin(vFig.x * 40.0));
            float fold = min(f.x, f.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.89, 0.8), vAge.x * 0.75 * (1.0 - smoothstep(0.008, 0.017, fold)));
            diffuseColor.rgb *= 1.0 - vAge.x * 0.22 * smoothstep(0.012, 0.02, fold) * (1.0 - smoothstep(0.02, 0.09, fold));
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vAge.y > 1.5 ? vec3(0.5, 0.06, 0.03) * (0.86 + 0.14 * step(0.5, fract((vFig.x + vFig.y) * 9.0))) : vec3(0.72, 0.68, 0.58), min(1.0, vAge.y));
          ${!lit ? '' : this.decals ? 'diffuseColor.a *= vShade;' : 'diffuseColor.rgb *= vShade;'}`)
        // Folded paper has facets, not curves.
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          if (vAge.z > 0.001) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));`);
    };
    material.customProgramCacheKey = () => `paper-card-${lit}-${this.decals}`;
  }

  private cutOut({ spec, loops, box, cells }: Cut): Mesh {
    const out: Mesh = { pos: [], nor: [], uv: [], idx: [] };
    const r = spec.res ?? 2.1;
    const t = this.decals ? 0 : (spec.thick ?? 0.036) / 2;
    const folds = spec.folds ?? [];
    const lift = (x: number) => {
      if (!folds.length) return 0;
      if (x <= folds[0]![0]) return folds[0]![1];
      for (let i = 1; i < folds.length; i++) {
        const [a, za] = folds[i - 1]!;
        const [b, zb] = folds[i]!;
        if (x <= b) return za + ((zb - za) * (x - a)) / (b - a);
      }
      return folds.at(-1)![1];
    };
    const add = (x: number, y: number, z: number, n: number[], uv: P) => {
      out.pos.push(x / 100, -y / 100, z);
      out.nor.push(...n);
      out.uv.push(...uv);
      return out.pos.length / 3 - 1;
    };
    const uvAt = (x: number, y: number, cell = cells[0]!): P =>
      [(cell.x + (x - box[0]) * r) / this.canvas.width, 1 - (cell.y + (y - box[1]) * r) / this.canvas.height];
    const inner = folds.slice(1, -1).map((f) => f[0]);
    const bands: number[] = [];
    if (!this.decals) for (let y = Math.ceil(box[1] / 24) * 24; y < box[3]; y += 24) bands.push(y);
    for (const loop of loops) {
      let strips = [loop];
      const split = (axis: 0 | 1, at: number) => { strips = strips.flatMap((p) => [clip(p, axis, at, 1), clip(p, axis, at, -1)]).filter((p) => p.length > 2 && Math.abs(area(p)) > 0.05); };
      inner.forEach((x) => split(0, x));
      bands.forEach((y) => split(1, y));
      for (const p of strips) {
        const mid = p.reduce((s, q) => s + q[0], 0) / p.length;
        const slope = (lift(mid + 0.01) - lift(mid - 0.01)) / 0.02;
        const l = Math.hypot(1, slope);
        const tris = ShapeUtils.triangulateShape(p.map(([x, y]) => new Vector2(x, -y)), []);
        for (const side of this.decals ? [1] : [1, -1]) {
          const cell = side < 0 ? cells[1] ?? cells[0]! : cells[0]!;
          const base = p.map(([x, y]) => add(x, y, lift(x) / 100 + t * side, [(-slope / l) * side, 0, side / l], uvAt(x, y, cell)));
          for (const [a, b, c] of tris as [number, number, number][]) out.idx.push(...(side > 0 ? [base[a]!, base[b]!, base[c]!] : [base[a]!, base[c]!, base[b]!]));
        }
      }
      if (this.decals) continue;
      // The cut edge, in unprinted card.
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length]!;
        const cuts = [0, ...inner.map((x) => (x - a[0]) / (b[0] - a[0])), ...bands.map((y) => (y - a[1]) / (b[1] - a[1])), 1].filter((u) => u >= 0 && u <= 1).sort((p, q) => p - q);
        const n = [-(b[1] - a[1]), -(b[0] - a[0]), 0];
        const l = Math.hypot(n[0]!, n[1]!) || 1;
        for (let k = 1; k < cuts.length; k++) {
          const q = [cuts[k - 1]!, cuts[k]!].map((u): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
          const v = [1, -1].flatMap((side) => q.map(([x, y]) => add(x, y, lift(x) / 100 + t * side, [n[0]! / l, n[1]! / l, 0], this.white)));
          out.idx.push(v[0]!, v[2]!, v[1]!, v[1]!, v[2]!, v[3]!);
        }
      });
    }
    return out;
  }

  deal(card: string): Slip {
    const cut = this.geometry.get(card);
    if (cut === undefined) throw new Error(`No such card: ${card}`);
    const slip = new Slip(this, this.mesh.addInstance(cut), card);
    this.slips.add(slip);
    return slip;
  }
  remove(slip: Slip) {
    if (this.slips.delete(slip)) this.mesh.deleteInstance(slip.id);
  }
  /** Copies every card's place and shape to the graphics card. */
  flush() {
    const d = this.data.image.data as Float32Array;
    for (const s of this.slips) {
      if (this.mesh.getVisibleAt(s.id) !== s.on) this.mesh.setVisibleAt(s.id, s.on);
      if (!s.on) continue;
      this.mesh.setMatrixAt(s.id, s.m);
      d.set([s.bend, s.curl, s.shade, s.pleat, s.lo, s.hi, s.angle, s.seed, s.foldA, s.foldB, s.crush, s.layer, s.creased, s.fade, 0, 0], s.id * 16);
    }
    this.data.needsUpdate = true;
  }
}

function join(parts: [Mesh, Matrix4][]): Mesh {
  const out: Mesh = { pos: [], nor: [], uv: [], idx: [] };
  const v = new Vector3();
  for (const [m, matrix] of parts) {
    const base = out.pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      v.fromArray(m.pos, i).applyMatrix4(matrix);
      out.pos.push(v.x, v.y, v.z);
      v.fromArray(m.nor, i).transformDirection(matrix);
      out.nor.push(v.x, v.y, v.z);
    }
    out.uv.push(...m.uv);
    out.idx.push(...m.idx.map((i) => i + base));
  }
  return out;
}

let grain: HTMLCanvasElement | undefined;
/** Uneven pulp and a few long fibres, multiplied over a print. */
export function fibres(g: CanvasRenderingContext2D, w: number, h: number, strength = 1) {
  if (!grain) {
    grain = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const n = grain.getContext('2d')!;
    const r = rng('pulp');
    const image = n.createImageData(256, 256);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 238 + r() * 17;
      image.data.set([v, v, v - 2, 255], i);
    }
    n.putImageData(image, 0, 0);
    n.lineWidth = 0.7;
    for (let i = 0; i < 90; i++) {
      n.strokeStyle = r() < 0.6 ? 'rgba(90,80,60,.13)' : 'rgba(255,255,255,.35)';
      const [x, y, a] = [r() * 256, r() * 256, r() * 7];
      n.beginPath();
      n.moveTo(x, y);
      n.quadraticCurveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8, x + Math.cos(a + 0.7) * 15, y + Math.sin(a + 0.7) * 15);
      n.stroke();
    }
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = strength;
  g.fillStyle = g.createPattern(grain, 'repeat')!;
  g.fillRect(0, 0, w, h);
  g.restore();
}
