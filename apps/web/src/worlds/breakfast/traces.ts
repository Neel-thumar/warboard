/**
 * What stays on the cloth. The same game always leaves the same mess, so refresh and review rebuild it.
 * A fresh loss lies where it happened. Two losses or seven moves later it is swept home: a stain stays on the square, and the
 * remains join the row at the edge of the table, on the side they fought for.
 */
import { Color, Euler, Object3D, Vector3 } from 'three';
import type { Beat, Color as Side } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import type { Props } from './actors';

type Pose = { key: string; pos: Vector3; rot: Euler; scale: Vector3 };
export type Bit = Pose & {
  node: Object3D;
  tint?: Color | undefined;
  /** Liquids grow, everything else flies. */
  wet: boolean;
  /** Where it goes when it is swept up; null = thrown away; undefined = stays. */
  away?: Pose | null;
  swept: boolean;
  /** Shell left by a hatching, not by a fight. */
  hatch?: boolean;
  /** 0..1, for varied timing. */
  luck: number;
};
export type Trace = { ply: number; bits: Bit[]; swept: boolean };

export const YOLK = new Color('#e98a08'), EGGWHITE = new Color('#f3efe2'), MILK = new Color('#f4eee0'), TEA = new Color('#43240d'), PEPPER = new Color('#231d1a'), JAM = new Color('#a3101a');
const GLAZE: Record<Side, Color> = { w: new Color('#efece2'), b: new Color('#17191d') };
const TRIM: Record<Side, Color> = { w: new Color('#1c4096'), b: new Color('#b0673a') };
const SHELL: Record<Side, Color> = { w: new Color('#f1e1cb'), b: new Color('#5a2f1c') };
const CRUST = new Color('#a9682f');

/** Which of its two ways a piece uses: always the other one than last time. */
export function variantOf(beats: readonly Beat[], i: number): 0 | 1 {
  const type = beats[i]!.piece;
  let n = rng(beats[0]!.san + type)() < 0.5 ? 1 : 0;
  for (let k = 0; k < i; k++) if (beats[k]!.capture && beats[k]!.piece === type) n++;
  return (n % 2) as 0 | 1;
}

export const isTrace = (b: Beat) => !!(b.capture || b.promotion);

/** All traces of a game so far, the older ones already swept. */
export function tracesOf(past: readonly Beat[]): Trace[] {
  const list = past.flatMap((b, i) => (isTrace(b) ? [traceOf(past, i)] : []));
  const square = (t: Trace) => { const b = past[t.ply - past[0]!.ply]!; return b.capture?.square ?? b.to; };
  list.forEach((t, i) => {
    const later = list.slice(i + 1);
    t.swept = later.length >= 2 || past.at(-1)!.ply - t.ply > 6 || later.some((o) => square(o) === square(t));
    // Old stains under newer ones are washed out.
    if (later.filter((o) => square(o) === square(t)).length > 1) for (const b of t.bits) if (b.wet) b.away = null;
    for (const b of t.bits) settle(b, t.swept);
  });
  return list;
}

/** The mess of one beat. `past` must reach back to the first move. */
export function traceOf(past: readonly Beat[], i: number): Trace {
  const beat = past[i]!;
  const bits: Bit[] = [];
  const r = rng(`${beat.ply}${beat.id}${beat.to}`);
  const variant = beat.capture ? variantOf(past, i) : 0;
  let c = at(beat.capture?.square ?? beat.to);
  const side = (beat.capture?.id[0] ?? beat.color) as Side, foe = beat.color;
  // The place in the row at home.
  const slot = past.slice(0, i).filter((b) => (b.capture && b.capture.id[0] === side) || (b.promotion && b.color === side)).length;
  const home = new Vector3(-3.72 + slot * 0.5, 0, side === 'w' ? 4.37 : -4.37);
  let kept = 0;
  const put = (key: string, x: number, y: number, z: number, scale: number | [number, number, number], rot: [number, number, number], tint?: Color, wet = false, away?: 'keep' | 'home') => {
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    const bit: Bit = { node: new Object3D(), key, tint, wet, swept: false, pos: new Vector3(c.x + x, y, c.z + z), rot: new Euler(...rot), scale: s, luck: r() };
    if (wet) bit.away = { key: 'stain', pos: bit.pos, rot: bit.rot, scale: new Vector3(s.x * 0.8, 0.002, s.z * 0.8) };
    else if (away === 'home') bit.away = { key, pos: home.clone().add(new Vector3(0, y * 0.6, 0)), rot: bit.rot, scale: s.clone().multiplyScalar(0.62) };
    else if (away === 'keep') bit.away = { key, pos: bit.pos, rot: bit.rot, scale: s };
    else if (key === 'shard' && kept < 3) {
      const a = kept++ * 2.1 + r();
      bit.away = { key, pos: home.clone().add(new Vector3(Math.cos(a) * 0.17, s.y * 0.06, Math.sin(a) * 0.09)), rot: bit.rot, scale: s.clone().multiplyScalar(0.55) };
    } else bit.away = null;
    bits.push(bit);
    return bit;
  };
  /** Things come to rest around the edge of the square, where the next piece leaves them visible. */
  const around = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d];
  const shards = (n: number, size: number, tint: Color, trim?: Color) => {
    const a0 = r() * 6.3;
    for (let k = 0; k < n; k++) {
      const [x, z] = around(a0 + ((k + r() * 0.7) / n) * 6.3, 0.34 + r() * 0.15);
      const s = size * (0.6 + r() * 0.6);
      put('shard', x, s * 0.1, z, [s, s * 0.9, s * (0.6 + r() * 0.5)], [r() < 0.35 ? 2.7 + r() * 0.5 : (r() - 0.5) * 0.5, r() * 6.3, (r() - 0.5) * 0.4], trim && k % 4 === 1 ? trim : tint);
    }
  };
  const crumbs = (n: number, tint: Color, size = 0.035, reach = 0.5) => {
    for (let k = 0; k < n; k++) {
      const [x, z] = around(r() * 6.3, reach * Math.sqrt(0.2 + r() * 0.8));
      const s = size * (0.5 + r() * 0.9);
      put('crumb', x, s * 0.2, z, s, [r() * 3, r() * 6, r() * 3], tint, false, k < 4 ? 'keep' : undefined);
    }
  };
  const pool = (tint: Color, size: number, x: number, z: number, height = 0.02, film = false) =>
    put(film ? 'film' : tint === YOLK ? 'yolk' : tint === TEA ? 'tea' : 'wet', x, 0.006, z, [size, height, size * (0.8 + r() * 0.3)], [0, r() * 6.3, 0], tint, true);

  // Where the mess leans: beside the way the winner came, so that it is not stood on.
  const from = at(beat.from);
  const l = Math.hypot(c.x - from.x, c.z - from.z) || 1;
  const dx = (c.x - from.x) / l, dz = (c.z - from.z) / l;
  // To the side the usual viewer sees; a tall winner would hide it on the other.
  const flip = Math.abs(dx) > 0.1 ? dx > 0 : r() < 0.5;
  const [sx, sz] = flip ? [-dz, dx] : [dz, -dx];
  const out = (f: number, s: number): [number, number] => [dx * f + sx * s, dz * f + sz * s];

  switch (beat.capture?.type) {
    case 'p': {
      const [x, z] = out(0.06, 0.36);
      // Dry, only the yolk is remembered: white and yellow together would look back at us.
      pool(EGGWHITE, 0.43, x, z, 0.014, true).away = null;
      pool(YOLK, 0.29, x + sx * 0.05, z + sz * 0.05, 0.085);
      const [hx, hz] = out(-0.3, 0.44);
      put(`p${side}:torn`, hx, 0.13, hz, 0.86, [1.35 * (sz || 0.4), r() * 2, -1.35 * (sx || 0.4)], undefined, false, 'home');
      shards(4, 0.16, SHELL[side]);
      shards(3, 0.2, GLAZE[side], TRIM[side]);
      break;
    }
    case 'n': {
      pool(MILK, 0.5, dx * 0.1 + sx * 0.12, dz * 0.1 + sz * 0.12, 0.018);
      shards(7, 0.28, GLAZE[side], TRIM[side]);
      // Its head, as far as anybody can tell: the piece with the handle on.
      put('ring', ...((p) => [p[0], 0.04, p[1]] as const)(out(0.05, 0.42)), 0.62, [Math.PI / 2 - 0.2, 0, r() * 6], TRIM[side], false, 'home');
      break;
    }
    case 'b': {
      const [x, z] = out(0.2, 0.36);
      shards(7, 0.24, GLAZE[side], TRIM[side]);
      crumbs(24, PEPPER, 0.03, 0.55);
      put(`b${side}:cap`, x, 0.11, z, 0.55, [1.5, 0, r() * 6], undefined, false, 'home');
      break;
    }
    case 'r': {
      shards(8, 0.29, GLAZE[side], TRIM[side]);
      const [x, z] = out(0.12, 0.38);
      put(`r${side}:slice`, x, 0.04, z, 0.95, [-Math.PI / 2, 0, r() * 6], undefined, false, 'home');
      crumbs(14, CRUST);
      break;
    }
    case 'q': {
      pool(TEA, 0.5, 0, 0, 0.004);
      shards(8, 0.3, GLAZE[side], TRIM[side]);
      // Beside the puddle and on its back: standing in it with the crown up, it would be a small teapot.
      const [x, z] = out(0.3, 0.46);
      put(`q${side}:lid`, x, 0.21, z, 0.62, [2.35, r() * 6, 0], undefined, false, 'home');
      break;
    }
  }
  if (beat.capture) {
    // The striker's own weapon stays too.
    if (beat.piece === 'r' && variant === 0) {
      const [x, z] = out(0.2, -0.36);
      put(`r${foe}:slice`, x, 0.036, z, 0.92, [-Math.PI / 2, 0, r() * 6.3]);
      crumbs(10, CRUST);
    }
    if (beat.piece === 'b') crumbs(variant ? 34 : 16, PEPPER, variant ? 0.034 : 0.024, 0.56);
    if (beat.piece === 'n' && variant === 1 && beat.capture.type !== 'n') pool(MILK, 0.54, dx * 0.12 - sx * 0.1, dz * 0.12 - sz * 0.1, 0.016);
    if (beat.piece === 'q' && beat.capture.type !== 'q') pool(TEA, variant ? 0.24 : 0.42, dx * 0.1 - sx * 0.12, dz * 0.1 - sz * 0.12, 0.004);
    if (beat.piece === 'k' && variant === 0) crumbs(26, beat.capture.type === 'p' ? SHELL[side] : GLAZE[side], 0.03, 0.5);
  }
  if (beat.promotion) {
    // An empty shell and half a hat, beside what came out of them. They belong to the one who hatched.
    c = at(beat.to);
    const before = bits.length;
    const out2 = beat.color === 'w' ? 1 : -1;
    put(`p${foe}:hat`, 0.4, 0.27, 0.3 * out2, 0.9, [2.75, 0.4, 0.3], undefined, false, beat.capture ? undefined : 'home');
    put(`p${foe}:torn`, -0.42, 0.13, 0.26 * out2, 0.9, [1.2, 0, 0.9]);
    shards(4, 0.13, SHELL[foe]);
    shards(2, 0.18, GLAZE[foe]);
    for (const b of bits.slice(before)) b.hatch = true;
  }
  for (const b of bits) settle(b, false);
  return { ply: beat.ply, bits, swept: false };
}

/** Puts it exactly where it stays. */
export function settle(b: Bit, swept = b.swept) {
  b.swept = swept;
  const p = swept && b.away !== undefined ? b.away : b;
  b.node.visible = !!p;
  if (!p) return;
  b.node.position.copy(p.pos);
  b.node.rotation.copy(p.rot);
  b.node.scale.copy(p.scale);
}
export function drawBits(bits: Bit[], props: Props) {
  for (const b of bits) {
    if (!b.node.visible) continue;
    b.node.updateMatrixWorld(true);
    props.draw(b.swept && b.away ? b.away.key : b.key, b.node.matrixWorld, b.tint);
  }
}

