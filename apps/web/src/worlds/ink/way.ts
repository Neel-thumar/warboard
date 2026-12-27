/** The way of a flying stroke: out of one figure along its back, across the paper, into the back of the next. */
import type { PieceSymbol } from '@chess/core';
import { spine } from './figures';
import type { Flight, Path } from './painter';

type P = [number, number];
export type Stand = { x: number; y: number; type: PieceSymbol; face: number; size: number };

const lengthOf = (l: P[]) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1]![0], p[1] - l[i - 1]![1]) : 0), 0);
const cubic = (p: Path, u: number): P => {
  const m = 1 - u;
  const at = (o: 0 | 1) => m * m * m * p[o]! + 3 * m * m * u * p[2 + o]! + 3 * m * u * u * p[4 + o]! + u * u * u * p[6 + o]!;
  return [at(0), at(1)];
};
const back = (s: Stand): P[] => spine(s.type, s.face).map(([x, y]) => [s.x + x * s.size, s.y - y * s.size]);

/** Turns the spine so that it runs on from, or into, the given direction. */
function along(line: P[], dx: number, dy: number, ending: boolean) {
  const [a, b] = ending ? [line[line.length - 2]!, line[line.length - 1]!] : [line[0]!, line[1]!];
  const [c, d] = ending ? [line[1]!, line[0]!] : [line[line.length - 1]!, line[line.length - 2]!];
  const straight = ((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  const turned = ((d[0] - c[0]) * dx + (d[1] - c[1]) * dy) / (Math.hypot(d[0] - c[0], d[1] - c[1]) || 1);
  return straight >= turned ? line : [...line].reverse();
}

/**
 * `leave` and `land` are the shares of the way at which the stroke is free of the first figure and reaches the second.
 * `extra` bends the way around something before it lands.
 */
export function wayOf(from: Stand, path: Path, to: Stand | null, extra: P[] = []): Flight {
  const [dx, dy] = [path[2] - path[0], path[3] - path[1]];
  const [ex, ey] = [path[6] - path[4], path[7] - path[5]];
  const out = along(back(from), dx || path[6] - path[0], dy || path[7] - path[1], true);
  const into = to ? along(back(to), ex, ey, false) : [];
  // The free part begins a little after the figure and ends a little before the next one, so that the joints bend softly.
  const free: P[] = Array.from({ length: 9 }, (_, i) => cubic(path, 0.12 + (0.76 * i) / 8));
  const all = [...out, ...free, ...extra, ...into];
  const total = lengthOf(all) || 1;
  const leave = lengthOf([...out, free[0]!]) / total;
  const land = lengthOf([...out, ...free, ...extra]) / total;
  const points = new Float32Array(48);
  let seg = 1;
  let done = 0;
  for (let i = 0; i < 24; i++) {
    const want = (total * i) / 23;
    let len = Math.hypot(all[seg]![0] - all[seg - 1]![0], all[seg]![1] - all[seg - 1]![1]);
    while (done + len < want - 0.001 && seg < all.length - 1) {
      done += len;
      seg++;
      len = Math.hypot(all[seg]![0] - all[seg - 1]![0], all[seg]![1] - all[seg - 1]![1]);
    }
    const u = Math.min(1, Math.max(0, (want - done) / (len || 1)));
    points[i * 2] = all[seg - 1]![0] + (all[seg]![0] - all[seg - 1]![0]) * u;
    points[i * 2 + 1] = all[seg - 1]![1] + (all[seg]![1] - all[seg - 1]![1]) * u;
  }
  // A wrist does not turn corners.
  for (let k = 0; k < 3; k++)
    for (let i = 1; i < 23; i++) for (const o of [0, 1]) points[i * 2 + o] = points[i * 2 + o]! * 0.5 + (points[i * 2 - 2 + o]! + points[i * 2 + 2 + o]!) * 0.25;
  return { points, length: total, tail: 0, head: 0, wide: 0.1, leave, land };
}
