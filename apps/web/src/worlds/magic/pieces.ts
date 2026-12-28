/** The two armies: the classic shapes, in magic folk's clothes. One square is 100 by 100, feet at y = 86. */
import type { Color, PieceSymbol } from '@chess/core';
import type { G } from './chalk';

/** Light, middle, far side; the line round it; the lines inside; what is lit; the eyes. */
export type Side = { fill: readonly [string, string, string]; line: string; seam: string; lit: string; eye: string; skin: string; belly: string };
export const SIDE: Record<Color, Side> = {
  w: { fill: ['#fffcf2', '#f4eedd', '#d6d1c2'], line: '#24344c', seam: '#6583a6', lit: '#e9b565', eye: '#24344c', skin: '#e4e7cf', belly: '#fbf8ea' },
  b: { fill: ['#54474c', '#382f34', '#251f23'], line: '#120f11', seam: '#c98d62', lit: '#e7ab58', eye: '#f1dfc6', skin: '#626a52', belly: '#8c8c6e' },
};

/** Turned shapes: the right side from the top down, the left side added. */
export function turned(half: string) {
  const n = half.match(/[A-Z]|[\d.]+/g)!, points: [number, number][] = [], kinds: string[] = [], size: Record<string, number> = { M: 1, L: 1, Q: 2, C: 3 };
  for (let i = 0; i < n.length;) {
    const k = n[i++]!;
    if (k !== 'M') kinds.push(k);
    for (let j = 0; j < size[k]!; j++) points.push([Number(n[i++]), Number(n[i++])]);
  }
  const back = points.map(([x, y]) => `${100 - x} ${y}`).reverse();
  let out = half, at = 1;
  for (const k of kinds.reverse()) for (let j = 0; j < size[k]!; j++) out += `${j ? ' ' : k}${back[at++]}`;
  return `${out}Z`;
}
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

/** The main outline of each kind; also what a transformation starts from. */
export const BODY: Record<PieceSymbol, string> = {
  p: turned('M50 25C58 25 64.500 31 64.500 38.500C64.500 43 62 47 58.500 49.500L63 49.500Q66 49.500 66 52.500Q66 55.500 63 55.500L58 55.500C59 64 63.500 68 69 71.500Q75 75 75 82Q75 86 71 86L50 86'),
  r: turned('M50 17L57 17L57 25L64 25L64 17L74 17L74 32Q74 35 71.500 37L67 41L69 65L74 70L74 74Q80 75 80 81Q80 86 76 86L50 86'),
  b: 'M57 7C60 12 60 16 58 20C66 27 71 35 71 44C71 50 68 54 63 57L65.500 57Q68.500 57 68.500 60Q68.500 63 65.500 63L60 63C61.500 68 65 71 70 74Q77 77.500 77 82Q77 86 73 86L27 86Q23 86 23 82Q23 77.500 30 74C35 71 38.500 68 40 63L34.500 63Q31.500 63 31.500 60Q31.500 57 34.500 57L37 57C32 54 29 50 29 44C29 33 38 24 46 17C50 13.500 51 10 57 7Z',
  n: 'M25 86Q21 86 21 81Q21 76 27 74C28 63 37 58 43 50C41 51 36 52 33 55C30 59 25 60 21 57C16 54 15 49 18 45C22 39 26 34 28 28C29 23 32 19 36 17L39 8L48 14C66 15 79 32 79 55C79 63 78 69 76 74Q82 76 82 81Q82 86 78 86Z',
  q: turned('M50 24L57.500 46L69 24L71.500 50L87 33L79 61Q75 66 75 70L75 74Q80 76 80 81Q80 86 76 86L50 86'),
  k: turned('M50 33C57 27 68 25 77 29C88 34 90 46 83 54Q77 60 75 65L75 74Q80 76 80 81Q80 86 76 86L50 86'),
};
const path = new Map<string, Path2D>();
export const shape = (d: string) => { let p = path.get(d); if (!p) path.set(d, (p = new Path2D(d))); return p; };

/** Paints shapes in the clothes of one side. */
export function painter(g: G, s: Side, w = 5) {
  g.lineJoin = g.lineCap = 'round';
  const cloth = g.createLinearGradient(20, 0, 82, 0);
  cloth.addColorStop(0, s.fill[0]); cloth.addColorStop(0.45, s.fill[1]); cloth.addColorStop(1, s.fill[2]);
  return {
    /** Line first and fill over it, so that the line lies outside. */
    solid(d: string, fill: string | CanvasGradient = cloth, line = w) { const p = shape(d); if (line) { g.strokeStyle = s.line; g.lineWidth = line; g.stroke(p); } g.fillStyle = fill; g.fill(p); },
    seam(d: string, width = 2.6, color = s.seam) { g.strokeStyle = color; g.lineWidth = width; g.stroke(shape(d)); },
    dot(x: number, y: number, r: number, color = s.eye) { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
    cloth,
  };
}
export const twinkle = (x: number, y: number, r: number) => {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r * 0.44 : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; }
  return `${d}Z`;
};

/** An apprentice's hat, too small and a little askew. Its middle is the brim at 0, 0. */
export function hat(g: G, s: Side, w = 5) {
  const p = painter(g, s, w);
  const cone = 'M-11 0C-7 -5 -5 -14 -1 -19C2 -22 7 -23 11 -20C7 -19 7 -15 8 -11C9 -6 10 -3 13 0Z';
  p.solid(cone, s.fill[1]); p.solid('M-16.500 1Q0 -4 17 1Q18.500 3.500 16 4Q0 0 -15 4Q-18 3.500 -16.500 1Z', s.fill[1], w * 0.8);
  p.seam('M-9 -4Q1 -7 10 -4', 2.4);
  p.solid(cone, 'rgba(0,0,0,0)', 0);
}

/** `look` 1: the eyes are closed for a moment; +2: three spells and more, and stars on the hem to show for it. */
export function drawPiece(g: G, type: PieceSymbol, color: Color, look = 0) {
  const s = SIDE[color], p = painter(g, s, 6), shut = look & 1;
  switch (type) {
    case 'p':
      p.solid(BODY.p);
      p.seam('M42 55.500H58M31 75H69M50 60V70');
      if (shut) p.seam('M42.500 40H47M54 40H58.500', 2, s.eye); else { p.dot(44.800, 39.500, 2.2); p.dot(56.300, 39.500, 2.2); }
      g.save(); g.translate(49, 28); g.rotate(-0.13); hat(g, s, 5); g.restore();
      break;
    case 'r':
      p.solid(BODY.r);
      p.seam('M33 41H67M31 65H69M26 74.500H74');
      p.seam('M34 50H40M61 57H67M35 58H39', 1.9);
      p.solid('M44.500 61V52Q44.500 46.500 50 46.500Q55.500 46.500 55.500 52V61Z', s.lit, 4);
      p.seam('M50 48V61M45 54.500H55', 1.7, s.line);
      break;
    case 'b':
      p.solid(BODY.b);
      p.solid(dot(59, 7, 4.2), s.fill[1], 5);
      p.seam('M63 29L53 44', 3.4, color === 'w' ? s.line : s.seam);
      p.seam('M37 57H63M40 63H60M30 75H70');
      p.seam('M46 18Q51 22 58 20.500', 2.2);
      p.solid(twinkle(42.500, 41, 5.6), s.seam, 0);
      break;
    case 'n':
      p.solid('M25 27L16.500 5L34 21Z', s.seam, 5);
      p.seam('M21 14L27 13M23.500 20L30 18', 1.7, s.line);
      p.solid(BODY.n);
      p.seam('M27 74.500H76M43 50C47 47 49 43 49 39');
      p.seam('M52 23C61 28 60 36 66 41C71 47 66 53 70 60M61 23C68 28 68 35 73 41');
      p.solid(twinkle(56, 63, 6.4), s.seam, 0);
      if (shut) p.seam('M33.500 30H40', 2.2, s.eye); else p.dot(37, 29.500, 3.1);
      p.dot(21.800, 49, 1.9);
      break;
    case 'q':
      p.solid(BODY.q);
      for (const [x, y, r] of [[69.500, 20, 4.8], [30.500, 20, 4.8], [88, 29.500, 4.8], [12, 29.500, 4.8]] as const) p.solid(dot(x, y, r), p.cloth, 6);
      // The moon stands on the middle point.
      p.solid('M50.500 22C42 20.500 40 10 48 5.500C46.500 11 51 15.500 58.500 13.500C57.500 19 54.500 22 50.500 22Z', color === 'w' ? s.fill[0] : s.seam, 5.4);
      p.seam('M22 61Q50 54 78 61M25 74.500Q50 69 75 74.500');
      p.solid('M50 60.500L54 66L50 71.500L46 66Z', s.seam, 0);
      p.dot(36, 67.500, 2.1, s.seam); p.dot(64, 67.500, 2.1, s.seam);
      break;
    case 'k':
      p.solid(BODY.k);
      p.solid(turned('M50 24C57 24 61 29 60 36L56 49L50 50'));
      p.solid('M46.500 5H53.500V11H60.500V18H53.500V27H46.500V18H39.500V11H46.500Z', color === 'w' ? s.fill[0] : s.seam, 5.4);
      // An old beard, down to the belt.
      p.solid('M41 46Q50 51 59 46C61 53 60 59 57 63C56 62 55 61 54.500 60C54 66 52 70 50 72.500C48 70 46 66 45.500 60C45 61 44 62 43 63C40 59 39 53 41 46Z', color === 'w' ? '#ffffff' : '#a8988f', 3.6);
      p.seam('M46.500 53Q47 58 48.500 62M53.500 53Q53 58 51.500 62', 1.8, color === 'w' ? s.seam : s.line);
      p.seam('M25 65Q32 62 38 61M62 61Q68 62 75 65M25 75Q50 69 75 75');
      p.seam('M71 37C78 38 79 45 74 50M29 37C22 38 21 45 26 50', 2);
  }
  if (look & 2) for (const x of [39, 50, 61]) p.solid(twinkle(x, 80.500, 4.4), s.lit, 0);
}
