/** The set: classic silhouettes as enamelled signs. Light: the first page draws them too, so nothing heavy is imported here.
 *  One square is 100 by 100, feet at y = 86. */
import type { Color, PieceSymbol } from '@chess/core';

type G = CanvasRenderingContext2D;
/** The only colours of this world. */
export const INK = '#1f2c45', PAPER = '#f2ebda', LIGHT = '#f4eddd', DARK = '#c8cbbb', RED = '#a5473a', OCHRE = '#b98834', GREEN = '#3f6b54', BLUE = '#56728f', STONE = '#857a6c', CREAM = '#fbf6e9';
/** Every kind of piece runs its own line. */
export const LINE: Record<PieceSymbol, string> = { p: STONE, n: OCHRE, b: GREEN, r: BLUE, q: RED, k: INK };

/** Turned pieces are the same on both sides: from the top down the right side, and back up the left. */
function turned(half: string) {
  const n = half.match(/[A-Z]|[\d.]+/g)!, points: [number, number][] = [], kinds: string[] = [];
  const COUNT: Record<string, number> = { M: 1, L: 1, Q: 2, C: 3 };
  for (let i = 0; i < n.length;) {
    const k = n[i++]!;
    if (k !== 'M') kinds.push(k);
    for (let j = 0; j < COUNT[k]!; j++) points.push([Number(n[i++]), Number(n[i++])]);
  }
  const back = points.map(([x, y]) => `${100 - x} ${y}`).reverse();
  let out = half, at = 1;
  for (const k of kinds.reverse()) for (let j = 0; j < COUNT[k]!; j++) out += `${j ? ' ' : k}${back[at++]}`;
  return `${out}Z`;
}
const ball = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
/** The same foot under everybody: a chair for a rail. */
const FOOT = 'L75 74Q80 75.5 80 81Q80 86 76 86L50 86';
const HANDLE = 'M43 27.5C43 16 57 16 57 27.5';
const ARM = (up: boolean) => (up ? 'M47 41L77 41' : 'M47 42.5L70 19.5');

const BODY: Record<PieceSymbol, string> = {
  p: turned('M50 24.5C57.5 24.5 63 30 63 37.5C63 41.8 60.5 45.2 57 47.4L60 47.4Q63.5 47.4 63.5 50.8Q63.5 54.2 60 54.2L56.5 54.2C57.5 62 62 67.5 67.5 71.5Q74 75.5 74 81.5Q74 86 70 86L50 86'),
  r: turned('M50 17L57.5 17L57.5 25L64 25L64 17L74.5 17L74.5 32Q74.5 35 72 37L67.5 41L69 66L75 70.5' + FOOT),
  b: turned('M50 11C54 17 69 28 69.5 41.5C69.5 47.5 66 51.8 61 54.5L64 54.5Q67.5 54.5 67.5 58Q67.5 61.5 64 61.5L58.5 61.5C60 68.5 65 72 70.5 74.5Q77 77.5 77 82Q77 86 73 86L50 86') + ball(50, 8.5, 5),
  q: turned('M50 21L57.5 45L69 23L71.5 49L87 32L79 61Q75.5 66 75.5 70' + FOOT)
    + ball(50, 17, 5.5) + ball(69.5, 20, 5) + ball(30.5, 20, 5) + ball(88, 29.5, 5) + ball(12, 29.5, 5),
  k: turned('M50 36C57 28 68 25 77 29C88 34 90 46 83 54Q77 60 75 65' + FOOT)
    + turned('M50 25C57 25 61 30 60 36L56 50L50 50') + 'M46.5 6H53.5V11.5H60V18.5H53.5V28H46.5V18.5H40V11.5H46.5Z',
  n: 'M25 86Q20.5 86 20.5 81Q20.5 75.5 27 74C28 63 37 58 43 50C41 51 36 52 33 55C30 59 25 60 21 57C16 54 15 49 18 45C22 39 26 34 28 28C29 23 32 19 36 17L37 7L47 14C66 15 79 32 79 55C79 63 78 69 76 74Q82 75.5 82 81Q82 86 78 86Z',
};
/** The horse is an engine: a chimney behind the ears. */
const STACK = 'M55.5 20L56 9.5L53 9.5Q51.5 9.5 51.5 7.5L51.5 5.5Q51.5 3.5 53.5 3.5L67 3.5Q69 3.5 69 5.5L69 7.5Q69 9.5 67.5 9.5L64.5 9.5L65 27Z';
const cache = new Map<string, Path2D>();
const path = (d: string) => { let p = cache.get(d); if (!p) cache.set(d, (p = new Path2D(d))); return p; };
/** The outline alone: what stays paler on the wall when a sign is taken down. */
export const silhouette = (t: PieceSymbol) => path(t === 'n' ? BODY.n + STACK : BODY[t]);

type Enamel = { face: string; far: string; edge: string; seam: string; trim: string; glass: string };
const ENAMEL: Record<Color, Enamel> = {
  w: { face: '#fdf9ee', far: '#e7dfcb', edge: INK, seam: INK, trim: RED, glass: '#e9c77c' },
  b: { face: '#2c3953', far: '#1d273b', edge: '#121a2a', seam: '#ece3ce', trim: OCHRE, glass: '#f0d08a' },
};
/** `look`: +1 the piece does its own small trick (arm up, lamp lit); +10 has made three captures; +20 came by ticket. */
export function drawPiece(g: G, type: PieceSymbol, color: Color, look = 0, halo = true) {
  const e = ENAMEL[color], act = look % 10 === 1, body = path(BODY[type]);
  g.lineJoin = g.lineCap = 'round';
  const line = (d: string, w = 2.6, pen = e.seam) => { g.lineWidth = w; g.strokeStyle = pen; g.stroke(path(d)); };
  const fill = (d: string, c: string, w = 0, pen = e.edge) => { g.fillStyle = c; g.fill(path(d)); if (w) line(d, w, pen); };
  // A map leaves a little white round its signs, so that lines may pass behind them.
  if (halo) {
    g.strokeStyle = PAPER; g.lineWidth = 11; g.stroke(silhouette(type));
    if (type === 'b') { g.lineCap = 'butt'; g.lineWidth = 17; g.stroke(path(act ? 'M47 41L80 41' : 'M47 42.5L72 17.5')); g.lineCap = 'round'; }
    if (type === 'p') { g.lineWidth = 9; g.stroke(path(HANDLE)); }
  }
  if (type === 'p') line(HANDLE, 4, e.edge);
  if (type === 'n') fill(STACK, e.trim, 5.5);
  g.strokeStyle = e.edge; g.lineWidth = 6; g.stroke(body);
  g.fillStyle = e.face; g.fill(body);
  // Enamel has one hard edge of shade, no gradient.
  g.save(); g.clip(body); g.fillStyle = e.far;
  g.fill(path(type === 'n' ? 'M58 15C72 26 74 48 69 74L66 90H90V10Z' : 'M61 0C66 24 64 50 62 62Q64 72 67 90H100V0Z'));
  g.restore();
  const lit = act ? '#ffe9b0' : e.glass;

  switch (type) {
    case 'p': // The platelayer is his lantern.
      fill(ball(50, 37.5, 7.9), lit, 2.8); line('M50 30V45', 1.7, e.edge);
      line('M44 54.2H56'); line('M32.5 76H67.5');
      line('M42 65H58', 3, e.trim);
      break;
    case 'r': // A row of windows, as in every signal box.
      line('M33 41H67'); line('M31.5 66H68.5'); line('M26.5 75H73.5');
      fill('M36.5 46.5H63.5V60.5H36.5Z', lit, 2.6);
      line('M45.5 46.5V60.5M54.5 46.5V60.5M36.5 53.5H63.5', 2, e.edge);
      line('M31 30.5H69', 3, e.trim);
      break;
    case 'n':
      line('M27 75H76'); line('M43 50C47 47 49 43 49 39');
      line('M61 29C71 39 74 50 72.5 64', 2.2);
      for (const [x, y] of [[53, 24], [60.5, 35.5], [64.5, 46], [64.5, 58], [61, 68]] as const) fill(ball(x, y, 2.1), e.seam);
      line('M39 66Q50 62 53 52', 3, e.trim);
      fill(ball(37, 29, 3.2), color === 'w' ? e.edge : e.glass); fill(ball(22.5, 49, 1.9), color === 'w' ? e.edge : e.glass);
      break;
    case 'b': // The slit of the mitre is the arm of a signal.
      line('M39 54.5H61'); line('M41.5 61.5H58.5'); line('M30.5 75.5H69.5');
      g.lineCap = 'butt';
      line(ARM(act), 12.5, e.edge); line(ARM(act), 7.5, e.trim);
      line(act ? 'M70.5 37.2V44.8' : 'M62.3 21.9L67.7 27.2', 3.2, CREAM);
      g.lineCap = 'round';
      fill(ball(50, 8.5, 2.5), lit);
      break;
    case 'q': // Buffers, and the lamp of the express.
      line('M22 61Q50 54 78 61'); line('M25 75Q50 69 75 75');
      fill(ball(50, 66, 5.4), lit, 2.6);
      line('M30 68.5H40M60 68.5H70', 3, e.trim);
      fill(ball(33, 80.7, 2.5), e.seam); fill(ball(67, 80.7, 2.5), e.seam);
      for (const [x, y, r] of [[50, 17, 2.4], [69.5, 20, 2.1], [30.5, 20, 2.1], [88, 29.5, 2.1], [12, 29.5, 2.1]] as const) fill(ball(x, y, r), e.trim);
      break;
    case 'k': // The band of a station master's cap, its badge and its peak.
      line('M50 57C50 46 45 39 40 35M50 57C50 46 55 39 60 35');
      fill('M25 63.5Q50 55.5 75 63.5L75 72Q50 64 25 72Z', e.trim, 2.6);
      line('M25 76.5Q50 69.5 75 76.5');
      fill(ball(50, 63.5, 4.4), e.glass, 2.6);
  }
  if (look >= 20) { fill('M38 78.5H62V84H38Z', e.glass, 1.6); fill(ball(57, 81.2, 1.4), e.edge); }
  else if (look >= 10) for (const x of [43, 50, 57]) fill(ball(x, 80.8, 2.1), e.trim, 1.2, e.seam);
}

/** Only what shines in the dark: lantern, windows, signal lamp, headlight, badge, and the eye of the horse. */
export function drawLamp(g: G, type: PieceSymbol, color: Color) {
  g.fillStyle = '#ffe3a0'; g.beginPath();
  if (type === 'r') for (const x of [38, 47, 56]) for (const y of [48, 55]) g.rect(x, y, 6, 4.5);
  else { const [x, y, r] = ({ p: [50, 37.5, 6.7], n: [37, 29, 3.4], b: [50, 8.5, 3.6], q: [50, 66, 5.2], k: [50, 63.5, 4.4] } as const)[type]; g.arc(x, y, r, 0, 7); }
  g.fill();
  if (type === 'p') { g.fillStyle = ENAMEL[color].edge; g.fillRect(49.2, 30, 1.7, 15); }
}
