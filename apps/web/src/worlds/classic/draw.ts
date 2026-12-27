/** Everything that is painted: the table, the board lying on it, and the pieces, in canvas 2D from baked pictures. */
import type { Color, PieceSymbol, Square } from '@chess/core';
import board1 from './board-1.webp';
import board2 from './board-2.webp';
import pieces1 from './pieces-1.webp';
import pieces2 from './pieces-2.webp';
import tableUrl from './table.webp';

/** The frame around the 8 squares, and the height of a piece's picture, in squares; the same numbers as in tools/classic. */
export const FRAME = 0.32;
const TALL = 1.06, FOOT = 0.07;
/** The table at the lower edge of the picture. */
export const EDGE = '#1c100a';

export type Pictures = { board: CanvasImageSource; pieces: CanvasImageSource; cell: number; row: number; table: CanvasImageSource; shades: CanvasImageSource; glow: CanvasImageSource };
const load = (url: string) => new Promise<HTMLImageElement>((ok, bad) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => bad(new Error(`${url} did not load`));
  i.src = url;
});
const cache = new Map<boolean, Promise<Pictures>>();
export function pictures(large: boolean): Promise<Pictures> {
  let p = cache.get(large);
  if (!p) {
    p = Promise.all([load(large ? board2 : board1), load(large ? pieces2 : pieces1), load(tableUrl)]).then(([board, pieces, table]) => {
      const cell = pieces.naturalWidth / 6;
      return { board, pieces, cell, row: pieces.naturalHeight / 2, table, shades: shades(pieces, cell, '#0c0502'), glow: shades(pieces, cell, '#ffdca8') };
    });
    p.catch(() => cache.delete(large));
    cache.set(large, p);
  }
  return p;
}

const KINDS = 'kqbrpn';
/** How much larger than baked each piece is drawn, across and up: bases fill over 60% of a square, and the king just fits into it. */
const GROW: Record<PieceSymbol, readonly [number, number]> = { k: [1.12, 1.0], q: [1.13, 1.08], b: [1.13, 1.12], r: [1.12, 1.12], p: [1.17, 1.17], n: [1.13, 1.13] };
const col = (t: PieceSymbol) => KINDS.indexOf(t);
/** Each piece as a small dark blur: enlarged again it is a soft shadow, and no device has to blur anything. */
const TINY = 26;
function shades(pieces: HTMLImageElement, cell: number, tint: string) {
  const c = document.createElement('canvas'), pad = 4;
  c.width = (TINY + pad * 2) * 6;
  c.height = Math.round(TINY * TALL) + pad * 2;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  for (let i = 0; i < 6; i++) g.drawImage(pieces, i * cell, 0, cell, cell * TALL, i * (TINY + pad * 2) + pad, pad, TINY, TINY * TALL);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = tint;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export type Place = { x: number; y: number; cell: number; flipped: boolean };
/** Centre of a square on the picture. */
export function centre({ x, y, cell, flipped }: Place, file: number, rank: number) {
  return { x: x + (flipped ? 7.5 - file : file + 0.5) * cell, y: y + (flipped ? rank + 0.5 : 7.5 - rank) * cell };
}
export const fileRank = (s: Square) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const;

export function paintGround(g: CanvasRenderingContext2D, W: number, H: number, at: Place, pic: Pictures | null) {
  const { x, y, cell } = at, f = FRAME * cell, size = cell * 8 + f * 2;
  g.fillStyle = '#4b2a17';
  g.fillRect(0, 0, W, H);
  if (pic) {
    const tile = Math.max(460, Math.min(760, cell * 7.5)), y0 = ((y + cell * 3.1) % tile) - tile;
    for (let ty = y0; ty < H; ty += tile) for (let tx = -tile * 0.35; tx < W; tx += tile) g.drawImage(pic.table, tx, ty, tile + 0.5, tile + 0.5);
  }
  // The lamp stands to the upper left; its light has gone by the lower edge.
  const cx = x + cell * 2.4, cy = y + cell * 1.6, r = Math.max(cell * 9.5, Math.hypot(W, H) * 0.55);
  let l = g.createRadialGradient(cx, cy, cell * 1.5, cx, cy, r);
  l.addColorStop(0, 'rgba(28,13,6,.12)');
  l.addColorStop(0.45, 'rgba(24,12,7,.42)');
  l.addColorStop(1, 'rgba(18,9,6,.84)');
  g.fillStyle = l;
  g.fillRect(0, 0, W, H);
  l = g.createLinearGradient(0, H * 0.66, 0, H);
  l.addColorStop(0, `${EDGE}00`);
  l.addColorStop(1, `${EDGE}e6`);
  g.fillStyle = l;
  g.fillRect(0, H * 0.66, W, H * 0.34 + 1);
  // The board is two fingers thick: a wide soft shadow and a narrow dark one.
  g.save();
  g.fillStyle = '#1a0d07';
  const dpr = g.getTransform().a;
  for (const [blur, dx, dy, a] of [[0.62, 0.2, 0.3, 0.75], [0.12, 0.05, 0.08, 0.8]] as const) {
    g.shadowColor = `rgba(6,2,1,${a})`;
    g.shadowBlur = blur * cell * dpr;
    g.shadowOffsetX = dx * cell * dpr;
    g.shadowOffsetY = dy * cell * dpr;
    g.fillRect(x - f, y - f, size, size);
  }
  g.restore();
  if (pic) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(pic.board, x - f, y - f, size, size);
  } else for (let i = 0; i < 64; i++) {
    g.fillStyle = (i + (i >> 3)) % 2 ? '#8a5730' : '#dfc391';
    g.fillRect(x + (i % 8) * cell, y + (i >> 3) * cell, cell, cell);
  }
  // Letters cut into the frame and filled with something pale.
  const px = Math.max(8, cell * 0.175);
  g.font = `600 ${px}px 'Alegreya Variable', Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  for (let i = 0; i < 8; i++) for (const side of [0, 1]) {
    const file = centre(at, i, 0).x, rank = centre(at, 0, i).y, mid = f * 0.6, out = side ? 8 * cell + mid : -mid;
    for (const [d, c] of [[-0.7, 'rgba(0,0,0,.75)'], [0, 'rgba(222,190,140,.72)']] as const) {
      g.fillStyle = c;
      g.fillText('abcdefgh'[i]!, file + d, y + out + px * 0.27 + d);
      g.fillText(String(i + 1), x + out + d, rank + px * 0.32 + d);
    }
  }
  // Light lying on the varnish.
  l = g.createLinearGradient(x, y, x + 8 * cell, y + 8 * cell);
  l.addColorStop(0, 'rgba(255,226,176,.17)');
  l.addColorStop(0.42, 'rgba(255,226,176,0)');
  l.addColorStop(0.6, 'rgba(20,8,2,0)');
  l.addColorStop(1, 'rgba(20,8,2,.3)');
  g.fillStyle = l;
  g.fillRect(x - f, y - f, size, size);
}

export type Actor = {
  id: string; type: PieceSymbol; color: Color; square: Square;
  /** Where it stands, in files and ranks; `lift` in squares above the board; `lean` in radians about its foot. */
  file: number; rank: number; lift: number; alpha: number; lean: number;
};

export function paintPiece(g: CanvasRenderingContext2D, at: Place, a: Actor, pic: Pictures | null) {
  if (a.alpha <= 0) return;
  const { cell } = at, c = centre(at, a.file, a.rank), foot = c.y + 0.42 * cell, [sx, sy] = GROW[a.type], base = g.globalAlpha;
  if (!pic) {
    g.globalAlpha = base * a.alpha;
    g.fillStyle = a.color === 'w' ? '#ead2a0' : '#3b1d13';
    g.beginPath();
    g.arc(c.x, c.y, cell * (a.type === 'p' ? 0.2 : 0.3), 0, 7);
    g.fill();
    g.globalAlpha = base;
    return;
  }
  const i = col(a.type), k = a.lift, sw = TINY + 8, sh = Math.round(TINY * TALL) + 8, one = cell / TINY;
  const down = Math.abs(Math.sin(a.lean));
  g.save();
  // The shadow it throws over the board, away from the lamp, and the dark place under its foot.
  g.globalAlpha = base * a.alpha * (0.5 / (1 + k * 1.6));
  g.translate(c.x + k * cell * 0.34, foot + k * cell * 0.24 - cell * 0.02);
  g.save();
  if (down < 0.02) g.transform(1, 0, -0.56, 0.3, 0, 0);
  else { g.translate(cell * 0.04 * down, cell * 0.05 * down); g.rotate(a.lean); }
  g.scale(sx, sy);
  g.drawImage(pic.shades, i * sw, 0, sw, sh, -cell * 0.5 - 4 * one, -cell * (TALL - FOOT) - 4 * one, sw * one, sh * one);
  g.restore();
  g.restore();
  const w = cell * (1 + k * 0.1), h = w * TALL;
  g.save();
  g.translate(c.x, foot - k * cell * 0.5);
  g.rotate(a.lean);
  g.scale(sx, sy);
  if (!down) {
    const e = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.34);
    e.addColorStop(0, 'rgba(10,4,1,.62)');
    e.addColorStop(0.62, 'rgba(10,4,1,.42)');
    e.addColorStop(1, 'rgba(10,4,1,0)');
    g.globalAlpha = base * a.alpha / (1 + k * 7);
    g.save();
    g.translate(w * 0.02, w * 0.015);
    g.scale(1, 0.3);
    g.fillStyle = e;
    g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  }
  // A breath of darkness round the edge lifts light wood off maple, a breath of light lifts dark wood off walnut.
  g.globalAlpha = base * a.alpha * (a.color === 'w' ? 0.42 : 0.6);
  g.drawImage(a.color === 'w' ? pic.shades : pic.glow, i * sw, 0, sw, sh, -w * 0.5 - 4 * one + w * 0.012, -w * (TALL - FOOT) - 4 * one + w * 0.012, sw * one * (w / cell), sh * one * (w / cell));
  g.globalAlpha = base * a.alpha;
  g.imageSmoothingQuality = 'high';
  g.drawImage(pic.pieces, i * pic.cell, a.color === 'w' ? 0 : pic.row, pic.cell, pic.row, -w / 2, -h + w * FOOT, w, h);
  g.restore();
}
