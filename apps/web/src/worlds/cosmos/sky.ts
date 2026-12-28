/**
 * The sky behind the board: a band of milk with dust in it, thousands of stars in their true colours, bent round the hole by
 * its real lens equation. Nothing here is a picture, so it is sharp at every size and under every camera.
 */
import { SHADOW } from './hole';

export type G = CanvasRenderingContext2D;
export type Hole = { x: number; y: number; R: number };
/** The band runs through x, y; `wide` is its half width; `dim` darkens where words will stand. */
export type Band = { x: number; y: number; angle: number; wide: number; light: number; dim?: { x0: number; x1: number; k: number } };

const GRID = new Float32Array(256 * 256);
{ let s = 9301; for (let i = 0; i < GRID.length; i++) { s = (s * 16807) % 2147483647; GRID[i] = (s & 0xffff) / 0xffff; } }
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = GRID[y0 + x0]!, b = GRID[y0 + x1]!, c = GRID[y1 + x0]!, d = GRID[y1 + x1]!;
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function clouds(x: number, y: number, n = 4) { let s = 0, k = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * k; t += k; k *= 0.52; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / t; }
/** The same number for the same seed, always. */
export const dice = (seed: number) => { let s = (seed * 7919 + 13) % 2147483647; return () => { s = (s * 16807 + 11) % 2147483647; return (s & 0xffff) / 0x10000; }; };
const soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much milk and how much dust there is at a point. `size` is the length that all clouds are measured in. */
function milk(b: Band, size: number, x: number, y: number, out: [number, number, number]) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = x - b.x, dy = y - b.y, u = (dx * c + dy * s) / size, v = (-dx * s + dy * c) / size, w = b.wide / size;
  const bow = (clouds(u * 1.6 + 5, 3.3, 2) - 0.5) * w * 0.9, d = (v - bow) / w;
  const body = Math.exp(-d * d * 1.7), wisps = clouds(u * 3 + 11, v * 4.5 + 7, 5);
  const light = body * (0.42 + 0.9 * wisps) * (0.72 + 0.7 * Math.exp(-u * u * 1.8));
  // Dust lies in lanes along the middle, torn sideways, with soft edges and fine threads.
  const warp = clouds(u * 2.4 + 40, v * 3 + 2, 3) - 0.5, q = (v - bow) * 5.6 + warp * 3.2 + 30, lane = 1 - Math.abs(clouds(u * 3.1 + warp * 2.2 + 80, q, 5) * 2 - 1);
  const rift = Math.exp(-(((v - bow) / w + 0.1 + warp * 0.7) ** 2) * 9);
  const dust = soft(0.52, 1.02, lane * 0.78 + 0.36 * rift + (clouds(u * 13, v * 15, 3) - 0.5) * 0.34) * Math.exp(-d * d * 1.5);
  let k = b.light;
  if (b.dim) k *= 1 - b.dim.k * (1 - soft(b.dim.x0, b.dim.x1, x));
  out[0] = light * k; out[1] = dust; out[2] = wisps;
}
/** Where light seen at p really comes from. */
function behind(h: Hole | null, x: number, y: number): [number, number] {
  if (!h) return [x, y];
  const E2 = (h.R * LENS) ** 2, dx = x - h.x, dy = y - h.y, r2 = Math.max(E2 * 0.05, dx * dx + dy * dy), r = Math.sqrt(r2), k = (E2 / r2) * (1 - soft(4, 7.5, r / (h.R * LENS)));
  return [x - dx * k, y - dy * k];
}
/** The ring in which a star straight behind the hole would appear, in shadows. */
const LENS = 1.95;

/** In steps, so that a page that is being scrolled can spread the work over many frames. */
function* cloudPicture(b: Band, size: number, h: Hole | null, x0: number, y0: number, w: number, hh: number, step: number) {
  const cw = Math.ceil(w / step), ch = Math.ceil(hh / step), c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }), g = c.getContext('2d')!, img = g.createImageData(cw, ch), d = img.data, m: [number, number, number] = [0, 0, 0];
  const r = dice(3);
  for (let j = 0; j < ch; j++) { if (j % 4 === 3) yield; for (let i = 0; i < cw; i++) {
    const [x, y] = behind(h, x0 + (i + 0.5) * step, y0 + (j + 0.5) * step);
    milk(b, size, x, y, m);
    const l = m[0], dust = m[1], far = clouds(x / size * 1.3 + 3, y / size * 1.3 + 60, 3), clear = 1 - dust * 0.9, p = (j * cw + i) * 4, grain = (r() - 0.5) * 1.8;
    // Night blue below, warm milk above it, and brown where dust stands in front of the light.
    const warm = l * clear * clear;
    d[p] = 9 + far * 7 + l * clear * 56 + warm * 52 + dust * l * 27 + grain;
    d[p + 1] = 14 + far * 13 + l * clear * 54 + warm * 34 + dust * l * 14 + grain;
    d[p + 2] = 28 + far * 24 + l * clear * 56 + warm * 10 + dust * l * 2 + grain;
    d[p + 3] = 255;
  } }
  g.putImageData(img, 0, 0);
  return c;
}

/** Cool ones are many and faint, hot ones few and bright. */
const TINTS = ['#a9c1ff', '#c9d8ff', '#eef2ff', '#fff8ec', '#ffeccb', '#ffd7a6', '#ffbd8c'];
type Star = { x: number; y: number; r: number; a: number; tint: string };
function* starsOf(b: Band, size: number, w: number, h: number, hole: Hole | null, dense: number): Generator<void, Star[]> {
  const r = dice(29), out: Star[] = [], m: [number, number, number] = [0, 0, 0], n = Math.min(26000, (w * h) / 34) * dense;
  for (let i = 0; i < n; i++) {
    if (i % 600 === 599) yield;
    const x = r() * w, y = r() * h, pick = r(), mag = r(), t = r();
    milk(b, size, x, y, m);
    if (pick > 0.085 + m[0] ** 1.3 * 1.1 * (1 - m[1] * 0.95)) continue;
    const big = mag ** 26;
    out.push({ x, y, r: 0.36 + mag * 0.3 + big * 1.1, a: 0.14 + mag ** 3 * 0.66 + big * 0.3, tint: TINTS[big > 0.35 ? Math.floor(t * 7) : 1 + Math.floor(t * 6)]! });
  }
  // A cluster happens to stand behind the hole: its light has nowhere to go but round.
  if (hole) for (let i = 0; i < 70; i++) { const a = r() * 7, d = hole.R * LENS * (0.12 + r() * 2.4); out.push({ x: hole.x + Math.cos(a) * d, y: hole.y + Math.sin(a) * d, r: 0.5 + r() * 0.55, a: 0.35 + r() * 0.5, tint: TINTS[2 + Math.floor(r() * 5)]! }); }
  return out;
}

export class Sky {
  private base: HTMLCanvasElement | null = null;
  private patch: { c: HTMLCanvasElement; x: number; y: number; s: number } | null = null;
  private stars: Star[] = [];
  private key = '';
  private near = '';
  private step = 2;
  /** Works out what `paint` needs, a little at a time. Nothing is taken over before it is complete. */
  *steps(w: number, h: number, band: Band, hole: Hole | null, first = hole, dense = 1): Generator<void, void> {
    const size = Math.max(w, h) * 0.5, step = w * h > 700_000 ? 3 : 2, key = `${w}|${h}|${band.x}|${band.y}|${first?.x}|${first?.y}`;
    if (key !== this.key) {
      const base = yield* cloudPicture(band, size, null, 0, 0, w, h, step), stars = yield* starsOf(band, size, w, h, first, dense);
      this.free(); this.key = key; this.base = base; this.stars = stars; this.step = step;
    }
    if (hole && `${hole.R.toFixed(1)}` !== this.near) {
      const s = hole.R * LENS * 8;
      const x = Math.max(0, Math.floor((hole.x - s) / step) * step), y = Math.max(0, Math.floor((hole.y - s) / step) * step), pw = Math.min(w, hole.x + s) - x, ph = Math.min(h, hole.y + s) - y;
      const c = yield* cloudPicture(band, size, hole, x, y, pw, ph, step);
      if (this.patch) this.patch.c.width = 0;
      this.near = `${hole.R.toFixed(1)}`; this.patch = { c, x, y, s: step };
    }
  }
  /** `hole` is where it is now; `first` how it was at the beginning, so that the cluster behind it stays the same. */
  paint(g: G, w: number, h: number, band: Band, hole: Hole | null, first = hole, dense = 1) {
    for (const _ of this.steps(w, h, band, hole, first, dense));
    const { step } = this;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(this.base!, 0, 0, this.base!.width * step, this.base!.height * step);
    if (hole) {
      const s = hole.R * LENS * 8, p = this.patch!;
      g.save(); g.beginPath(); g.arc(hole.x, hole.y, s * 0.96, 0, 7); g.clip(); g.drawImage(p.c, p.x, p.y, p.c.width * p.s, p.c.height * p.s); g.restore();
    }
    this.dots(g, hole);
    g.globalAlpha = 1;
  }
  private dots(g: G, hole: Hole | null) {
    const E = hole ? hole.R * LENS : 0;
    g.lineCap = 'round';
    for (const s of this.stars) {
      if (hole) {
        const dx = s.x - hole.x, dy = s.y - hole.y, beta = Math.max(0.5, Math.hypot(dx, dy));
        if (beta < E * 6) {
          const root = Math.sqrt(beta * beta + 4 * E * E), out = (beta + root) / 2, a = Math.atan2(dy, dx), pull = E / beta;
          // Near the ring a point of light becomes a thin arc; further out it is only moved.
          const long = Math.min(0.8, (s.r * (1 + 2.6 * pull * pull)) / out);
          if (long * out > s.r * 2.4) {
            g.strokeStyle = s.tint; g.globalAlpha = Math.min(0.95, s.a * (0.75 + pull * 0.3)); g.lineWidth = Math.max(0.65, Math.min(1.3, s.r * 1.25));
            g.beginPath(); g.arc(hole.x, hole.y, out, a - long, a + long); g.stroke();
            const inner = (root - beta) / 2;
            if (inner > hole.R * 1.1) { g.globalAlpha *= 0.5; g.lineWidth *= 0.8; g.beginPath(); g.arc(hole.x, hole.y, inner, a + Math.PI - long, a + Math.PI + long); g.stroke(); }
          } else { g.globalAlpha = s.a; g.fillStyle = s.tint; g.beginPath(); g.arc(hole.x + Math.cos(a) * out, hole.y + Math.sin(a) * out, s.r, 0, 7); g.fill(); }
          continue;
        }
      }
      g.globalAlpha = s.a; g.fillStyle = s.tint;
      if (s.r < 0.85) g.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      else { g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill(); }
    }
  }
  free() { for (const c of [this.base, this.patch?.c]) if (c) c.width = 0; this.base = this.patch = null; this.near = this.key = ''; }
}
export { SHADOW };
