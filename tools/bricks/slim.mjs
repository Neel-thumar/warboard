// Takes away the triangles of the baked room that nobody would miss. Run from the project root, between room.py and pack.py:
//   node tools/bricks/slim.mjs <baked folder>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
await MeshoptSimplifier.ready;
const dir = process.argv[2];
const read = (f, T) => { const b = readFileSync(`${dir}/${f}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
for (const name of ['soft', 'things', 'shell']) {
  if (!existsSync(`${dir}/${name}.idx`)) continue;
  const pos = read(`${name}.pos`, Float32Array), uv = read(`${name}.uv`, Float32Array), idx = read(`${name}.idx`, Uint32Array);
  // 0.03 squares = about a millimetre in the room; the bear is looked at from near.
  const [cut] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv, 2, [6, 6], null, 0, name === 'soft' ? 0.011 : 0.03, ['ErrorAbsolute']);
  const map = new Map();
  for (const v of cut) if (!map.has(v)) map.set(v, map.size);
  const keep = [...map.keys()];
  writeFileSync(`${dir}/${name}.slim.pos`, new Uint8Array(Float32Array.from(keep.flatMap((v) => [...pos.subarray(v * 3, v * 3 + 3)])).buffer));
  writeFileSync(`${dir}/${name}.slim.uv`, new Uint8Array(Float32Array.from(keep.flatMap((v) => [...uv.subarray(v * 2, v * 2 + 2)])).buffer));
  writeFileSync(`${dir}/${name}.slim.idx`, new Uint8Array(Uint32Array.from(cut, (v) => map.get(v)).buffer));
  console.log(name, 'triangles', idx.length / 3, '->', cut.length / 3);
}
