/**
 * The two armies: the Day is solid pale starlight with engraved orbits, the Night is dark matter with a cool rim and small
 * stars inside. Classic silhouettes in a square of 100 by 100, feet at y = 86. Light: the first page uses it too.
 */
import type { Color, PieceSymbol } from '@chess/core';

type G = CanvasRenderingContext2D;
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

const BODY: Record<PieceSymbol, string> = {
  p: turned('M50 40L56 43.500L63 43.500Q66 43.5 66 46.500Q66 49.5 63 49.500L57.5 49.500C58.5 60 63 66 69 70.500Q75 75 75 82Q75 86 71 86L50 86') + ball(50, 31.5, 14.5),
  r: turned('M50 17L57 17L57 25L64 25L64 17L74 17L74 32Q74 35 71.5 37L67 41L69 65L74 70L74 74Q80 75 80 81Q80 86 76 86L50 86'),
  b: turned('M50 8C54 8 57 10.5 57 14C57 16.5 56 18 54.5 19C63 25 70 34 70 43C70 49 67 53.5 62.5 56.500L65 56.500Q68 56.5 68 59.500Q68 62.5 65 62.500L59.5 62.500C61 68 65 71 70 74Q77 77.5 77 82Q77 86 73 86L50 86'),
  q: turned('M50 21L57.5 45L69 23L71.5 49L87 32L79 61Q75 66 75 70L75 74Q80 76 80 81Q80 86 76 86L50 86')
    + ball(50, 17, 6) + ball(69.5, 20, 4.6) + ball(30.5, 20, 4.6) + ball(88, 29.5, 4.6) + ball(12, 29.5, 4.6),
  k: turned('M50 36C57 28 68 25 77 29C88 34 90 46 83 54Q77 60 75 65L75 74Q80 76 80 81Q80 86 76 86L50 86')
    + turned('M50 25C57 25 61 30 60 36L56 50L50 50') + 'M46.5 6H53.500V11.500H60V18.500H53.500V28H46.500V18.500H40V11.500H46.500Z',
  n: 'M25 86Q21 86 21 81Q21 76 27 74C28 63 37 58 43 50C41 51 36 52 33 55C30 59 25 60 21 57C16 54 15 49 18 45C22 39 26 34 28 28C29 23 32 19 36 17L37 7L47 14C66 15 79 32 79 55C79 63 78 69 76 74Q82 76 82 81Q82 86 78 86Z',
};
/** The lines that make the shape clear, then the astronomer's engraving. */
const SEAMS: Record<PieceSymbol, string> = {
  p: 'M42 49.500H58M31 75H69',
  r: 'M33 41H67M31 65H69M26 75H74',
  b: 'M37.5 56.500H62.500M40.5 62.500H59.500M30 75.500H70',
  q: 'M22 61Q50 54 78 61M25 75Q50 69.5 75 75',
  k: 'M50 57C50 46 45 39 40 35M50 57C50 46 55 39 60 35M25 65Q50 57 75 65M25 75Q50 68.5 75 75',
  n: 'M27 75H76M43 50C47 47 49 43 49 39',
};
const FINE: Record<PieceSymbol, string> = {
  p: 'M44 56.500C43 62 40 67 36 70.500M50 56V71M56 56.500C57 62 60 67 64 70.5',
  // A dome in the tower wall, and the slit it looks through.
  r: 'M41 62V54A9 9 0 0 1 59 54V62M36 70H64',
  b: 'M41 69C46 71.5 54 71.5 59 69',
  q: 'M31 67.500H69',
  k: 'M31 70.500Q50 64.5 69 70.500M27 37C31 33 37 34 41 39M73 37C69 33 63 34 59 39',
  n: '',
};
/** The horse is a constellation: its stars, and the lines between them. */
const HORSE: [number, number, number][] = [[44, 22, 2.6], [57, 28, 2], [66, 40, 2.5], [68, 55, 2], [58, 66, 2.8], [40, 67, 2], [54, 46, 2]];

type Coat = { light: string; mid: string; far: string; out: string; rim: string; seam: string; fine: string; spark: string };
const COAT: Record<Color, Coat> = {
  w: { light: '#fffaf0', mid: '#f3e8cf', far: '#d3c09b', out: '#101830', rim: '#101830', seam: '#6a5a3f', fine: '#a18c66', spark: '#5f5038' },
  b: { light: '#1b2645', mid: '#0f1731', far: '#080d1e', out: '#050814', rim: '#dbe5f8', seam: '#9db0d3', fine: '#677aa3', spark: '#e9f0ff' },
};
const cache = new Map<string, Path2D>();
const path = (d: string) => { let p = cache.get(d); if (!p) cache.set(d, (p = new Path2D(d))); return p; };

/** Eight small worlds: every pawn has its own face. 0 is the plain one. The order is that of the files a to h. */
function face(g: G, v: number, o: Coat, pale: boolean) {
  const x = 50, y = 31.5, r = 14.5;
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
  const dot = (dx: number, dy: number, s: number, c = o.fine) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx, y + dy, s, 0, 7); g.fill(); };
  const crater = (dx: number, dy: number, s: number) => { dot(dx, dy, s, pale ? '#cdb98f' : '#2a3862'); g.strokeStyle = o.fine; g.lineWidth = 1; g.beginPath(); g.arc(x + dx, y + dy, s, 2.4, 5.6); g.stroke(); };
  const line = (d: string, w = 1.6, c = o.fine) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(path(d)); };
  switch (v) {
    case 1: crater(-5, -4, 3.4); crater(4, 3, 2.6); crater(-3, 6, 1.8); crater(6, -6, 1.7); break;
    case 2: line('M34 26C42 23 46 31 54 27S62 25 67 28', 2.2); line('M34 34C41 31 47 38 55 34S63 33 67 35', 1.6); break;
    case 3: crater(-4.5, 1, 4.6); crater(5.5, 1, 4.6); break;
    case 4: g.fillStyle = pale ? '#fffdf7' : '#7d90b8'; g.beginPath(); g.ellipse(50, 18.5, 8, 4, 0, 0, 7); g.fill(); line('M36 33L45 36L54 31L64 34', 1.5); dot(3, 8, 2.2); break;
    case 5: crater(3.5, -2, 6); break;
    case 6: line('M32 38L62 20', 2.8); line('M37 43L66 26', 1.5); break;
    case 7: g.fillStyle = pale ? '#cdb98f' : '#31416e'; g.fill(path('M37 24C43 19 48 24 47 29C46 33 41 32 39 36C36 35 34 28 37 24ZM54 30C59 28 65 32 62 38C59 43 55 42 55 38C55 35 52 33 54 30Z')); break;
    case 8: line('M35 28H66', 1.5); line('M35 35H66', 1.5); break;
    default: crater(-4, -3, 3.2); crater(5, 5, 2.2);
  }
  // Night side.
  g.fillStyle = pale ? 'rgba(96,74,40,.2)' : 'rgba(0,0,0,.34)';
  g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.arc(x - 6, y - 4, r + 0.5, 0, 7, true); g.fill('evenodd');
  g.restore();
  if (v === 8) for (const [w, c] of [[4.6, o.out], [2.2, pale ? '#f3e8cf' : o.rim]] as const) {
    g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, 22.5, 5.5, -0.22, -0.35, Math.PI + 0.35); g.stroke();
  }
}

/**
 * `look`: 1 to 8 are the faces of the pawns by file, 0 the plain one; + 10 for somebody who has taken three: a moon keeps
 * him company from then on.
 */
export function drawPiece(g: G, type: PieceSymbol, color: Color, look = 0) {
  const o = COAT[color], pale = color === 'w', body = path(BODY[type]);
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = o.out; g.lineWidth = pale ? 6.5 : 9; g.stroke(body);
  if (!pale) { g.strokeStyle = o.rim; g.lineWidth = 5.4; g.stroke(body); }
  const skin = g.createLinearGradient(24, 6, 80, 60);
  skin.addColorStop(0, o.light); skin.addColorStop(0.45, o.mid); skin.addColorStop(1, o.far);
  g.fillStyle = skin; g.fill(body);
  const stroke = (d: string, c: string, w: number) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(path(d)); };
  stroke(FINE[type], o.fine, 1.7);
  const star = (x: number, y: number, r: number, c = o.spark) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  switch (type) {
    case 'p': face(g, look % 10, o, pale); break;
    case 'r':
      star(50, 54, 2.4); stroke('M50 54L56 48.5', o.spark, 1.8);
      for (const [x, y] of [[40, 30], [50, 33], [61, 30]] as const) star(x, y, 1.5, pale ? o.fine : o.spark);
      break;
    case 'n':
      stroke(`M${HORSE.slice(0, 6).map((p) => `${p[0]} ${p[1]}`).join('L')}M57 28L54 46L58 66`, pale ? o.fine : o.seam, 1.5);
      for (const [x, y, r] of HORSE) star(x, y, r);
      star(37, 30, 3); star(22, 49, 1.8);
      break;
    case 'b':
      // The slit is the path of a comet; its head burns at the end.
      stroke('M62 28L51.5 43.5', pale ? o.spark : o.rim, 3.4);
      star(51, 44.5, 3.2, pale ? o.spark : o.spark);
      stroke('M42 33C38 38 36 44 38 49', o.fine, 1.5);
      break;
    case 'q':
      for (const [w, c] of [[5, o.out], [2.4, pale ? '#f3e8cf' : o.rim]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(50, 17, 12, 3.4, -0.25, -0.3, Math.PI + 0.3); g.stroke(); }
      for (const [x, y, r] of [[50, 49, 2.4], [36, 51, 1.7], [64, 51, 1.7]] as const) star(x, y, r);
      break;
    case 'k': {
      // The old sun has rays; the dark one is an eclipse.
      const x = 50, y = 57;
      if (pale) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; stroke(`M${x + Math.cos(a) * 7} ${y + Math.sin(a) * 7}L${x + Math.cos(a) * (i % 2 ? 9 : 10.5)} ${y + Math.sin(a) * (i % 2 ? 9 : 10.5)}`, o.seam, 1.5); }
      star(x, y, 5.2, pale ? '#fffdf5' : '#03050c');
      g.strokeStyle = pale ? o.seam : o.spark; g.lineWidth = pale ? 1.8 : 2; g.beginPath(); g.arc(x, y, 5.2, 0, 7); g.stroke();
      if (!pale) star(x + 3.7, y - 3.7, 1.9);
    }
  }
  stroke(SEAMS[type], o.seam, 2.4);
  if (look >= 10) {
    g.lineWidth = 5; g.strokeStyle = o.out; g.beginPath(); g.ellipse(50, 78, 41, 8, -0.06, -0.12, Math.PI + 0.12); g.stroke();
    g.lineWidth = 2; g.strokeStyle = pale ? '#f3e8cf' : o.rim; g.stroke();
    star(88, 76, 6.5, o.out); star(88, 76, 4.5, pale ? '#fffaf0' : o.rim);
  }
  g.restore();
}
/** Its outline alone, for scenes. */
export const outline = (type: PieceSymbol) => path(BODY[type]);
export const INK: Record<Color, { body: string; edge: string; light: string }> = {
  w: { body: '#f3e8cf', edge: '#101830', light: '#fff6e2' }, b: { body: '#0f1731', edge: '#c2d0ea', light: '#c2d0ea' },
};
