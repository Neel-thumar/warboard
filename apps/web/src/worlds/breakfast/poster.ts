/** The picture worth keeping: a still life of exactly this game. Who is left stands; what is lost lies in front. */
import { Color, Euler, Object3D, Vector3 } from 'three';
import type { Beat, Color as Side, PieceState, PieceSymbol, Result } from '@chess/core';
import type { View } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import { Actor, FOOT, tip } from './actors';
import { MILK, TEA, YOLK, type Bit } from './traces';

export type Still = { actors: Actor[]; bits: Bit[]; view: View };

const ORDER: Record<PieceSymbol, number> = { p: 0, n: 1, r: 2, b: 3, q: 4, k: 5 };

export function still(pieces: PieceState[], past: readonly Beat[], result: Result | null, medals: Set<string>): Still {
  const r = rng(past.map((b) => b.san).join('')), winner = result?.winner ?? null;
  const loser: Side | null = winner && (winner === 'w' ? 'b' : 'w');
  const bits: Bit[] = [], actors: Actor[] = [];
  const bit = (key: string, x: number, y: number, z: number, scale: number | [number, number, number], rot: [number, number, number] = [0, 0, 0], tint?: Color) => {
    const node = new Object3D();
    node.position.set(x, y, z);
    node.rotation.set(...rot);
    if (typeof scale === 'number') node.scale.setScalar(scale); else node.scale.set(...scale);
    bits.push({ key, node, tint, wet: false, swept: false, pos: node.position.clone(), rot: new Euler(...rot), scale: node.scale.clone(), luck: 0 });
  };
  const add = (p: PieceState, x: number, z: number) => {
    const a = new Actor(p);
    a.root.position.set(x, 0, z);
    a.medal = medals.has(p.id) ? 1 : 0;
    // Everybody half turned to the middle, as people stand for a photograph.
    if (p.type !== 'r') a.spin.rotation.y = x < 0 ? -0.35 : Math.PI + 0.35;
    if (p.type === 'b') a.spin.rotation.y = x < 0 ? -0.75 : -0.35;
    actors.push(a);
    return a;
  };

  const kings = pieces.filter((p) => p.type === 'k'), rest = pieces.filter((p) => p.type !== 'k').sort((a, b) => ORDER[b.type] - ORDER[a.type]);
  const hero = kings.find((k) => k.color === (winner ?? 'w'))!, second = kings.find((k) => k !== hero)!;
  if (winner) {
    add(hero, -0.28, 0);
    // The other one: over the edge, asleep, or run down. In the picture he simply lies there.
    const k = add(second, 0.75, 1.02);
    k.spin.rotation.y = 0.4;
    tip(k.body, 1, 0.42, 1.36);
    k.root.position.y = 0.2;
  } else { add(hero, -0.62, 0); add(second, 0.62, 0); }

  // Rows behind, shoulder to shoulder, tall ones at the back; each house keeps to its side.
  const wide = 1.25 + Math.min(1, rest.length / 16) * 1.0;
  for (const side of ['w', 'b'] as Side[]) {
    const left = side === (winner ?? 'w'), mine = rest.filter((p) => p.color === side);
    let row = 0, x = 0.3;
    for (const p of mine) {
      const w = FOOT[p.type] * 2 + 0.12;
      if (x + w > wide + 0.3) { row++; x = 0.12 + r() * 0.15; }
      const px = (x + w / 2) * (left ? -1 : 1) + (left ? -0.1 : 0.1);
      add(p, px, -0.95 - row * 0.8 + (r() - 0.5) * 0.12 + Math.abs(px) * 0.2);
      x += w;
    }
  }
  // The table is honest about the eggs in front: small survivors come forward.
  // In front: one thing for each of the lost, the last ones nearest.
  const lost = past.flatMap((b) => (b.capture ? [b.capture] : [])).slice(-11).reverse();
  lost.forEach((c, i) => {
    const a = (i * 2.4 + r() * 0.5), d = 0.35 + 0.42 * Math.sqrt(i), side = c.id[0]!;
    const x = Math.max(-1.75, Math.min(1.75, Math.cos(a) * d * 1.25 - 0.35)), z = 1.75 + Math.sin(a) * d * 0.55;
    const y = r() * 6;
    if (c.type === 'p') bit(`p${side}:torn`, x, 0.15, z, 1, [1.25, y, -0.5]);
    if (c.type === 'n') bit('ring', x, 0.05, z, 0.8, [Math.PI / 2 - 0.15, 0, y], new Color(side === 'w' ? '#1c4096' : '#b0673a'));
    if (c.type === 'b') bit(`b${side}:cap`, x, 0.17, z, 0.95, [1.45, 0, y]);
    if (c.type === 'r') bit(`r${side}:slice`, x, 0.045, z, 1.05, [-Math.PI / 2, 0, y]);
    if (c.type === 'q') bit(`q${side}:lid`, x, 0.17, z, 1, [1.2, y, 0]);
    for (let k = 0; k < 2; k++) bit('shard', x + (r() - 0.5) * 0.7, 0.02, z + (r() - 0.5) * 0.4, [0.17 * r() + 0.06, 0.12, 0.12], [0, r() * 6, 0], new Color(c.type === 'p' ? (side === 'w' ? '#f1e1cb' : '#5a2f1c') : side === 'w' ? '#efece2' : '#17191d'));
  });
  // One spill, chosen by what really ran.
  const fell = new Set(lost.map((c) => c.type));
  if (fell.has('q')) bit('wet', 0.3, 0.006, 1.8, [1.25, 0.014, 0.8], [0, r() * 6, 0], TEA);
  else if (fell.has('n')) bit('wet', 0.35, 0.006, 1.8, [1.15, 0.02, 0.75], [0, r() * 6, 0], MILK);
  if (fell.has('p')) { bit('film', -0.62, 0.012, 1.55, [0.62, 0.014, 0.5], [0, 1, 0], new Color('#f3efe2')); bit('yolk', -0.66, 0.014, 1.57, [0.36, 0.1, 0.34], [0, 2, 0], YOLK); }
  if (!winner) {
    bit('plate', 0, 0, 1.35, 1.5, [0, 0, 0], new Color('#f2efe6'));
    bit('rw:slice', -0.2, 0.09, 1.35, 0.85, [-1.45, 0, 0.6]);
    bit('rb:slice', 0.22, 0.12, 1.4, 0.85, [-1.42, 0.05, -0.5]);
    bit('pw:egg', 0.02, 0.3, 1.2, 1, [0, 0, 1.4]);
  }
  return { actors, bits, view: { target: new Vector3(0, 0.66, 0.35), yaw: winner === 'b' ? -5 : 5, pitch: 17, distance: 7.1 + Math.max(0, rest.length - 8) * 0.13, fov: 30, roll: 0 } };
}
