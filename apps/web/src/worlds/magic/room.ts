/** The cellar floor from above, the chalked board on it, and where the master's things lie. Also used by the first page. */
import { rng } from '../kit/timeline';
import { CHALK, RUNES, chalk, dusty, put, ring, type G, type Line } from './chalk';

export type Board = { x: number; y: number; cell: number; flipped: boolean };
export const LIGHT = '#adb5a7', DARK = '#6c7971', FLOOR = '#49544e';

const TONES = ['#4b5650', '#46514b', '#505b54', '#434e48', '#4d5852'];
function slabs(g: G, W: number, H: number, b: Board) {
  const r = rng('slabs'), h = Math.max(84, b.cell * 2.1), top = b.y - Math.ceil(b.y / h) * h - h * 0.35, gap = Math.max(1.6, b.cell * 0.035);
  g.fillStyle = '#303a35'; g.fillRect(0, 0, W, H);
  for (let y = top, row = 0; y < H; y += h, row++) for (let x = -r() * h * 1.4; x < W;) {
    const w = h * (1 + r() * 1.1), a = x + gap, c = y + gap, ww = w - gap * 2, hh = h - gap * 2;
    const j = () => (r() - 0.5) * gap * 1.6, lie = new Path2D();
    lie.moveTo(a + j() + gap, c + j()); lie.lineTo(a + ww * 0.5, c + j() * 0.7); lie.lineTo(a + ww - gap + j(), c + j()); lie.lineTo(a + ww + j(), c + gap); lie.lineTo(a + ww + j(), c + hh - gap); lie.lineTo(a + ww - gap, c + hh + j()); lie.lineTo(a + gap, c + hh + j()); lie.lineTo(a + j(), c + hh * 0.5); lie.closePath();
    g.fillStyle = TONES[Math.floor(r() * TONES.length)]!; g.fill(lie);
    g.save(); g.clip(lie);
    // Where the slate has split in thin leaves.
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const x0 = a + r() * ww, y0 = c + r() * hh, l = h * (0.2 + r() * 0.5), s = (r() - 0.5) * 0.5;
      for (const [d, color] of [[0, 'rgba(24,32,29,.34)'], [1.2, 'rgba(214,224,212,.09)']] as const) {
        g.strokeStyle = color; g.beginPath(); g.moveTo(x0, y0 + d); g.quadraticCurveTo(x0 + l * 0.5, y0 + d + l * s, x0 + l, y0 + d + l * s * 1.4); g.stroke();
      }
    }
    g.strokeStyle = 'rgba(222,230,218,.1)'; g.lineWidth = gap; g.stroke(lie);
    g.restore();
    // Moss lives in a few of the joints.
    if (r() < 0.34) for (let i = 0; i < 16; i++) {
      const mx = a + ww * 0.1 + r() * r() * ww * 0.8, my = c + hh + gap * (0.6 + (r() - 0.5) * 2.4), mr = gap * (0.5 + r() * 1.1);
      g.fillStyle = r() < 0.5 ? '#5f6b49' : '#6f7a54'; g.beginPath(); g.ellipse(mx, my, mr * 1.5, mr, 0, 0, 7); g.fill();
    }
    x += w;
  }
}

export function paintFloor(g: G, W: number, H: number, b: Board, wide: boolean) {
  const { x, y, cell } = b, size = cell * 8, cx = x + size / 2, cy = y + size / 2, r = rng('board');
  slabs(g, W, H, b);
  const far = g.createRadialGradient(cx, cy, size * 0.45, cx, cy, Math.max(size, W * 0.72));
  far.addColorStop(0, 'rgba(20,28,27,0)'); far.addColorStop(1, 'rgba(16,22,22,.46)');
  g.fillStyle = far; g.fillRect(0, 0, W, H);
  // The circle came first. Then it turned out that the board does not fit into it.
  const w = Math.max(1.6, cell * 0.042);
  chalk(g, [ring(cx, cy, cell * 4.66, 0.01, 0.985, 160)], w, 1, 0.8);
  chalk(g, [ring(cx, cy, cell * 5.2, 0.27, 0.99, 160)], w * 1.4, 1, 0.8);
  if (wide) { chalk(g, [ring(cx, cy, cell * 6.35, 0.6, 0.97, 200)], w * 0.8, 1, 0.42); chalk(g, [ring(cx, cy, cell * 6.5, 0.1, 0.98, 200)], w * 0.8, 1, 0.42); }
  for (let i = 0; i < 40; i++) {
    const a = ((i + 0.5) / 40) * Math.PI * 2, d = cell * 4.93, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    if (Math.max(Math.abs(px - cx), Math.abs(py - cy)) > cell * 4.25) chalk(g, put(RUNES[Math.floor(r() * RUNES.length)]!, px, py, cell * 0.14, a + Math.PI / 2 + (r() - 0.5) * 0.24), w * 0.85, 1, 0.72);
  }
  // A frame, drawn along a slat that slipped a little at the corners.
  g.fillStyle = '#58645d'; g.fillRect(x - cell * 0.07, y - cell * 0.07, size + cell * 0.14, size + cell * 0.14);
  for (let i = 0; i < 64; i++) {
    const f = i % 8, row = i >> 3, sx = x + f * cell, sy = y + row * cell, dark = (f + row) % 2 === 1;
    g.fillStyle = dark ? DARK : LIGHT; g.fillRect(sx, sy, cell + 0.4, cell + 0.4);
    const shade = (r() - 0.5) * 0.05; g.fillStyle = shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(20,30,28,${-shade})`; g.fillRect(sx, sy, cell, cell);
    g.save(); g.beginPath(); g.rect(sx, sy, cell, cell); g.clip();
    if (dark) {
      g.lineWidth = 1;
      for (let k = 0; k < 2; k++) { const lx = sx + r() * cell * 0.6, ly = sy + r() * cell, l = cell * (0.25 + r() * 0.4); g.strokeStyle = 'rgba(28,38,35,.2)'; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx + l, ly + (r() - 0.5) * cell * 0.16); g.stroke(); }
    } else {
      // Filled in with the flat of the chalk, always in the same direction, not always with patience.
      g.strokeStyle = dusty(g, '#d3d9c9'); g.globalAlpha = 0.3; g.lineWidth = cell * 0.1;
      const n = 7; g.beginPath();
      for (let k = -1; k <= n; k++) { const o = (k + r() * 0.35) * ((cell * 2) / n); g.moveTo(sx + o + cell * 0.08, sy - 2); g.lineTo(sx + o - cell * 0.92, sy + cell + 2); }
      g.stroke();
    }
    g.restore();
  }
  const m = cell * 0.045, e = (k: number): Line[] => [[x - k, y - k * 1.6, x + size + k * 1.4, y - k], [x + size + k, y - k * 1.8, x + size + k, y + size + k * 1.5], [x + size + k * 1.7, y + size + k, x - k * 1.4, y + size + k], [x - k, y + size + k * 1.8, x - k, y - k * 1.5]];
  chalk(g, e(m), w * 1.25, 1, 0.95);
}
/** Letters and numbers in the corners of the outer squares. */
export function paintNames(g: G, b: Board, font: string) {
  const size = Math.max(9, b.cell * 0.17);
  g.textBaseline = 'alphabetic';
  for (let i = 0; i < 8; i++) {
    g.font = `700 ${size * 1.08}px ${font}`;
    const f = b.flipped ? 7 - i : i;
    g.textAlign = 'right'; g.fillStyle = i % 2 ? '#39453f' : '#e6eadd'; g.fillText('abcdefgh'[f]!, b.x + (i + 1) * b.cell - size * 0.24, b.y + b.cell * 8 - size * 0.26);
    g.font = `800 ${size}px 'Alegreya Variable', serif`; g.textAlign = 'left'; g.fillStyle = i % 2 ? '#e6eadd' : '#39453f'; g.fillText(String(b.flipped ? i + 1 : 8 - i), b.x + size * 0.24, b.y + i * b.cell + size * 0.86);
  }
}

export type What = 'candle' | 'jar' | 'owl' | 'book' | 'wand';
/** Foot in the middle, and how many pixels 100 units are. */
export type Spot = { what: What; n: number; x: number; y: number; k: number };
export type Room = { spots: Spot[]; seat(color: 'w' | 'b', i: number): { x: number; y: number; k: number }; floor: { x0: number; x1: number; y: number } };

/** Where everything lies in the free part of the picture round the board. */
export function arrange(area: { x0: number; y0: number; x1: number; y1: number }, b: Board): Room {
  const { cell } = b, size = cell * 8, left = b.x - area.x0, right = area.x1 - b.x - size, spots: Spot[] = [];
  const add = (what: What, n: number, x: number, y: number, k: number) => { spots.push({ what, n, x, y, k }); };
  if (Math.min(left, right) > cell * 1.25) {
    const k = Math.min(cell * 1.45, left * 0.5, right * 0.5), tall = area.y1 - area.y0, y = (u: number) => area.y0 + tall * u;
    const l = (u: number) => area.x0 + left * u - cell * 0.1, r = (u: number) => b.x + size + cell * 0.1 + right * u;
    add('candle', 0, l(0.24), y(0.03) + k, k); add('book', 0, l(0.5), y(0.4), k * 1.45); add('candle', 1, l(0.76), y(0.56), k * 0.9);
    add('owl', 0, r(0.62), y(0.03) + k * 1.25, k * 1.25);
    add('jar', 0, r(0.2), y(0.45), k * 0.92); add('jar', 1, r(0.48), y(0.475), k * 0.92); add('jar', 2, r(0.76), y(0.44), k * 0.92);
    add('candle', 2, r(0.72), y(0.62), k); add('wand', 0, r(0.3), y(0.6), k * 1.05); add('candle', 3, l(0.22), y(0.66), k);
    const seat = (color: 'w' | 'b', i: number) => {
      const white = color === 'w', from = white ? area.x0 + cell * 0.1 : b.x + size + cell * 0.22, room = (white ? left : right) - cell * 0.32, f = Math.min(cell * 0.92, room / 2);
      const n = Math.max(2, Math.floor(room / (f * 0.94))), row = Math.floor(i / n), at = i % n, r2 = rng(`${color}${i}`), step = room / n;
      return { x: from + ((white ? at : n - 1 - at) + 0.5) * step + (row % 2 ? step * 0.18 : -step * 0.08), y: area.y1 - cell * 0.12 - row * cell * 0.62 - r2() * cell * 0.1, k: f };
    };
    return { spots, seat, floor: { x0: area.x0, x1: b.x - cell * 0.3, y: area.y1 - cell * 0.2 } };
  }
  const above = b.y - area.y0, below = area.y1 - b.y - size, up = b.y - cell * 0.14, down = Math.min(area.y1 - 2, b.y + size + Math.min(below - 2, cell * 1.5));
  const ku = Math.min(cell * 1.28, above * 0.98), kd = Math.min(cell * 1.28, below * 0.98), x = (c: number) => b.x + (c / 8) * size;
  add('candle', 0, x(0.42), up, ku); add('owl', 0, x(1.45), up, ku * 1.06); add('jar', 0, x(5.55), up, ku * 0.86); add('jar', 1, x(6.42), up, ku * 0.86); add('candle', 1, x(7.45), up, ku);
  add('candle', 2, x(0.42), down, kd); add('book', 0, x(1.62), down, kd * 1.12); add('wand', 0, x(5.7), down - kd * 0.12, kd * 0.98); add('jar', 2, x(6.55), down, kd * 0.86); add('candle', 3, x(7.45), down, kd);
  const seat = (color: 'w' | 'b', i: number) => {
    const white = color === 'w', high = white ? kd : ku, k = Math.min(cell * 0.86, high * 0.8), n = 5, row = Math.floor(i / n) % 2, r2 = rng(`${color}${i}`);
    return { x: x(2.86 + ((i % n) + (row ? 0.45 : 0)) * 0.54), y: (white ? down : up) - row * high * 0.36 - r2() * high * 0.05, k };
  };
  return { spots, seat, floor: { x0: b.x, x1: b.x + size, y: down } };
}
export { CHALK };
