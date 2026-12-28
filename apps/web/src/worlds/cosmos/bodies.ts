/** Everything that hangs in the sky: planets with weather, a galaxy, and the figures one can join. */
import { clouds, dice, type G } from './sky';

export type Kind = 'ringed' | 'rust' | 'blue';
/** Colours from the shadow side of the air to the light: muted, as through a good old telescope. */
const SOIL: Record<Kind, [number, number, number][]> = {
  ringed: [[122, 92, 62], [178, 142, 98], [214, 186, 142], [232, 214, 180]],
  rust: [[92, 46, 34], [146, 80, 54], [184, 116, 80], [222, 190, 160]],
  blue: [[34, 58, 82], [58, 92, 116], [134, 142, 122], [226, 230, 226]],
};
function soil(kind: Kind, lon: number, lat: number): number {
  const x = Math.cos(lon) * Math.cos(lat), z = Math.sin(lon) * Math.cos(lat), y = Math.sin(lat);
  if (kind === 'ringed') return 0.5 + 0.34 * Math.sin(y * 13 + clouds(x * 1.6 + 9, z * 1.6 + y * 5 + 9, 3) * 2.6) + (clouds(x * 3 + 20, y * 14 + z, 3) - 0.5) * 0.5;
  const n = clouds(x * 2.1 + y * 1.3 + 30, z * 2.1 + y * 1.9 + 30, 4);
  if (kind === 'rust') return Math.abs(y) > 0.9 - n * 0.12 ? 1 : (n - 0.22) * 1.5;
  const cloud = clouds(x * 3 + 60 + z, y * 6 + z * 3 + 60, 4);
  return cloud > 0.6 ? 1 : n > 0.52 ? 0.62 + (n - 0.52) * 0.7 : 0.1 + n * 0.45;
}
const globes = new Map<string, { c: HTMLCanvasElement; spin: number }>();
/** A true ball: every pixel looks up its longitude, so a spin shows weather coming round the edge. The light comes from `sun`. */
export function globe(g: G, id: string, kind: Kind, x: number, y: number, r: number, spin: number, ratio: number, sun = -2.3) {
  const px = Math.max(6, Math.ceil(r * 2 * ratio) + 2), key = `${id}${px}`;
  let o = globes.get(key);
  if (!o) { if (globes.size > 12) { for (const v of globes.values()) v.c.width = 0; globes.clear(); } globes.set(key, (o = { c: Object.assign(document.createElement('canvas'), { width: px, height: px }), spin: NaN })); }
  if (o.spin !== spin) {
    o.spin = spin;
    const q = o.c.getContext('2d')!, img = q.createImageData(px, px), d = img.data, R = px / 2 - 1, tint = SOIL[kind], lx = Math.cos(sun) * 0.82, ly = Math.sin(sun) * 0.82, lz = 0.57, tilt = 0.38;
    for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const u = (i + 0.5 - px / 2) / R, v = (j + 0.5 - px / 2) / R, rr = Math.sqrt(u * u + v * v), cover = Math.min(1, Math.max(0, (1 - rr) * R + 0.5));
      if (!cover) continue;
      const z = Math.sqrt(Math.max(0, 1 - rr * rr)), a = u * Math.cos(tilt) + v * Math.sin(tilt), b = -u * Math.sin(tilt) + v * Math.cos(tilt);
      const s = Math.min(0.999, Math.max(0, soil(kind, Math.atan2(a, z) + spin, Math.asin(Math.max(-1, Math.min(1, b)))))) * 3, k = Math.floor(s), f = s - k;
      const sunlight = Math.max(0, u * lx + v * ly + z * lz), bright = 0.07 + 1.02 * sunlight ** 0.8, p = (j * px + i) * 4, air = (1 - z) ** 3 * sunlight * 60;
      for (let c = 0; c < 3; c++) d[p + c] = (tint[k]![c]! + (tint[k + 1]![c]! - tint[k]![c]!) * f) * bright + air * (c === 2 ? 1.2 : 0.8) + (c === 2 ? 8 : c ? 5 : 3);
      d[p + 3] = cover * 255;
    }
    q.putImageData(img, 0, 0);
  }
  g.drawImage(o.c, x - px / 2 / ratio, y - px / 2 / ratio, px / ratio, px / ratio);
}
/** Half of the rings: the far half goes before the ball, the near one after it. */
export function rings(g: G, x: number, y: number, r: number, near: boolean, lean = -0.32) {
  g.save(); g.translate(x, y); g.rotate(lean); g.lineCap = 'butt';
  for (const [k, w, c] of [[1.42, 0.07, '#6f5a42'], [1.6, 0.18, '#c4a67c'], [1.78, 0.1, '#e2cda6'], [1.98, 0.14, '#a88a63'], [2.13, 0.03, '#8a7252']] as const) {
    g.strokeStyle = c; g.lineWidth = r * w * 0.62; g.globalAlpha = near ? 0.95 : 0.7;
    g.beginPath(); g.ellipse(0, 0, r * k, r * k * 0.27, 0, near ? 0 : Math.PI, near ? Math.PI : Math.PI * 2); g.stroke();
  }
  g.restore();
}
/** A far galaxy, seen from the side, out of single stars, with a lane of dust before its heart. */
export function galaxy(g: G, x: number, y: number, r: number, lean = -0.5, flat = 0.34) {
  const d = dice(41);
  g.save(); g.translate(x, y); g.rotate(lean); g.scale(1, flat);
  const heart = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.95);
  heart.addColorStop(0, 'rgba(246,222,182,.85)'); heart.addColorStop(0.12, 'rgba(222,190,150,.5)'); heart.addColorStop(0.45, 'rgba(120,108,110,.2)'); heart.addColorStop(1, 'rgba(60,72,100,0)');
  g.fillStyle = heart; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  const n = Math.min(2600, 500 + r * 26);
  for (let i = 0; i < n; i++) {
    const u = d() ** 0.7, arm = i % 2, a = arm * Math.PI + u * 5.6 + (d() + d() - 1) * (0.55 + (1 - u) * 1.3) + (i % 5 ? 0 : d() * 6), q = u * r, s = 0.35 + d() * 0.5;
    g.globalAlpha = (0.2 + d() * 0.6) * (1.1 - u * 0.7); g.fillStyle = u < 0.35 ? '#ffe6be' : d() < 0.18 ? '#e8a98a' : '#cfdcff';
    g.fillRect(Math.cos(a) * q - s, Math.sin(a) * q - s / flat, s * 2, (s * 2) / flat);
  }
  g.globalAlpha = 0.6; g.strokeStyle = '#1b1614'; g.lineWidth = r * 0.09;
  for (const arm of [0, 1]) { g.beginPath(); for (let i = 0; i <= 30; i++) { const u = 0.16 + (i / 30) * 0.62, a = arm * Math.PI + u * 5.6 - 0.62; g.lineTo(Math.cos(a) * u * r, Math.sin(a) * u * r); } g.stroke(); }
  g.restore();
}

/** Stars in the order in which they are joined, in a box of 100 by 100, and what they were all along. */
export type Figure = { id: string; name: string; stars: [number, number][]; lines: [number, number][]; drawing: string };
export const FIGURES: Figure[] = [
  {
    id: 'horse', name: 'the Horse', stars: [[78, 88], [72, 52], [52, 20], [26, 34], [14, 60], [40, 58]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 1]],
    drawing: 'M78 92C82 74 80 60 72 50C68 34 62 24 54 18L47 6L42 18C34 22 28 28 25 36C22 44 14 52 11 58C10 66 17 69 24 66C30 64 34 60 40 59C44 60 40 70 32 78M60 26C70 38 76 52 74 66M36 34L39 36',
  },
  {
    id: 'crown', name: 'the Lost Crown', stars: [[10, 30], [30, 66], [50, 22], [70, 66], [90, 30]], lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
    drawing: 'M10 34L22 78H78L90 34M24 70Q50 62 76 70M10 24A5 5 0 1 0 10.1 24M50 13A6 6 0 1 0 50.1 13M90 24A5 5 0 1 0 90.1 24M28 88Q50 80 72 88',
  },
];
