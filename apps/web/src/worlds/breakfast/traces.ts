/** What stays on the cloth. The same capture always leaves the same mess, so refresh and review rebuild it. */
import { Color, Euler, Object3D, Vector3 } from 'three';
import type { Beat, Color as Side } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import type { Props } from './actors';

export type Bit = {
  node: Object3D;
  key: string;
  tint?: Color;
  /** Liquids grow, everything else flies. */
  wet: boolean;
  /** Rest pose. */
  pos: Vector3;
  rot: Euler;
  scale: Vector3;
  /** 0..1, for varied timing. */
  luck: number;
};
export type Trace = { ply: number; bits: Bit[] };

const YOLK = new Color('#e98a08'), EGGWHITE = new Color('#f3efe2'), MILK = new Color('#f4eee0'), TEA = new Color('#43240d'), PEPPER = new Color('#231d1a');
const GLAZE: Record<Side, Color> = { w: new Color('#efece2'), b: new Color('#17191d') };
const TRIM: Record<Side, Color> = { w: new Color('#1c4096'), b: new Color('#b0673a') };
const SHELL: Record<Side, Color> = { w: new Color('#f1e1cb'), b: new Color('#5a2f1c') };
const CRUST = new Color('#a9682f');

export function traceOf(beat: Beat): Trace {
  const bits: Bit[] = [];
  const cap = beat.capture!;
  const r = rng(`${beat.ply}${cap.id}${cap.square}`);
  const c = at(cap.square);
  const side = cap.id[0] as Side, foe: Side = side === 'w' ? 'b' : 'w';
  const put = (key: string, x: number, y: number, z: number, scale: number | [number, number, number], rot: [number, number, number], tint?: Color, wet = false) => {
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    const bit: Bit = { node: new Object3D(), key, tint, wet, pos: new Vector3(c.x + x, y, c.z + z), rot: new Euler(...rot), scale: s, luck: r() };
    settle(bit);
    bits.push(bit);
  };
  /** Things come to rest around the edge of the square, where the next piece leaves them visible. */
  const around = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d];
  const shards = (n: number, size: number, tint: Color, trim?: Color) => {
    const a0 = r() * 6.3;
    for (let i = 0; i < n; i++) {
      const [x, z] = around(a0 + ((i + r() * 0.7) / n) * 6.3, 0.34 + r() * 0.16);
      const s = size * (0.6 + r() * 0.7);
      put('shard', x, s * 0.1, z, [s, s * 0.9, s * (0.6 + r() * 0.5)], [r() < 0.35 ? 2.7 + r() * 0.5 : (r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.4], trim && i % 4 === 1 ? trim : tint);
    }
  };
  const crumbs = (n: number, tint: Color, size = 0.035, reach = 0.5) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = around(r() * 6.3, reach * Math.sqrt(0.2 + r() * 0.8));
      const s = size * (0.5 + r() * 0.9);
      put('crumb', x, s * 0.2, z, s, [r() * 3, r() * 6, r() * 3], tint);
    }
  };
  const pool = (tint: Color, size: number, x: number, z: number, height = 0.02, film = false) =>
    put(film ? 'film' : tint === YOLK ? 'yolk' : 'wet', x, 0.006, z, [size, height, size * (0.8 + r() * 0.3)], [0, r() * 6.3, 0], tint, true);

  // Where the mess leans: away from the one who struck, so the winner stands beside it and not on it.
  const from = at(beat.from);
  const l = Math.hypot(c.x - from.x, c.z - from.z) || 1;
  const dx = (c.x - from.x) / l, dz = (c.z - from.z) / l;
  // To the side the usual viewer sees; a tall winner would hide it on the other.
  const flip = Math.abs(dx) > 0.1 ? dx > 0 : r() < 0.5;
  const [sx, sz] = flip ? [-dz, dx] : [dz, -dx];
  const out = (f: number, s: number): [number, number] => [dx * f + sx * s, dz * f + sz * s];

  switch (cap.type) {
    case 'p': {
      const [x, z] = out(0.06, 0.36);
      pool(EGGWHITE, 0.43, x, z, 0.014, true);
      pool(YOLK, 0.29, x + sx * 0.05, z + sz * 0.05, 0.085);
      const [hx, hz] = out(-0.3, 0.44);
      put(`p${side}:torn`, hx, 0.13, hz, 0.86, [1.35 * (sz || 0.4), r() * 2, -1.35 * (sx || 0.4)]);
      shards(5, 0.16, SHELL[side]);
      shards(4, 0.2, GLAZE[side], TRIM[side]);
      break;
    }
    case 'n': pool(MILK, 0.5, dx * 0.1, dz * 0.1, 0.018); shards(9, 0.3, GLAZE[side], TRIM[side]); break;
    case 'b': shards(8, 0.24, GLAZE[side], TRIM[side]); crumbs(34, PEPPER, 0.03, 0.62); { const [x, z] = out(0.2, 0.36); put(`b${side}:cap`, x + 0, 0.14, z, 0.7, [1.5, 0, r() * 6], undefined); } break;
    case 'r': {
      shards(9, 0.3, GLAZE[side], TRIM[side]);
      const [x, z] = out(0.12, 0.38);
      put(`r${side}:slice`, x, 0.04, z, 0.95, [-Math.PI / 2, 0, r() * 6]);
      crumbs(20, CRUST);
      break;
    }
    case 'q': {
      pool(TEA, 0.56, 0, 0, 0.012);
      shards(9, 0.32, GLAZE[side], TRIM[side]);
      const [x, z] = out(0.24, 0.4);
      put(`q${side}:lid`, x, 0.15, z, 0.82, [1.25, r() * 6, 0]);
      break;
    }
  }
  // The striker's own weapon stays too.
  if (beat.piece === 'r') {
    const [x, z] = out(0.2, -0.36);
    put(`r${foe}:slice`, x, 0.036, z, 0.92, [-Math.PI / 2, 0, r() * 6.3]);
    crumbs(12, CRUST);
  }
  if (beat.piece === 'b') crumbs(18, PEPPER, 0.024, 0.55);
  return { ply: beat.ply, bits };
}

export function settle(b: Bit) {
  b.node.visible = true;
  b.node.position.copy(b.pos);
  b.node.rotation.copy(b.rot);
  b.node.scale.copy(b.scale);
}
export function drawBits(bits: Bit[], props: Props) {
  for (const b of bits) {
    if (!b.node.visible) continue;
    b.node.updateMatrixWorld(true);
    props.draw(b.key, b.node.matrixWorld, b.tint);
  }
}
