/** The set: our own drawing, in lines instead of pixels, so that it is sharp at every size. One square is 100 by 100. */
import type { Color, PieceSymbol } from '@chess/core';

type Drawing = { body: string; seams: string; dots?: string };

/** Turned pieces are the same on both sides: from the top down the right side, and back up the left. */
function turned(half: string) {
  const n = half.match(/[A-Z]|[\d.]+/g)!, points: [number, number][] = [], kinds: string[] = [];
  for (let i = 0; i < n.length;) {
    const k = n[i++]!, count = { M: 1, L: 1, Q: 2, C: 3 }[k]!;
    if (k !== 'M') kinds.push(k);
    for (let j = 0; j < count; j++) points.push([Number(n[i++]), Number(n[i++])]);
  }
  const back = points.map(([x, y]) => `${100 - x} ${y}`).reverse();
  let out = half, at = 1;
  for (const k of kinds.reverse()) for (let j = 0, count = { L: 1, Q: 2, C: 3 }[k]!; j < count; j++) out += `${j ? ' ' : k}${back[at++]}`;
  return `${out}Z`;
}
const ball = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

const DRAWINGS: Record<PieceSymbol, Drawing> = {
  p: {
    body: turned('M50 18C58 18 64 24 64 32C64 37 61.5 41 58 43.500L63 43.500Q66 43.5 66 46.500Q66 49.5 63 49.500L57.5 49.500C58.5 60 63 66 69 70.500Q75 75 75 82Q75 86 71 86L50 86'),
    seams: 'M42 49.500H58M31 74.500H69',
  },
  r: {
    body: turned('M50 17L57 17L57 25L64 25L64 17L74 17L74 32Q74 35 71.5 37L67 41L69 65L74 70L74 74Q80 75 80 81Q80 86 76 86L50 86'),
    seams: 'M33 41H67M31 65H69M26 74.500H74',
  },
  b: {
    body: turned('M50 8C54 8 57 10.5 57 14C57 16.5 56 18 54.5 19C63 25 70 34 70 43C70 49 67 53.5 62.5 56.500L65 56.500Q68 56.5 68 59.500Q68 62.5 65 62.500L59.5 62.500C61 68 65 71 70 74Q77 77.5 77 82Q77 86 73 86L50 86'),
    seams: 'M61 29L52 43M37.5 56.500H62.500M40.5 62.500H59.500M30 75H70',
  },
  q: {
    body: turned('M50 21L57.5 45L69 23L71.5 49L87 32L79 61Q75 66 75 70L75 74Q80 76 80 81Q80 86 76 86L50 86')
      + ball(50, 17, 5.5) + ball(69.5, 20, 5) + ball(30.5, 20, 5) + ball(88, 29.5, 5) + ball(12, 29.5, 5),
    seams: 'M22 61Q50 54 78 61M25 74.500Q50 69 75 74.5',
  },
  k: {
    body: turned('M50 36C57 28 68 25 77 29C88 34 90 46 83 54Q77 60 75 65L75 74Q80 76 80 81Q80 86 76 86L50 86')
      + turned('M50 25C57 25 61 30 60 36L56 50L50 50') + 'M46.5 6H53.500V11.500H60V18.500H53.500V28H46.500V18.500H40V11.500H46.500Z',
    seams: 'M50 58C50 46 45 39 40 35M50 58C50 46 55 39 60 35M25 65Q50 57 75 65M25 74.500Q50 68 75 74.5',
  },
  n: {
    body: 'M25 86Q21 86 21 81Q21 76 27 74C28 63 37 58 43 50C41 51 36 52 33 55C30 59 25 60 21 57C16 54 15 49 18 45C22 39 26 34 28 28C29 23 32 19 36 17L37 7L47 14C66 15 79 32 79 55C79 63 78 69 76 74Q82 76 82 81Q82 86 78 86Z',
    seams: 'M27 74.500H76M43 50C47 47 49 43 49 39M54 23C65 31 69 43 68 60',
    dots: ball(37, 29, 3) + ball(22, 49, 1.8),
  },
};

const paths = new Map<PieceSymbol, { body: Path2D; seams: Path2D; dots: Path2D }>();
function lines(t: PieceSymbol) {
  let p = paths.get(t);
  if (!p) paths.set(t, (p = { body: new Path2D(DRAWINGS[t].body), seams: new Path2D(DRAWINGS[t].seams), dots: new Path2D(DRAWINGS[t].dots ?? '') }));
  return p;
}

/** Boxwood and dark walnut: light side, middle, far side, the line round it, the lines inside. */
export const WOODS: Record<Color, readonly [string, string, string, string, string]> = {
  w: ['#fff6e0', '#fbe8c2', '#e6c48e', '#3f2413', '#7a5230'],
  b: ['#6b4836', '#4b3024', '#342018', '#170b07', '#a57d62'],
};

/** Draws into a square of 100 by 100 whose corner is the origin. */
export function drawPiece(g: CanvasRenderingContext2D, type: PieceSymbol, color: Color) {
  const p = lines(type), [light, middle, far, edge, seam] = WOODS[color];
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = edge;
  g.lineWidth = 6.5;
  g.stroke(p.body);
  const wood = g.createLinearGradient(22, 0, 80, 0);
  wood.addColorStop(0, light);
  wood.addColorStop(0.45, middle);
  wood.addColorStop(1, far);
  g.fillStyle = wood;
  g.fill(p.body);
  g.strokeStyle = seam;
  g.lineWidth = 2.8;
  g.stroke(p.seams);
  g.fillStyle = color === 'w' ? edge : '#f0d9b4';
  g.fill(p.dots);
}
