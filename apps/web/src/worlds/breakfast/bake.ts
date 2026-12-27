// @ts-nocheck: a tool for Node, not part of the site.
/**
 * Casts models.ts into models.bin. Run it from the project root after changing models.ts or geo.ts:
 *   npx esbuild apps/web/src/worlds/breakfast/bake.ts --bundle --platform=node --format=esm --packages=external \
 *     --outfile=node_modules/.cache/bake.mjs && node node_modules/.cache/bake.mjs
 * Layout: uint32 length of a JSON list, the list, then per form (each block padded to 4 bytes): positions u16x3 in
 * the box, normals i8x3, uv i16x2, per paint colour u8x3 (square root) and surf u8x4, then three index lists u16.
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { castAll } from './models';

await MeshoptSimplifier.ready;
const list: object[] = [], blocks: Uint8Array[] = [];
let size = 0, total = [0, 0, 0];
/** Largest error allowed for close shots, for play and for shadows, in squares. */
const ERROR = [0.004, 0.0085, 0.02];

for (const [name, paints] of Object.entries(castAll())) {
  const g = paints[0];
  const n = g.getAttribute('position').count;
  const pos = g.getAttribute('position').array as Float32Array, nor = g.getAttribute('normal').array as Float32Array;
  const big = name.startsWith('x:') && !['x:towel', 'x:brush'].includes(name) ? 3 : 1;
  const wide = 3 + paints.length * 4;
  const attrs = new Float32Array(n * wide);
  for (let i = 0; i < n; i++) {
    attrs.set(nor.subarray(i * 3, i * 3 + 3), i * wide);
    paints.forEach((p, k) => {
      const c = p!.getAttribute('color'), s = p!.getAttribute('surf');
      attrs.set([Math.sqrt(c.getX(i)), Math.sqrt(c.getY(i)), Math.sqrt(c.getZ(i)), s.getW(i)], i * wide + 3 + k * 4);
    });
  }
  const weights = Array.from({ length: wide }, (_, i) => (i < 3 ? 0.35 : (i - 3) % 4 === 3 ? 0.25 : 0.55));
  const index = Uint32Array.from(g.index!.array);
  const cuts = ERROR.map((e, k) => {
    // Positions decide for shadows; for the eye, shading and paint count too.
    const [out] = k === 2
      ? MeshoptSimplifier.simplify(weldPoints(index, pos), pos, 3, 0, e * big, ['ErrorAbsolute'])
      : MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, attrs, wide, weights, null, 0, (k === 0 && name === 'x:head' ? 0.0045 : e * big) as number, ['ErrorAbsolute']);
    return out as Uint32Array;
  });
  // Keep only the points that are still used.
  const map = new Map<number, number>();
  for (const c of cuts) for (const v of c) if (!map.has(v)) map.set(v, map.size);
  const keep = [...map.keys()], m = keep.length;
  if (m > 65535) throw new Error(name);
  const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9];
  for (const v of keep) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, pos[v * 3 + a]!); hi[a] = Math.max(hi[a]!, pos[v * 3 + a]!); }
  const start = size;
  const add = (b: ArrayBufferView) => {
    const pad = new Uint8Array((b.byteLength + 3) & ~3);
    pad.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
    blocks.push(pad);
    size += pad.length;
  };
  const uv = g.getAttribute('uv');
  add(Uint16Array.from(keep.flatMap((v) => [0, 1, 2].map((a) => Math.round(((pos[v * 3 + a]! - lo[a]!) / (hi[a]! - lo[a]! || 1)) * 65535)))));
  add(Int8Array.from(keep.flatMap((v) => [0, 1, 2].map((a) => Math.round(nor[v * 3 + a]! * 127)))));
  add(Int16Array.from(keep.flatMap((v) => [uv.getX(v), uv.getY(v)].map((x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)))));
  for (const p of paints) {
    const c = p!.getAttribute('color'), s = p!.getAttribute('surf');
    add(Uint8Array.from(keep.flatMap((v) => [c.getX(v), c.getY(v), c.getZ(v)].map((x) => Math.round(Math.sqrt(x) * 255)))));
    add(Uint8Array.from(keep.flatMap((v) => [s.getX(v), s.getY(v), s.getZ(v), s.getW(v)].map((x) => Math.round(Math.min(1, x) * 255)))));
  }
  for (const c of cuts) add(Uint16Array.from(c, (v) => map.get(v)!));
  list.push({ name, paints: paints.length, points: m, box: [...lo, ...hi.map((h, a) => h - lo[a]!)].map((x) => +x.toFixed(5)), index: cuts.map((c) => c.length), at: start });
  console.log(name.padEnd(12), 'dense', index.length / 3, '->', cuts.map((c) => c.length / 3).join(' / '), 'points', m);
  total = total.map((t, i) => t + cuts[i]!.length / 3);
}

/** Shadows do not care about seams: points in the same place become one. */
function weldPoints(index: Uint32Array, pos: Float32Array) {
  const seen = new Map<string, number>();
  const same = (v: number) => {
    const k = [0, 1, 2].map((a) => Math.round(pos[v * 3 + a]! * 5000)).join();
    if (!seen.has(k)) seen.set(k, v);
    return seen.get(k)!;
  };
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [same(index[i]!), same(index[i + 1]!), same(index[i + 2]!)];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return Uint32Array.from(out);
}

let json = JSON.stringify(list);
while ((json.length + 4) % 4) json += ' ';
const head = new Uint8Array(4 + json.length);
new DataView(head.buffer).setUint32(0, json.length, true);
head.set(new TextEncoder().encode(json), 4);
const all = Buffer.concat([head, ...blocks]), zip = gzipSync(all, { level: 9 });
writeFileSync('apps/web/src/worlds/breakfast/models.bin', zip);
console.log('triangles', total.join(' / '), 'bytes', all.length, 'zipped', zip.length);
