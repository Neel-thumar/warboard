/** The master's things, in the same square of 100 by 100 with their feet at y = 86. */
import { CHALK, dusty, type G } from './chalk';
import { painter, shape, turned, twinkle, type Side } from './pieces';

const INK = '#1d2321', AMBER = '#eab25d';
const WAX: Side = { fill: ['#f3e9cf', '#e8dcbc', '#c3b590'], line: INK, seam: '#b9a97f', lit: AMBER, eye: INK, skin: '', belly: '' };
const WOOD: Side = { fill: ['#7d6350', '#6a5241', '#4d3a2e'], line: '#221813', seam: '#a48468', lit: AMBER, eye: INK, skin: '', belly: '' };
const IRON: Side = { fill: ['#5b6462', '#47504e', '#333b39'], line: '#171c1b', seam: '#8b9692', lit: AMBER, eye: INK, skin: '', belly: '' };
const PLUME: Side = { fill: ['#9a9584', '#878171', '#6a6457'], line: '#211e1a', seam: '#c9c1a8', lit: AMBER, eye: '#161412', skin: '', belly: '#c8bfa4' };
export const PAGE: Side = { fill: ['#efe6cc', '#e6dabb', '#d3c49f'], line: '#2a211a', seam: '#7c6d56', lit: AMBER, eye: INK, skin: '', belly: '' };

/** `tall` 0..1: how much wax is left. `lit` 0..1, `lean` is the draught, `smoke` 0..1 after it went out. */
export function candle(g: G, tall: number, lit: number, lean = 0, smoke = 1) {
  const p = painter(g, WAX, 5), i = painter(g, IRON, 5), top = 74 - 44 * tall;
  i.seam('M74 80C90 78 90 92 74 88', 8, IRON.line); i.seam('M74 80C90 78 90 92 74 88', 3.4, IRON.fill[0]);
  i.solid('M24 80H76Q74 90 62 90H38Q26 90 24 80Z');
  p.solid(`M39 ${top}Q50 ${top - 5} 61 ${top}V80Q50 85 39 80Z`);
  p.seam(`M44 ${top + 2}V${top + 12 + tall * 6}M57 ${top + 1}V${top + 8}`, 3.4, WAX.fill[0]);
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(50, top); g.lineTo(50 + lean * 2, top - 6); g.stroke();
  if (lit > 0.02) {
    g.save(); g.translate(50 + lean * 2, top - 4); g.rotate(lean * 0.35); g.scale(0.6 + lit * 0.4, lit);
    g.fillStyle = '#c67c32'; g.fill(shape('M0 2C-10 -2 -9 -13 0 -29C9 -13 10 -2 0 2Z'));
    g.fillStyle = AMBER; g.fill(shape('M0 1C-7 -3 -6 -11 0 -22C6 -11 7 -3 0 1Z'));
    g.fillStyle = '#fff3cf'; g.fill(shape('M0 0C-4 -3 -3 -8 0 -13C3 -8 4 -3 0 0Z'));
    g.restore();
  } else if (smoke < 1) {
    g.strokeStyle = `rgba(225,226,214,${0.6 * (1 - smoke)})`; g.lineWidth = 3; g.beginPath();
    for (let k = 0; k <= 12; k++) { const y = top - 8 - (k / 12) * 38 * Math.min(1, smoke * 2 + 0.2); g.lineTo(50 + Math.sin(k * 0.8 + smoke * 7) * k * 0.7, y); }
    g.stroke();
  }
}

export type JarKind = 'frog' | 'herbs' | 'odd';
/** A jar with a paper label. What is inside looks out when it is shaken (`stir` 0..1). */
export function jar(g: G, kind: JarKind, stir = 0, marked = false) {
  const p = painter(g, IRON, 5), body = turned('M50 30L66 30C67 36 78 38 78 48L78 80Q78 87 70 87L50 87');
  g.fillStyle = '#7e918840'; g.fill(shape(body));
  const inside = { frog: '#7f8f62', herbs: '#93875a', odd: '#8f6f63' }[kind], y = 56 - stir * 5;
  g.save(); g.clip(shape(body)); g.fillStyle = inside; g.fillRect(20, y, 60, 40);
  g.fillStyle = '#ffffff26'; g.fillRect(20, y, 60, 3); g.restore();
  if (kind === 'frog') for (const x of [40, 60]) { p.dot(x, y - 1, 7, '#a7b581'); p.dot(x + stir * 2, y - 1, 3, INK); }
  if (kind === 'herbs') for (const [x, a] of [[36, -8], [48, 3], [62, 7]] as const) { p.seam(`M${x} 60Q${x + a * 0.3} 46 ${x + a} ${40 - stir * 6}`, 3, '#a7b581'); }
  if (kind === 'odd') { p.dot(41, y - 2, 6.500, '#d9c7a4'); p.dot(56, y + 2, 5, '#cdb894'); p.dot(64, y - 4 - stir * 8, 4, '#d9c7a4'); }
  p.seam(body, 4.6, IRON.line);
  p.seam('M28 50V74', 3.4, '#ffffff55');
  painter(g, WOOD, 5).solid('M35 30V20Q50 16 65 20V30Q50 34 35 30Z');
  const l = painter(g, PAGE, 3.4);
  l.solid('M30 60H70V80H30Z');
  if (kind === 'frog') l.seam('M40 74C38 66 45 64 50 67C55 64 62 66 60 74ZM43 66V65M57 66V65', 2.6, PAGE.line);
  if (kind === 'herbs') l.seam('M50 77V64M50 70C44 70 42 67 42 64M50 73C56 73 58 70 58 67', 2.6, PAGE.line);
  if (kind === 'odd') l.seam('M45 67C45 62 55 62 55 67C55 70 50 70 50 73M50 77V77.200', 3, PAGE.line);
  if (marked) { g.strokeStyle = dusty(g, CHALK); g.lineWidth = 4; g.stroke(shape('M16 92Q50 98 84 92')); }
}

/** The owl sits on two books. `dx`, `dy` where it looks; `turn` 0..1 the head goes all the way round; `shut` per eye. */
export function owl(g: G, dx: number, dy: number, turn = 0, shutL = 0, shutR = 0, up = 0) {
  const w = painter(g, WOOD, 5), p = painter(g, PLUME, 5);
  w.solid('M14 80H84V90H14Z', '#5b6b61'); w.solid('M20 70H78V80H20Z', '#6e4f44');
  w.seam('M22 75H74M18 85H80', 2, '#d9cba8');
  p.solid(turned('M50 26C68 26 76 42 74 56C73 65 66 71 58 72L50 72'));
  p.solid(turned('M50 44C60 44 64 52 62 60C60 67 56 70 50 71'), PLUME.belly, 0);
  p.seam('M43 54L46 57L49 54M51 54L54 57L57 54M47 62L50 65L53 62', 2, PLUME.fill[2]);
  p.solid('M27 44C22 56 26 66 34 70C36 60 34 50 31 43Z', PLUME.fill[2], 4); p.solid('M73 44C78 56 74 66 66 70C64 60 66 50 69 43Z', PLUME.fill[2], 4);
  p.seam('M44 72V75M48 72V75M53 72V75M57 72V75', 3, WAX.seam);
  g.save(); g.translate(0, -up * 5);
  p.solid('M27 12L38 17Q50 13 62 17L73 12C76 22 76 34 68 40Q50 50 32 40C24 34 24 22 27 12Z');
  // Going round: the face slides out on one side and comes back on the other.
  const a = turn * Math.PI * 2, side = Math.sin(a) * 26, front = Math.cos(a);
  g.beginPath(); g.save(); g.clip(shape('M27 12L38 17Q50 13 62 17L73 12C76 22 76 34 68 40Q50 50 32 40C24 34 24 22 27 12Z'));
  if (front > -0.2) {
    const k = Math.max(0.2, front);
    for (const [m, shut] of [[-1, shutL], [1, shutR]] as const) {
      const x = 50 + side + m * 11.5 * k;
      g.fillStyle = PLUME.seam; g.beginPath(); g.ellipse(x, 28, 10.5 * k, 10.5, 0, 0, 7); g.fill();
      if (shut > 0.8) { g.strokeStyle = PLUME.line; g.lineWidth = 2.6; g.beginPath(); g.arc(x, 26, 6 * k, 0.3, Math.PI - 0.3); g.stroke(); }
      else { g.fillStyle = AMBER; g.beginPath(); g.ellipse(x, 28, 7 * k, 7 * (1 - shut), 0, 0, 7); g.fill(); g.fillStyle = PLUME.eye; g.beginPath(); g.ellipse(x + dx * 2.6 * k, 28 + dy * 2.4, 3.9 * k, 3.9 * (1 - shut), 0, 0, 7); g.fill(); }
    }
    p.solid(`M${50 + side - 3.5 * k} 31H${50 + side + 3.5 * k}L${50 + side} 39Z`, WAX.fill[2], 2.4);
  } else p.seam('M40 24L43 27L46 24M54 24L57 27L60 24M47 32L50 35L53 32', 2.2, PLUME.fill[2]);
  g.restore(); g.restore();
}

/** The master's book, open. `page` counts; `turn` 0..1 a leaf goes over. */
export function book(g: G, page: number, turn = 0) {
  const p = painter(g, PAGE, 4.4), w = painter(g, WOOD, 5);
  w.solid('M4 40L50 45L96 40V88L50 92L4 88Z', '#5a3d36');
  p.solid('M8 37Q30 31 50 40Q70 31 92 37V83Q70 78 50 87Q30 78 8 83Z');
  p.seam('M50 40V86', 2.4, PAGE.fill[2]);
  const line = (x: number, y: number, l: number) => `M${x} ${y}h${l}`, PICT = [
    'M23 62C20 53 28 50 33 54C38 50 46 53 43 62ZM28 52V50M38 52V50', 'M33 46L43 64H23ZM33 44V40', 'M33 50C40 50 43 56 43 59H23C23 56 26 50 33 50ZM30 59V66H36V59', 'M25 52H41C41 62 38 66 33 66C28 66 25 62 25 52ZM41 54C46 54 46 60 40 60',
    'M23 60C20 50 28 47 33 52C38 47 46 50 43 60ZM28 49V47M38 49V47M27 44L30 40L33 43L36 40L39 44',
  ];
  p.seam(PICT[page % PICT.length]!, 2.6, PAGE.line);
  p.seam(line(18, 73, 24) + line(20, 77.5, 17), 1.8);
  for (let i = 0; i < 6; i++) p.seam(line(58, 47 + i * 5.6, [28, 24, 27, 17, 26, 20][(i + page) % 6]!), 1.8);
  p.solid('M71 34L76 34L77 97L73.500 92L70 97Z', '#8a5a43', 2.6);
  if (turn > 0 && turn < 1) {
    const c = Math.cos(turn * Math.PI), x = 50 + 41 * c, y = -13 * Math.sin(turn * Math.PI);
    p.solid(`M50 40Q${50 + 22 * c} ${33 + y} ${x.toFixed(1)} ${(37 + y).toFixed(1)}V${(83 + y).toFixed(1)}Q${50 + 22 * c} ${79 + y} 50 87Z`);
  }
}

/** A crooked wand that writes by itself. It points down at 0, 0. */
export function wand(g: G) {
  const p = painter(g, WOOD, 5);
  p.solid('M-2.500 -5C3 -16 -2 -24 4 -36C8 -46 4 -54 11 -66L18 -63C12 -52 16 -44 11 -33C6 -22 10 -14 3 -4Z');
  p.seam('M5 -32L11 -30M9 -50L14 -48', 2);
  p.solid('M-3 -4L0 3L3.500 -4Z', CHALK, 3);
}
/** Nobody has asked it to sweep. */
export function broom(g: G, bend: number) {
  const p = painter(g, WOOD, 5), b = painter(g, WAX, 5);
  p.solid('M47 -20H53V52H47Z');
  b.solid(`M42 50H58L${70 + bend * 9} 86L${30 + bend * 9} 86Z`, '#a8925f');
  b.seam(`M46 56L${40 + bend * 9} 83M50 56L${50 + bend * 9} 83M54 56L${60 + bend * 9} 83`, 2, '#6d5c3a');
  b.seam('M42 54H58', 3, '#6e3f33');
}
/** The mouse who lives here, for once. Looks to the right. */
export function mouse(g: G, step: number) {
  const p = painter(g, PLUME, 4.6);
  p.seam('M24 76C10 78 12 62 2 64', 3.4, PLUME.line);
  p.solid('M22 84C16 62 38 50 58 58C74 60 86 72 92 80Q90 84 82 84Z', PLUME.fill[0]);
  p.solid('M60 60C52 50 62 42 68 48C72 52 70 58 66 61Z', PLUME.belly, 4);
  p.dot(76, 70, 2.4); p.dot(91.500, 79, 2.4);
  p.seam(`M34 85l${step * 4} 4M66 85l${-step * 4} 4`, 3.4, PLUME.line);
}
export const spark = (g: G, x: number, y: number, r: number, color: string) => { g.fillStyle = color; g.fill(shape(twinkle(x, y, r))); };
