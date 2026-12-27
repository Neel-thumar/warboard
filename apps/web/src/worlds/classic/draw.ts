/** Everything that is painted: the table, the board lying on it, and the pieces, in canvas 2D. */
import type { Color, PieceSymbol, Square } from '@chess/core';
import board1 from './board-1.webp';
import board2 from './board-2.webp';
import { drawPiece } from './set';
import tableUrl from './table.webp';

/** The frame around the 8 squares, in squares; the same number as in tools/classic. */
export const FRAME = 0.32;
/** Maple and light walnut, calm enough for both armies to stand out; the baked grain shows through. */
const SQUARES = ['rgba(240,219,178,.62)', 'rgba(184,130,82,.66)'] as const;
/** The table at the lower edge of the picture. */
export const EDGE = '#1c100a';

export type Pictures = { board: CanvasImageSource; table: CanvasImageSource };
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
    p = Promise.all([load(large ? board2 : board1), load(tableUrl)]).then(([board, table]) => ({ board, table }));
    p.catch(() => cache.delete(large));
    cache.set(large, p);
  }
  return p;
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
  }
  for (let i = 0; i < 64; i++) {
    const dark = (i + (i >> 3)) % 2;
    g.fillStyle = pic ? SQUARES[dark]! : dark ? '#a87246' : '#e8cfa0';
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
}

export type Actor = {
  id: string; type: PieceSymbol; color: Color; square: Square;
  /** Where it stands, in files and ranks; `lift` in squares above the board; `lean` in radians about its foot. */
  file: number; rank: number; lift: number; alpha: number; lean: number;
};

/** No shadows: a piece is a clear sign in the middle of its square. In the hand it only grows a little. */
export function paintPiece(g: CanvasRenderingContext2D, at: Place, a: Actor) {
  if (a.alpha <= 0) return;
  const { cell } = at, c = centre(at, a.file, a.rank), k = (cell / 100) * 0.93 * (1 + a.lift * 0.22);
  g.save();
  g.globalAlpha *= a.alpha;
  // It leans about its foot.
  g.translate(c.x, c.y + (0.335 - a.lift * 0.3) * cell);
  g.rotate(a.lean);
  g.scale(k, k);
  g.translate(-50, -84);
  drawPiece(g, a.type, a.color);
  g.restore();
}
