/** The board is a sheet of a star atlas: two calm night blues, a hairline grid of the sky, a scale of degrees round it. */
import type { G } from './sky';

export type At = { x: number; y: number; cell: number; flipped: boolean };
export const LIGHT = '#778ab1', DARK = '#495c84', LINE = '#c9d6ee';
export const FONT = "'Josefin Sans Variable', 'Alegreya Variable', sans-serif";

/** Declination circles and hour lines over a part of the board: hairlines, never brighter than a whisper. */
function grid(g: G, x: number, y: number, size: number) {
  const px = x + size * 0.5, py = y - size * 0.62;
  g.strokeStyle = 'rgba(214,226,248,.13)'; g.lineWidth = 1;
  g.beginPath();
  for (let i = 1; i < 9; i++) { const r = size * (0.52 + i * 0.155); g.moveTo(px + r, py); g.arc(px, py, r, 0, Math.PI); }
  for (let i = -4; i <= 4; i++) { const a = Math.PI / 2 + i * 0.178; g.moveTo(px + Math.cos(a) * size * 0.5, py + Math.sin(a) * size * 0.5); g.lineTo(px + Math.cos(a) * size * 2.2, py + Math.sin(a) * size * 2.2); }
  g.stroke();
}
export const isDark = (col: number, row: number) => (col + row) % 2 === 1;

/** `gone`: squares (col + row * 8 on screen) that have fallen in: the sky is seen through them. `room`: squares of margin at the sides. */
export function paintBoard(g: G, at: At, room: number, side: number, gone: ReadonlySet<number> = new Set()) {
  const { x, y, cell, flipped } = at, size = cell * 8, m = Math.min(room, 0.44) * cell, sx = Math.min(side, 0.44) * cell;
  const inside = new Path2D();
  for (let i = 0; i < 64; i++) if (!gone.has(i)) inside.rect(x + (i % 8) * cell, y + (i >> 3) * cell, cell, cell);
  // The margin of the sheet.
  const sheet = new Path2D(); sheet.rect(x - sx, y - m, size + sx * 2, size + m * 2); sheet.rect(x, y, size, size);
  g.fillStyle = '#131d35'; g.fill(sheet, 'evenodd');
  for (let i = 0; i < 64; i++) {
    if (gone.has(i)) continue;
    g.fillStyle = isDark(i % 8, i >> 3) ? DARK : LIGHT;
    g.fillRect(x + (i % 8) * cell, y + (i >> 3) * cell, cell, cell);
  }
  g.save(); g.clip(inside); grid(g, x, y, size);
  // Where four squares meet: the small cross of an atlas.
  g.strokeStyle = 'rgba(222,232,250,.42)'; g.lineWidth = 1; g.beginPath();
  const t = cell * 0.055;
  for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const a = x + i * cell, b = y + j * cell; g.moveTo(a - t, b); g.lineTo(a + t, b); g.moveTo(a, b - t); g.lineTo(a, b + t); }
  g.stroke(); g.restore();
  // The scale: light and dark by turns, as round every good map.
  const w = Math.max(2.5, cell * 0.06), step = size / 32;
  const strip = (k: number, along: number, across: number, down: boolean) => { g.fillStyle = k % 2 ? '#26365a' : '#b9c4d8'; if (down) g.fillRect(across, along, w, step); else g.fillRect(along, across, step, w); };
  for (let k = 0; k < 32; k++) {
    strip(k, x + k * step, y - w, false); strip(k + 1, x + k * step, y + size, false);
    if (side > 0.08) { strip(k, y + k * step, x - w, true); strip(k + 1, y + k * step, x + size, true); }
  }
  g.strokeStyle = 'rgba(185,196,216,.5)'; g.lineWidth = 1; g.strokeRect(x - sx + 0.5, y - m + 0.5, size + sx * 2 - 1, size + m * 2 - 1);
  const px = Math.max(9.5, cell * 0.19);
  g.font = `600 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let i = 0; i < 8; i++) {
    const col = flipped ? 7 - i : i, file = 'abcdefgh'[i]!, rank = String(i + 1), fx = x + (col + 0.5) * cell, ry = y + (flipped ? i + 0.5 : 7.5 - i) * cell, mid = (m + w) / 2;
    g.fillStyle = '#b9c4d8';
    for (const yy of m > 14 ? [y + size + mid, y - mid] : [y + size + mid]) g.fillText(file, fx, yy + px * 0.3);
    if (sx > px * 1.1) for (const xx of [x - (sx + w) / 2, x + size + (sx + w) / 2]) g.fillText(rank, xx, ry + px * 0.32);
    // No room beside the board: the number stands in the corner of its square.
    else { g.fillStyle = 'rgba(232,239,252,.8)'; g.font = `600 ${Math.max(8.5, cell * 0.17)}px ${FONT}`; g.textAlign = 'left'; g.fillText(rank, x + cell * 0.05, ry - cell * 0.31); g.textAlign = 'center'; g.font = `600 ${px}px ${FONT}`; }
  }
}
