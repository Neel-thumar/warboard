/** What people are turned into. The same square of 100 by 100 as the pieces, feet at y = 86. */
import type { Color, PieceSymbol } from '@chess/core';
import type { G } from './chalk';
import { BODY, SIDE, hat, painter, shape, turned, twinkle, type Side } from './pieces';

export type Kind = 'frog' | 'toadstool' | 'teacup' | 'feather' | 'moth' | 'turnip' | 'cloud' | 'snail' | 'key' | 'swan';
export type Look = {
  /** Where it looks, -1..1; how far the eyes are shut; how wide the mouth; legs stretched in a jump. */
  dx?: number; shut?: number; mouth?: number; jump?: number; cross?: boolean;
  /** What it still wears from before. */
  was?: PieceSymbol;
};
type Box = { x0: number; y0: number; x1: number; y1: number };
type Thing = {
  /** One closed line round it: what the old shape is bent into. */
  body: string;
  paint(g: G, s: Side, o: Look): void;
  /** What sticks out first, while the rest is still a chess piece. u 0..1. */
  first(g: G, s: Side, u: number, b: Box): void;
};
const at = (g: G, x: number, y: number, k: number, fn: () => void, turn = 0) => { if (k < 0.01) return; g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); fn(); g.restore(); };
const disc = (g: G, x: number, y: number, rx: number, ry: number, fill: string, line = '', w = 4) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } g.fillStyle = fill; g.fill(); };

/** A frog's eye: a bump, a wide pupil, a lid that comes from above. */
function eye(g: G, s: Side, x: number, y: number, r: number, o: Look) {
  disc(g, x, y, r, r, s.skin, s.line, 5);
  const shut = Math.max(o.shut ?? 0, 0);
  if (shut > 0.85) { g.strokeStyle = s.line; g.lineWidth = 2.6; g.beginPath(); g.arc(x, y - 1, r * 0.62, 0.35, Math.PI - 0.35); g.stroke(); return; }
  disc(g, x, y, r * 0.7, r * 0.7, s === SIDE.w ? '#fffdf4' : '#f0dcae');
  disc(g, x + (o.dx ?? 0) * r * 0.26, y + 0.5, r * 0.4, r * 0.3, s.line);
  // Offended is not tired: the lids slope towards the nose, and the eyes stay wide awake.
  if (shut > 0 || o.cross) {
    const y0 = y - r * 0.8 + r * 1.5 * shut, inner = x < 50 ? 1 : -1, tilt = o.cross ? r * 0.42 : 0;
    g.save(); g.beginPath(); g.arc(x, y, r * 0.78, 0, 7); g.clip();
    g.beginPath(); g.moveTo(x - r, y - r * 1.2); g.lineTo(x + r, y - r * 1.2); g.lineTo(x + r, y0 + tilt * (inner > 0 ? 1.5 : 0.2)); g.lineTo(x - r, y0 + tilt * (inner > 0 ? 0.2 : 1.5)); g.closePath();
    g.fillStyle = s.skin; g.fill(); g.strokeStyle = s.line; g.lineWidth = 2.4; g.stroke();
    g.restore();
  }
}
/** What a frog keeps of its former life. The middle of the brim is at 0, 0. */
export function wears(g: G, s: Side, was: PieceSymbol) {
  const p = painter(g, s, 5);
  if (was === 'p') hat(g, s, 5);
  if (was === 'r') { p.solid('M-13 0V-17H-6V-11H-3.500V-17H3.500V-11H6V-17H13V0Z', s.fill[1]); p.seam('M-10 -4H10', 2.2); }
  if (was === 'b') { p.solid('M-13 0C-15 -10 -6 -18 2 -25C9 -17 15 -10 13 0Z', s.fill[1]); p.seam('M7 -15L1 -6', 2.8); p.seam('M-11 -1.500H11', 2); }
  if (was === 'n') { p.solid('M-6 0L1 -25L8 0Z', s.seam); p.seam('M-3 -6L6 -8M-1 -13L4 -14.500', 1.8, s.line); }
  if (was === 'q') { p.solid('M-14 0L-17 -14L-7 -7L0 -18L7 -7L17 -14L14 0Z', s === SIDE.w ? s.fill[0] : s.seam); }
  if (was === 'k') { p.solid('M-17 0C-24 -12 -8 -19 0 -9C8 -19 24 -12 17 0Z', s.fill[1]); p.solid('M-2.500 -26H2.500V-22H7V-17H2.500V-9H-2.500V-17H-7V-22H-2.500Z', s === SIDE.w ? s.fill[0] : s.seam, 4.4); p.seam('M-14 -3Q0 -7 14 -3', 2); }
}

const PALE = (s: Side) => s === SIDE.w;
export const THING: Record<Kind, Thing> = {
  frog: {
    body: turned('M50 46C68 45 80 51 80 60C80 65 77 68 74 70C82 73 85 80 83 86L50 86'),
    paint(g, s, o) {
      const p = painter(g, s, 5.4), j = o.jump ?? 0, up = o.mouth ?? 0;
      // Behind: the long legs, folded or stretched.
      for (const k of [-1, 1]) at(g, 50 + k * 27, 74, 1, () => { g.scale(k, 1); p.solid(j > 0.3 ? 'M-10 -8C4 -8 12 4 14 22L24 27L8 28C2 14 -4 8 -12 8Z' : 'M-12 -10C4 -14 14 -4 12 6L20 11Q21 14 17 14L-10 14Z', s.skin); });
      p.solid(turned('M50 44C67 44 77 51 77 60C77 70 72 80 66 84L50 85'), s.skin);
      p.solid(turned('M50 68C62 68 66 74 63 83L50 84'), s.belly, 0);
      if (up > 0.02) disc(g, 50, 73 - up * 2, 14 + 13 * up, 6 + 9 * up, s.belly, s.line, 4);
      for (const k of [-1, 1]) at(g, 50 + k * 13, 82, 1, () => { g.scale(k, 1); p.solid(j > 0.3 ? 'M-4 -10C2 -6 4 0 6 10L12 13L0 14L-6 -4Z' : 'M-5 -9C2 -8 3 -3 3 0L10 2Q12 4 9 4.500H-5Z', s.skin, 4.4); });
      if (o.was) at(g, 50, 45, o.was === 'k' ? 1.15 : 1, () => wears(g, s, o.was!), o.was === 'p' ? -0.1 : 0);
      eye(g, s, 32, 43, 10, o); eye(g, s, 68, 43, 10, o);
      p.seam(up ? 'M27 60Q50 65 73 60' : o.cross ? 'M29 64Q50 57 71 64' : 'M28 60Q50 67 72 60', 3, s.line);
      p.dot(47, 55, 1.3, s.line); p.dot(53, 55, 1.3, s.line);
      p.dot(70, 72, 2.2, s.seam); p.dot(29, 71, 1.8, s.seam); p.dot(74, 66, 1.5, s.seam);
    },
    first(g, s, u, b) {
      const p = painter(g, s, 5);
      for (const k of [-1, 1]) at(g, k < 0 ? b.x0 + 8 : b.x1 - 8, b.y1 - 14, u, () => { g.scale(k, 1); p.solid('M-12 -10C4 -14 14 -4 12 6L20 11Q21 14 17 14L-10 14Z', s.skin); });
      const x = (b.x0 + b.x1) / 2, r = 9;
      eye(g, s, x - 13, b.y0 + 5, r * u, {}); eye(g, s, x + 13, b.y0 + 5, r * u, {});
    },
  },
  toadstool: {
    body: turned('M50 22C74 22 89 42 89 53Q89 60 80 60L59 60C58 70 60 78 65 86L50 86'),
    paint(g, s) {
      const p = painter(g, s, 5.4);
      p.solid(turned('M50 56L60 56C58 68 60 78 65 84Q64 87 60 87L50 87'), PALE(s) ? '#fbf6e6' : '#b8a595');
      p.seam('M44 66V80M54 70V82', 2, PALE(s) ? s.seam : s.line);
      p.solid(turned('M50 22C74 22 89 42 89 53Q89 60 80 60L50 60'), PALE(s) ? s.fill[1] : s.fill[0]);
      for (const [x, y, rx, ry] of [[43, 34, 7, 5.500], [66, 41, 6, 5], [25, 49, 5, 4.500], [50, 51, 5, 4], [78, 53, 3.500, 3]] as const) disc(g, x, y, rx, ry, s.seam);
    },
    first(g, s, u, b) { at(g, (b.x0 + b.x1) / 2, b.y0 + 12, u * 0.8, () => { const p = painter(g, s, 6); p.solid('M-38 6Q-40 0 -34 -8C-24 -26 24 -26 34 -8Q40 0 38 6Z', s.fill[1]); for (const [x, y] of [[-14, -10], [6, -14], [22, -4]] as const) disc(g, x, y, 5, 4, s.seam); }); },
  },
  teacup: {
    body: 'M18 44L78 44C78 64 68 78 58 80L62 86L34 86L38 80C28 78 18 64 18 44Z',
    paint(g, s) {
      const p = painter(g, s, 5.4);
      p.seam('M76 51C94 47 94 70 71 69', 12, s.line); p.seam('M76 51C94 47 94 70 71 69', 5.4, s.fill[1]);
      p.solid('M18 84Q48 92 78 84Q74 91 62 91H34Q22 91 18 84Z', s.fill[2]);
      p.solid('M18 44L78 44C78 64 68 79 58 82H38C28 79 18 64 18 44Z');
      disc(g, 48, 44, 30, 7, PALE(s) ? '#c9a36f' : '#7c5139', s.line, 4);
      p.seam('M23 58Q48 67 73 58', 2.8); p.dot(48, 70, 3, s.seam);
    },
    first(g, s, u, b) { at(g, b.x1 - 6, (b.y0 + b.y1) / 2, u, () => { const p = painter(g, s); p.seam('M0 -14C24 -18 24 14 -2 12', 12, s.line); p.seam('M0 -14C24 -18 24 14 -2 12', 5.4, s.fill[1]); }); },
  },
  feather: {
    body: 'M26 88C24 74 26 54 38 38C48 25 62 15 80 12C82 30 78 48 66 60C56 70 44 74 34 76L30 89Z',
    paint(g, s) {
      const p = painter(g, s, 5.4);
      p.seam('M22 92L36 70', 4.4, s.line);
      p.solid('M30 77C24 60 28 48 40 36C50 25 62 15 80 12C82 30 78 48 66 60L58 60L60 65C50 72 40 76 30 77Z');
      p.seam('M27 84C36 62 52 40 74 19', 2.8); p.seam('M42 57L36 49M50 46L45 37M59 36L55 27M43 57L57 58M52 45L67 46M61 34L75 33', 1.9);
    },
    first(g, s, u, b) { at(g, b.x1 - 8, b.y0 + 18, u, () => { const p = painter(g, s); for (const a of [0, 0.5, 1]) { g.save(); g.rotate(a); p.solid('M0 4C4 -10 14 -16 28 -18C28 -6 18 4 0 4Z', s.fill[1], 4.5); g.restore(); } }); },
  },
  moth: {
    body: turned('M50 40C56 30 78 20 91 30C94 45 86 57 73 60C79 68 73 80 63 80C56 78 53 74 50 72'),
    paint(g, s, o) {
      const p = painter(g, s, 5), k = 1 - (o.jump ?? 0) * 0.72;
      for (const m of [-1, 1]) at(g, 50, 0, 1, () => {
        g.scale(m * k, 1);
        p.solid('M2 54C10 56 26 62 25 72C22 82 8 80 2 66Z', s.fill[2]);
        p.solid('M1 46C8 32 28 20 41 30C44 46 34 60 14 60L1 56Z', s.fill[1]);
        disc(g, 27, 42, 6, 6, s.seam); disc(g, 27, 42, 2.4, 2.4, s.line);
        p.seam('M8 50Q24 56 36 48', 2.2);
      });
      p.solid('M50 38C55 40 55 62 50 74C45 62 45 40 50 38Z', s.fill[0], 4.4);
      p.seam('M48 38C46 30 40 26 36 26M52 38C54 30 60 26 64 26', 2.4, s.line);
    },
    first(g, s, u, b) { for (const m of [-1, 1]) at(g, m < 0 ? b.x0 + 12 : b.x1 - 12, (b.y0 + b.y1) / 2 - 4, u * 0.8, () => { g.scale(m, 1); const p = painter(g, s); p.solid('M0 8C2 -14 20 -26 34 -16C36 2 22 14 0 14Z', s.fill[1]); disc(g, 20, -4, 5, 5, s.seam); }); },
  },
  turnip: {
    body: turned('M50 36C70 33 86 45 84 60C81 73 62 78 55 85L50 91'),
    paint(g, s) {
      const p = painter(g, s, 5.4), leaf = PALE(s) ? '#93a47c' : '#66704e';
      for (const a of [-0.55, 0.5, 0]) at(g, 50, 40, 1, () => { p.solid('M0 0C-12 -10 -10 -26 0 -34C10 -26 12 -10 0 0Z', leaf, 4.6); p.seam('M0 -4V-24', 1.8, s.line); }, a);
      p.solid(turned('M50 36C70 33 86 45 84 60C81 73 62 78 55 85L50 91'));
      g.save(); g.clip(shape(turned('M50 36C70 33 86 45 84 60C81 73 62 78 55 85L50 91'))); g.globalAlpha *= 0.55; g.fillStyle = s.seam; g.fillRect(10, 30, 80, 17); g.restore();
      p.seam('M24 62Q32 66 40 64M66 70Q72 69 76 66', 2);
    },
    first(g, s, u, b) { for (const a of [-0.55, 0.5, 0]) at(g, (b.x0 + b.x1) / 2, b.y0 + 8, u * 0.9, () => { const p = painter(g, s); p.solid('M0 0C-12 -10 -10 -26 0 -34C10 -26 12 -10 0 0Z', PALE(s) ? '#93a47c' : '#66704e', 4.6); }, a); },
  },
  cloud: {
    body: 'M24 66C8 66 6 46 22 44C22 29 40 23 49 33C57 21 77 26 77 42C93 43 93 66 77 66Z',
    paint(g, s, o) {
      const p = painter(g, s, 5.4);
      p.solid(THING.cloud.body);
      p.seam('M30 46C30 38 40 35 45 40M60 40C64 35 71 38 71 44', 2.4);
      if (o.jump) for (let i = 0; i < 4; i++) { const u = (o.jump * 3 + i * 0.29) % 1; g.globalAlpha *= 1; p.seam(`M${31 + i * 13} ${72 + u * 16}l-2 7`, 3, s.seam); }
    },
    first(g, s, u, b) { for (const [x, y, r] of [[-20, 4, 12], [0, -4, 15], [19, 5, 11]] as const) disc(g, (b.x0 + b.x1) / 2 + x * u, b.y0 + 6 + y, r * u, r * u, s.fill[1], s.line); },
  },
  snail: {
    body: 'M12 56C14 50 22 52 24 60L28 68C28 44 42 32 58 34C76 36 84 50 82 66C82 72 80 76 78 80Q88 82 90 86L22 86Q16 84 15 76Z',
    paint(g, s, o) {
      const p = painter(g, s, 5.4), n = o.shut ?? 0;
      if (n < 0.9) {
        p.seam(`M17 ${58 + n * 14}L11 ${45 + n * 24}M21 ${58 + n * 14}L23 ${44 + n * 24}`, 3.4, s.line);
        p.dot(11, 45 + n * 24, 3.2, s.line); p.dot(23, 44 + n * 24, 3.2, s.line);
        p.solid('M12 62C12 54 22 54 24 62L28 74C32 78 36 78 40 78L78 79Q90 82 91 87L24 87Q16 85 15 77Z', s.skin);
      }
      p.solid('M56 34C72 34 83 45 83 59C83 73 72 82 56 82C40 82 30 73 30 59C30 45 40 34 56 34Z');
      p.seam('M56 82C70 80 76 70 74 58C72 46 60 42 51 46C41 50 40 62 47 68C54 73 64 68 63 60C62 54 54 53 53 59', 3);
    },
    first(g, s, u, b) { at(g, b.x0 + 8, b.y1 - 24, u, () => { const p = painter(g, s); p.seam('M-4 0L-10 -14M2 0L4 -15', 3.4, s.line); p.dot(-10, -14, 3.2, s.line); p.dot(4, -15, 3.2, s.line); p.solid('M-10 4C-10 -4 4 -4 5 4L14 22H-4Z', s.skin); }); },
  },
  key: {
    body: 'M50 12C68 12 74 34 56 43L56 68L70 68L70 75L64 75L64 82L56 82L56 88L44 88L44 43C26 34 32 12 50 12Z',
    paint(g, s) {
      const p = painter(g, s, 5.4), m = PALE(s) ? s.fill[1] : s.seam;
      p.solid('M45 40H55V67H70V74H64V82H55V88H45Z', m);
      disc(g, 50, 27, 17, 16, m, s.line, 5.4); disc(g, 50, 27, 8, 7.500, s.line);
      p.seam('M44 47H56', 3, s.line);
    },
    first(g, s, u, b) { at(g, (b.x0 + b.x1) / 2, b.y0 + 4, u, () => { disc(g, 0, 0, 15, 14, PALE(s) ? s.fill[1] : s.seam, s.line, 5); disc(g, 0, 0, 7, 6.500, s.line); }); },
  },
  swan: {
    body: 'M35 13C27 8 18 13 18 21L8 28L20 29C27 30 28 36 25 42C16 54 12 70 22 80C28 85 38 86 48 86L70 86C86 84 95 68 95 47C86 54 80 50 73 54C62 47 51 50 43 60C38 63 35 58 38 51C45 39 48 20 35 13Z',
    paint(g, s, o) {
      const p = painter(g, s, 5.4);
      p.solid('M20 18L6 26Q5 30 10 30L22 27Z', s.seam, 4.6);
      p.solid('M35 13C27 8 18 13 18 21C18 28 29 30 25 42C16 54 12 70 22 80C28 85 38 86 48 86L70 86C86 84 95 68 95 47C86 54 80 50 73 54C62 47 51 50 43 60C38 63 35 58 38 51C45 39 48 20 35 13Z');
      p.seam('M44 66C56 58 72 62 90 58M46 73C58 68 72 72 85 68M52 79C62 77 70 79 76 77', 2.6);
      if ((o.shut ?? 0) > 0.5) p.seam('M23 19H29', 2.4, s.eye); else p.dot(26 + (o.dx ?? 0), 19, 2.4);
      at(g, 32, 13, 0.62, () => wears(g, s, 'q'), 0.16);
    },
    first(g, s, u, b) { at(g, b.x0 + 10, b.y0 + 30, u, () => { const p = painter(g, s); p.solid('M4 14C-4 6 -4 -6 2 -14C-4 -20 -14 -18 -16 -10L-28 -4L-14 -2C-10 0 -14 10 -8 20Z', s.fill[1]); p.dot(-8, -9, 2.4); }); },
  },
};

/** 72 points round a closed line, clockwise from the lowest place in the middle, so that two shapes can be bent into each other. */
const rounds = new Map<string, number[]>();
export function round(d: string) {
  let out = rounds.get(d);
  if (out) return out;
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  e.setAttribute('d', d);
  const all = e.getTotalLength(), n = 72, p = Array.from({ length: n }, (_, i) => e.getPointAtLength((i / n) * all));
  let area = 0, low = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % n]!; area += a.x * b.y - b.x * a.y; if (Math.hypot(a.x - 50, a.y - 90) < Math.hypot(p[low]!.x - 50, p[low]!.y - 90)) low = i; });
  out = [];
  for (let i = 0; i < n; i++) { const a = p[(((area > 0 ? low + i : low - i) % n) + n) % n]!; out.push(a.x, a.y); }
  rounds.set(d, out);
  return out;
}
const blend = (a: string, b: string, u: number) => { const n = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16), h = (i: number) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * Math.min(1, Math.max(0, u))); return `rgb(${h(1)},${h(3)},${h(5)})`; };

/** Between two shapes: `u` 0 is still the piece, 1 already the thing. It may shoot a little over. */
export function paintBetween(g: G, type: PieceSymbol, color: Color, kind: Kind, u: number, first: number) {
  const s = SIDE[color], t = THING[kind], a = round(BODY[type]), b = round(t.body), box: Box = { x0: 200, y0: 200, x1: -200, y1: -200 };
  g.beginPath();
  for (let i = 0; i < a.length; i += 2) {
    const x = a[i]! + (b[i]! - a[i]!) * u, y = a[i + 1]! + (b[i + 1]! - a[i + 1]!) * u;
    box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
    g.lineTo(x, y);
  }
  g.closePath();
  g.lineJoin = 'round'; g.strokeStyle = s.line; g.lineWidth = 6; g.stroke();
  g.fillStyle = blend(s.fill[1], kind === 'frog' || kind === 'snail' ? s.skin : s.fill[1], u * 1.3); g.fill();
  t.first(g, s, first, box);
}
/** A little cloud of chalk with stars in it: something has just changed. u 0..1. */
export function pop(g: G, u: number, color: string) {
  if (u <= 0 || u >= 1) return;
  const r = 26 + 34 * (1 - (1 - u) ** 3);
  g.save(); g.globalAlpha *= Math.min(1, (1 - u) * 1.8); g.fillStyle = g.strokeStyle = color; g.lineWidth = 3.4 * (1 - u * 0.5); g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3, x = 50 + Math.cos(a) * r, y = 54 + Math.sin(a) * r;
    if (i % 3) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9 * (1 - u), y + Math.sin(a) * 9 * (1 - u)); g.stroke(); } else g.fill(shape(twinkle(Math.round(x), Math.round(y), 5)));
  }
  g.restore();
}
