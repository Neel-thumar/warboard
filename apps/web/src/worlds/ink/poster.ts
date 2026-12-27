/** The finished game as a painting: the board is a plain that lies back, the way of the game runs over it, and the land is the picture. */
import type { InkWorld } from './world';
import type { Layout } from './scroll';

const W = 480;
const H = 600;
export async function composePoster(w: InkWorld): Promise<HTMLCanvasElement> {
  const home = w.lay;
  const s = 47;
  const plain: Layout = {
    w: W, h: H, s, x: (W - s * 8) / 2, y: 268, flipped: home.flipped, across: true, plain: 0.66,
    low: H, high: 0, sheet: [-40, -40, W + 40, H + 40], roll: [-60, W + 60, 5, 5],
  };
  const out = document.createElement('canvas');
  out.width = 1200;
  out.height = 1500;
  w.lay = plain;
  try {
    w.painter.resize(W, H, 2.5);
    w.pose();
    // Read in the same tick: the drawing buffer is not kept.
    out.getContext('2d')!.drawImage(w.canvas, 0, 0);
  } finally {
    w.lay = home;
    w.restore();
  }
  return out;
}
