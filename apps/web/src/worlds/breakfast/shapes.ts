/**
 * The shapes the site draws. Sculptures come from models.bin, which `bake.ts` casts from models.ts;
 * splinters and puddles are small enough to make here.
 */
import { BufferAttribute, BufferGeometry } from 'three';
import { rng } from '../kit/timeline';
import file from './models.bin?url';

/** A curved, uneven splinter of something that was round and hollow. */
function shard() {
  const corners: [number, number][] = [[-0.52, -0.3], [0.02, -0.5], [0.54, -0.1], [0.3, 0.42], [-0.12, 0.5], [-0.42, 0.16]];
  const edge: [number, number][] = [];
  const r = rng('shard');
  corners.forEach(([x, z], i) => {
    const [u, v] = corners[(i + 1) % corners.length]!;
    for (let k = 0; k < 2; k++) edge.push([x + ((u - x) * k) / 2 + (r() - 0.5) * 0.05, z + ((v - z) * k) / 2 + (r() - 0.5) * 0.05]);
  });
  const n = edge.length, rings = [0.6, 1];
  const bow = (x: number, z: number) => 0.3 - (x * x + z * z) * 1.05;
  const pos: number[] = [], index: number[] = [];
  const thick = 0.085;
  // Outside, inside, and the broken edge, each with its own points so that the edge stays sharp.
  for (const side of [0, 1]) {
    const base = pos.length / 3;
    pos.push(0, bow(0, 0) - side * thick, 0);
    for (const q of rings) for (const [x, z] of edge) pos.push(x * q, bow(x * q, z * q) - side * thick, z * q);
    const tri = (a: number, b: number, d: number) => (side ? index.push(base + a, base + b, base + d) : index.push(base + a, base + d, base + b));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(0, 1 + i, 1 + j);
      for (let k = 0; k < rings.length - 1; k++) { const a = 1 + k * n; tri(a + i, a + n + i, a + j); tri(a + j, a + n + i, a + n + j); }
    }
  }
  const rim = pos.length / 3;
  for (const side of [0, 1]) for (const [x, z] of edge) pos.push(x, bow(x, z) - side * thick, z);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(rim + i, rim + j, rim + n + i, rim + j, rim + n + j, rim + n + i); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A thick liquid lying on cloth: uneven outline, rounded shoulder. Radius about 1, height about 1. */
function puddle(seed: string, wild: number, dome: number) {
  const r = rng(seed);
  const ph = Array.from({ length: 5 }, () => r() * 7);
  // Faster waves must stay small, or their hollows cancel the curve and liquid gets corners.
  const edge = (a: number) => 0.86 + wild * (0.09 * Math.sin(a + ph[4]!) + 0.09 * Math.sin(a * 2 + ph[0]!) + 0.045 * Math.sin(a * 3 + ph[1]!) + 0.012 * Math.sin(a * 5 + ph[2]!));
  const N = 52, rings = [0, 0.45, 0.75, 0.92, 1];
  const pos: number[] = [], index: number[] = [], rim: number[] = [];
  for (const q of rings) for (let i = 0; i < N; i++) {
    rim.push(q, 0);
    const a = (i / N) * Math.PI * 2;
    pos.push(Math.cos(a) * edge(a) * q, Math.pow(Math.max(0, 1 - q ** dome), 0.5), Math.sin(a) * edge(a) * q);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, a = k * N + i, b = k * N + j;
    index.push(a, b, a + N, b, b + N, a + N);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  // u: how far out, 0 in the middle, 1 at the edge.
  g.setAttribute('uv', new BufferAttribute(new Float32Array(rim), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}


/** The same form in three weights: for close shots, for play, and only for its shadow. */
export type Form = { near: BufferGeometry; play: BufferGeometry; shade: BufferGeometry };
export type Models = { forms: Record<string, Form>; shard: BufferGeometry; puddle: BufferGeometry; yolk: BufferGeometry };

/** Unpacks models.bin (see `bake.ts` for the layout). */
function unpack(data: ArrayBuffer): Record<string, Form> {
  const head = new DataView(data).getUint32(0, true);
  const list: { name: string; paints: number; points: number; box: number[]; index: [number, number, number]; at: number }[] = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head)));
  const body = 4 + head;
  const forms: Record<string, Form> = {};
  for (const m of list) {
    const n = m.points;
    let at = body + m.at;
    const take = <T,>(make: (offset: number) => T, bytes: number) => { const v = make(at); at += (bytes + 3) & ~3; return v; };
    const raw = take((o) => new Uint16Array(data, o, n * 3), n * 6);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = m.box[i % 3]! + (raw[i]! / 65535) * m.box[3 + (i % 3)]!;
    const position = new BufferAttribute(pos, 3);
    const normal = new BufferAttribute(take((o) => new Int8Array(data, o, n * 3), n * 3), 3, true);
    const uv = new BufferAttribute(take((o) => new Int16Array(data, o, n * 2), n * 4), 2, true);
    const paints = Array.from({ length: m.paints }, () => ({
      color: new BufferAttribute(take((o) => new Uint8Array(data, o, n * 3), n * 3), 3, true),
      surf: new BufferAttribute(take((o) => new Uint8Array(data, o, n * 4), n * 4), 4, true),
    }));
    const index = m.index.map((k) => take((o) => new BufferAttribute(new Uint16Array(data, o, k), 1), k * 2));
    paints.forEach(({ color, surf }, side) => {
      const make = (k: number) => {
        const g = new BufferGeometry();
        g.setAttribute('position', position);
        if (k < 2) {
          g.setAttribute('normal', normal);
          g.setAttribute('uv', uv);
          g.setAttribute('color', color);
          g.setAttribute('surf', surf);
        }
        g.setIndex(index[k]!);
        return g;
      };
      const [type, part] = m.name.split(':');
      forms[m.paints === 1 ? m.name : `${type}${'wb'[side]}:${part}`] = { near: make(0), play: make(1), shade: make(2) };
    });
  }
  return forms;
}

/** Fetched together with the world's code; the world itself starts at once. */
const packed = await fetch(file).then((r) => {
  if (!r.ok) throw new Error('The cupboard is empty');
  return new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
});
export const loadModels = (): Models => ({ forms: unpack(packed), shard: shard(), puddle: puddle('puddle', 1, 6), yolk: puddle('yolk', 0.75, 2.6) });
