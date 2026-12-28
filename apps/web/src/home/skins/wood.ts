/** The good board, on green baize. */
import board from '../../worlds/classic/board-2.webp';
import { drawPiece } from '../../worlds/classic/set';
import { chance, each, letters, type G, type Skin } from './types';

const FRAME = 0.32;
let picture: HTMLImageElement | null = null;
export const woodReady = () => new Promise<void>((done) => {
  const i = new Image();
  i.onload = () => { picture = i; done(); };
  i.onerror = () => done();
  i.src = board;
});

/** Short fibres in every direction. */
function baize(g: G, w: number, h: number) {
  const tile = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), t = tile.getContext('2d')!, r = chance(5);
  for (let i = 0; i < 5200; i++) {
    const x = r() * 256, y = r() * 256, a = r() * 6.28, n = 1.5 + r() * 3;
    t.strokeStyle = r() < 0.5 ? 'rgba(255,255,230,.05)' : 'rgba(0,12,6,.09)';
    t.beginPath(); t.moveTo(x, y); t.lineTo(x + Math.cos(a) * n, y + Math.sin(a) * n); t.stroke();
  }
  g.fillStyle = g.createPattern(tile, 'repeat')!;
  g.fillRect(0, 0, w, h);
}

export const wood: Skin = {
  id: 'classic', mark: 'rgba(38,58,30,.62)', last: 'rgba(196,190,78,.42)',
  ground(g, { w, h, ...l }) {
    const { x, y, cell } = l, f = FRAME * cell, size = cell * 8 + f * 2;
    const light = g.createRadialGradient(x + cell * 3, y + cell * 2, cell, x + cell * 3, y + cell * 3, Math.hypot(w, h) * 0.72);
    light.addColorStop(0, '#35604a'); light.addColorStop(0.55, '#274a39'); light.addColorStop(1, '#1a3428');
    g.fillStyle = light; g.fillRect(0, 0, w, h);
    baize(g, w, h);
    const dpr = g.getTransform().a;
    g.save();
    g.fillStyle = '#2a160c';
    for (const [blur, d, a] of [[0.55, 0.2, 0.42], [0.1, 0.05, 0.5]] as const) {
      g.shadowColor = `rgba(4,16,10,${a})`; g.shadowBlur = blur * cell * dpr; g.shadowOffsetX = d * 0.5 * cell * dpr; g.shadowOffsetY = d * cell * dpr;
      g.fillRect(x - f, y - f, size, size);
    }
    g.restore();
    g.imageSmoothingQuality = 'high';
    if (picture) g.drawImage(picture, x - f, y - f, size, size);
    each((i, j, dark) => {
      g.fillStyle = picture ? (dark ? 'rgba(184,130,82,.66)' : 'rgba(240,219,178,.62)') : dark ? '#a87246' : '#e8cfa0';
      g.fillRect(x + i * cell, y + j * cell, cell, cell);
    });
    letters(g, { w, h, ...l }, "'Alegreya Variable', serif", 'rgba(226,196,148,.8)', 0.17, 0.17);
  },
  piece: (g, type, color) => { g.translate(0, 2); drawPiece(g, type, color); },
  trace() {},
  life() {},
  edge: () => [[0, 0], [1, 0]],
  rim() {},
};
