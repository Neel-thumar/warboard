/** Everything that is drawn or printed on the objects: china pattern, book cover, landscape, moth, lettering. */
import type { WorldId } from '@chess/core';
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';
import { rng } from './shape';

type G = CanvasRenderingContext2D;
export type Last = { world: WorldId; result: 'w' | 'b' | 'draw' };
export function canvas(w: number, h: number, draw: (g: G, w: number, h: number) => void, colour = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: false })!, w, h);
  const t = new CanvasTexture(c);
  if (colour) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Four independent noises that tile, in one texture. */
export function noise(size = 256) {
  const data = new Uint8Array(size * size * 4), r = rng('table');
  const s = (u: number) => u * u * (3 - 2 * u);
  for (let ch = 0; ch < 4; ch++) {
    const cells = ch === 3 ? 128 : 32, k = cells / size;
    const grid = Float32Array.from({ length: cells * cells }, r);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = x * k, gy = y * k, x0 = gx | 0, y0 = gy | 0, x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells, fx = s(gx - x0), fy = s(gy - y0);
      const a = grid[y0 * cells + x0]!, b = grid[y0 * cells + x1]!, c = grid[y1 * cells + x0]!, d = grid[y1 * cells + x1]!;
      data[(y * size + x) * 4 + ch] = 255 * (a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy);
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A brush mark along points: width and strength per point, slightly dry at the end. */
function brush(g: G, pts: [number, number, number][], colour: string) {
  g.fillStyle = colour;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0, w0] = pts[i - 1]!, [x1, y1, w1] = pts[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      g.beginPath();
      g.arc(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, Math.max(0.3, w0 + (w1 - w0) * u), 0, 7);
      g.fill();
    }
  }
}

/** The blue pattern of the cup: open flowers on a running branch, between two lines. */
export const china = () => canvas(1024, 256, (g, W, H) => {
  g.fillStyle = '#f2eee2';
  g.fillRect(0, 0, W, H);
  const r = rng('china'), blue = (a: number) => `rgba(24,52,122,${a})`;
  for (const [y, w] of [[14, 9], [30, 3], [H - 12, 5], [H - 24, 2.5]] as const) { g.fillStyle = blue(0.88); g.fillRect(0, y - w / 2, W, w); }
  const n = 4, vy = (x: number) => H * 0.53 + Math.sin((x / W) * n * Math.PI * 2) * 34;
  const stem: [number, number, number][] = [];
  for (let x = -10; x <= W + 10; x += 10) stem.push([x, vy(x), 2.6 + Math.sin(x * 0.05) * 1.1]);
  brush(g, stem, blue(0.9));
  const leaf = (x: number, y: number, a: number, l: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    brush(g, [[x, y, 1.5], [x + c * l * 0.45, y + s * l * 0.45, l * 0.19], [x + c * l, y + s * l, 0.6]], blue(0.5 + r() * 0.35));
    brush(g, [[x, y, 1], [x + c * l * 0.8, y + s * l * 0.8, 0.8]], '#0f2a66');
  };
  for (let k = 0; k < n * 2; k++) {
    const x = ((k + 0.5) / (n * 2)) * W, up = k % 2 ? 1 : -1, y = vy(x) + up * 44;
    brush(g, [[x - 14, vy(x - 14), 2], [x - 4, y + up * -20, 2]], blue(0.85));
    for (const d of [-1, 1]) for (const e of [34, 52]) leaf(x + d * e, vy(x + d * e), (up * Math.PI) / 2 + d * -0.7 + r() * 0.3, 26 + r() * 9);
    for (let p = 0; p < 7; p++) {
      const a = (p / 7) * Math.PI * 2 + k;
      g.save(); g.translate(x + Math.cos(a) * 15, y + Math.sin(a) * 15); g.rotate(a);
      g.fillStyle = blue(0.42); g.strokeStyle = blue(0.95); g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 0, 11, 7.5, 0, 0, 7); g.fill(); g.stroke(); g.restore();
    }
    g.fillStyle = '#f2eee2'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill();
    g.fillStyle = '#0f2a66'; g.beginPath(); g.arc(x, y, 3.8, 0, 7); g.fill();
  }
});

/** A brown hen's egg: fine freckles, a few large ones near the blunt end. */
export const shell = () => canvas(1024, 512, (g, W, H) => {
  g.fillStyle = '#d3a07a';
  g.fillRect(0, 0, W, H);
  const r = rng('shell');
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = r() * H, s = 40 + r() * 90, a = g.createRadialGradient(x, y, 0, x, y, s);
    const c = r() < 0.5 ? '226,182,146' : '186,124,88';
    a.addColorStop(0, `rgba(${c},.28)`); a.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = a; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  for (let i = 0; i < 1500; i++) {
    const big = r() < 0.05;
    g.fillStyle = `rgba(104,54,30,${0.2 + r() * 0.45})`;
    g.beginPath(); g.ellipse(r() * W, r() * H, big ? 2 + r() * 4 : 0.7 + r() * 1.3, big ? 2 + r() * 3 : 0.7 + r(), r() * 3, 0, 7); g.fill();
  }
});

/** Book cloth: height in the picture is used for colour and bump alike. */
function cloth(g: G, W: number, H: number, base: string, seed: string) {
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let y = 0; y < H; y += 3) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,230' : '0,0,0'},${0.03 + r() * 0.07})`; g.fillRect(0, y, W, 1.6); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = `rgba(${r() < 0.5 ? '255,250,230' : '0,0,0'},${0.03 + r() * 0.07})`; g.fillRect(x, 0, 1.6, H); }
}
const torn = (g: G, pts: [number, number][], r: () => number, rough: number) => {
  g.beginPath();
  pts.forEach(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length]!, n = Math.max(1, Math.round(Math.hypot(nx - x, ny - y) / 9));
    for (let k = 0; k < n; k++) g.lineTo(x + ((nx - x) * k) / n + (r() - 0.5) * rough, y + ((ny - y) * k) / n + (r() - 0.5) * rough);
  });
  g.closePath();
};
/** Paper laid on paper: a soft shadow below, a pale cut edge, the colour. */
function card(g: G, colour: string, lift: number, path: () => void) {
  g.save();
  g.shadowColor = 'rgba(20,8,2,.6)'; g.shadowBlur = lift * 1.6; g.shadowOffsetX = lift * 0.7; g.shadowOffsetY = lift;
  path(); g.fillStyle = colour; g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,246,224,.55)'; g.lineWidth = 2; g.stroke();
}
export const crownPath = (g: G, x: number, y: number, w: number, h: number) => {
  g.beginPath();
  g.moveTo(x - w / 2, y);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (w * i) / n, b = a + w / n;
    if (!i) g.lineTo(a - w * 0.04, y - h * 0.8);
    g.lineTo((a + b) / 2, y - h * (i === 2 ? 0.42 : 0.4));
    g.lineTo(b + (i === n - 1 ? w * 0.04 : 0), y - h * (i === 1 || i === 2 ? 1 : 0.84));
  }
  g.lineTo(x + w / 2, y);
  g.closePath();
};

/** The cover of the book in the world `paper`: red cloth, two straw frames, the crown in its window. */
export const cover = () => canvas(640, 1280, (g, W, H) => {
  cloth(g, W, H, '#7d2f26', 'cloth');
  const r = rng('cover'), straw = '#e6c078', cream = '#f3e8d0';
  for (let i = 0; i < 380; i++) {
    const side = r() * 4 | 0, u = r(), d = (r() ** 3) * 26, x = side === 0 ? d : side === 1 ? W - d : u * W, y = side === 2 ? d : side === 3 ? H - d : u * H;
    g.fillStyle = `rgba(214,170,130,${0.06 + r() * 0.18})`; g.fillRect(x, y, 2 + r() * 10, 1 + r() * 3);
  }
  g.strokeStyle = straw; g.lineWidth = 5; g.strokeRect(34, 34, W - 68, H - 68); g.lineWidth = 2.5; g.strokeRect(50, 50, W - 100, H - 100);
  g.fillStyle = cream; g.beginPath(); g.arc(320, 470, 196, 0, 7); g.fill(); g.lineWidth = 9; g.stroke();
  g.fillStyle = straw; g.strokeStyle = '#8a5a26'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(206, 556); g.lineTo(188, 412); g.lineTo(264, 474); g.lineTo(320, 380); g.lineTo(376, 474); g.lineTo(452, 412); g.lineTo(434, 556); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#b23a2a'; for (const [x, y] of [[188, 404], [320, 370], [452, 404]] as const) { g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill(); }
  g.fillStyle = cream; g.textAlign = 'center'; g.font = '400 102px "Young Serif", Georgia, serif'; g.fillText('The Paper', 320, 800); g.fillText('Crown', 320, 900);
  g.font = '400 42px "Young Serif", Georgia, serif'; g.fillText('a quarrel in two houses', 320, 990);
});
export const clothPlain = () => canvas(256, 256, (g, W, H) => cloth(g, W, H, '#6e2a22', 'spine'));

/** The edge of a hand-made book: hundreds of sheets, not one of them quite straight. */
export const leaves = () => canvas(256, 128, (g, W, H) => {
  g.fillStyle = '#d8c7a2'; g.fillRect(0, 0, W, H);
  const r = rng('leaves');
  for (let y = 0; y < H; y += 1.6) {
    g.strokeStyle = r() < 0.6 ? `rgba(84,58,32,${0.15 + r() * 0.5})` : `rgba(255,248,226,${0.3 + r() * 0.4})`;
    g.lineWidth = 0.5 + r() * 0.9; g.beginPath(); g.moveTo(0, y + r()); g.bezierCurveTo(80, y + r() * 2.4 - 1, 170, y + r() * 2.4 - 1, W, y + r()); g.stroke();
  }
});

/** The page under the cover, lit from its own fold. */
export const page = () => canvas(512, 704, (g, W, H) => {
  g.fillStyle = '#e9dcbd'; g.fillRect(0, 0, W, H);
  const r = rng('page');
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(120,86,44,${r() * 0.1})`; g.fillRect(r() * W, r() * H, 1 + r() * 9, 1); }
  g.strokeStyle = 'rgba(58,72,68,.7)'; g.lineWidth = 3; g.strokeRect(34, 34, W - 68, H - 68);
  g.lineWidth = 1; g.strokeRect(42, 42, W - 84, H - 84);
  g.fillStyle = 'rgba(58,40,28,.75)';
  for (let i = 0; i < 5; i++) for (let x = 80; x < W - (i === 4 ? 230 : 90);) { const w = 16 + r() * 44; g.fillRect(x, 560 + i * 17, w, 3.4); x += w + 9; }
});

/** Paper, ink density (r), the moment the ink arrives (g), seal (b). */
export const landscape = () => canvas(768, 768, (g, W, H) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  const r = rng('mist');
  // Later strokes carry a later time in green. Density stays in red.
  const ink = (a: number, t: number) => `rgba(255,${Math.round(255 * t)},0,${a})`;
  const wash = (x: number, y: number, rx: number, ry: number, a: number, t: number) => {
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, ink(a, t)); q.addColorStop(0.75, ink(a * 0.7, t)); q.addColorStop(0.93, ink(a * 0.8, t)); q.addColorStop(1, ink(0, t));
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  const ridge = (y0: number, hgt: number, x0: number, x1: number, a: number, t: number, seed: string) => {
    const q = rng(seed), top: [number, number, number][] = [];
    const p = Array.from({ length: 5 }, () => [q(), q() * 6, q()] as const);
    for (let x = x0; x <= x1; x += 5) {
      const u = (x - x0) / (x1 - x0);
      let v = Math.sin(u * Math.PI) ** 0.7;
      p.forEach(([k, f, m], i) => { v += Math.abs(Math.sin(u * (3 + i * 5) + f)) * (0.32 / (i + 1)) * (k - 0.35) + m * 0.02; });
      top.push([x, y0 - v * hgt, 1.2 + Math.abs(Math.sin(u * 17 + p[0]![1])) * 5 * (1 - u * 0.4)]);
    }
    const f = g.createLinearGradient(0, y0 - hgt * 1.1, 0, y0);
    f.addColorStop(0, ink(a * 0.8, t)); f.addColorStop(0.45, ink(a * 0.3, t)); f.addColorStop(1, ink(0, t));
    g.fillStyle = f; g.beginPath(); g.moveTo(x0, y0); top.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(x1, y0); g.fill();
    g.globalCompositeOperation = 'source-over';
    brush(g, top, ink(Math.min(1, a * 1.5), t));
    for (let k = 0; k < 26; k++) {
      const [x, y] = top[(q() * top.length) | 0]!, l = 20 + q() * hgt * 0.4, d = q() - 0.4;
      brush(g, [[x, y, 3.4 * q() + 1], [x + d * l * 0.4, y + l * 0.5, 2 * q() + 0.6], [x + d * l * 0.7, y + l, 0.4]], ink(a * 0.5, t));
    }
    g.globalCompositeOperation = 'lighter';
  };
  ridge(330, 210, 330, 760, 0.2, 0.75, 'far');
  ridge(430, 330, 60, 520, 0.55, 0.45, 'near');
  wash(560, 420, 190, 26, 0.13, 0.7);
  g.globalCompositeOperation = 'source-over';
  ridge(640, 120, -30, 330, 0.7, 0.25, 'bank');
  // Reeds, a boat, and the birds that saw it.
  for (let k = 0; k < 15; k++) {
    const x = 40 + r() * 170, l = 60 + r() * 120, d = 14 + r() * 46;
    brush(g, [[x, 690, 2.6], [x + d * 0.3, 690 - l * 0.6, 1.8], [x + d, 690 - l, 0.4]], ink(0.95, 0.12));
  }
  brush(g, [[470, 600, 1], [505, 616, 6], [580, 618, 7], [625, 598, 1]], ink(1, 0.6));
  brush(g, [[548, 612, 5], [550, 588, 7], [552, 574, 3]], ink(1, 0.65));
  brush(g, [[520, 606, 1.4], [600, 540, 1]], ink(0.9, 0.65));
  for (const [x, y] of [[590, 120], [632, 98], [664, 128], [700, 88]] as const) brush(g, [[x - 13, y - 5, 0.7], [x - 4, y - 7, 2.2], [x, y, 1.6], [x + 5, y - 8, 2.2], [x + 15, y - 7, 0.6]], ink(0.9, 0.9));
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#00f'; g.beginPath(); g.roundRect(664, 624, 62, 66, 7); g.fill();
  g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#000'; g.lineWidth = 5.5; g.lineCap = 'round';
  g.beginPath();
  for (const [a, b, c, d] of [[676, 640, 714, 640], [695, 634, 695, 680], [678, 658, 712, 658], [680, 658, 680, 678], [710, 658, 710, 678]] as const) { g.moveTo(a, b); g.lineTo(c, d); }
  g.stroke();
}, false);

export const wing = () => canvas(256, 192, (g, W, H) => {
  g.clearRect(0, 0, W, H);
  const outline = () => { g.beginPath(); g.moveTo(4, 70); g.bezierCurveTo(70, 8, 190, -6, 250, 16); g.bezierCurveTo(246, 70, 214, 92, 168, 104); g.bezierCurveTo(190, 150, 140, 190, 92, 182); g.bezierCurveTo(44, 172, 16, 120, 4, 92); g.closePath(); };
  outline(); g.fillStyle = '#b09a78'; g.fill(); g.save(); g.clip();
  const r = rng('moth');
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '74,52,34' : '226,210,178'},${r() * 0.35})`; g.fillRect(r() * W, r() * H, 7, 1.6); }
  g.lineWidth = 7; g.strokeStyle = 'rgba(70,46,28,.75)';
  for (const x of [84, 168]) { g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 24, 40, x - 26, 70, x + 6, 190); g.stroke(); }
  g.fillStyle = '#4a2f1d'; g.beginPath(); g.arc(136, 52, 13, 0, 7); g.fill();
  g.fillStyle = '#e8d6ae'; g.beginPath(); g.arc(134, 50, 5, 0, 7); g.fill();
  g.restore();
});

/** The face of the painter's seal, printed: red ground, white signs, dry in places. */
export const stampFace = () => canvas(192, 192, (g, W, H) => {
  const r = rng('stamp');
  g.fillStyle = '#a3170c'; g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 16); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.lineWidth = 10; g.lineCap = 'round'; g.lineJoin = 'round';
  // The outline of a small king: this painter only ever painted one thing.
  g.beginPath();
  for (const line of [[96, 34, 96, 64], [82, 47, 110, 47], [66, 74, 126, 74, 114, 118, 78, 118, 66, 74], [70, 134, 122, 134], [54, 156, 138, 156]]) line.forEach((v, i) => { if (i % 2) g[i === 1 ? 'moveTo' : 'lineTo'](line[i - 1]!, v); });
  g.stroke();
  for (let i = 0; i < 260; i++) { g.globalAlpha = 0.25 + r() * 0.6; const e = r() < 0.6, x = e ? (r() < 0.5 ? r() * 24 : W - r() * 24) : r() * W; g.beginPath(); g.arc(x, r() * H, 0.6 + r() * 3, 0, 7); g.fill(); }
});

/** A score sheet: the world's own sign, a few lines of moves, and the result written large. */
export const print = ({ world, result }: Last) => canvas(512, 384, (g, W, H) => {
  const r = rng(`${world}${result}`);
  g.fillStyle = '#e4d6b4'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(120,86,44,${r() * 0.09})`; g.fillRect(r() * W, r() * H, 1 + r() * 9, 1); }
  // Two columns of moves nobody can read any more.
  g.strokeStyle = 'rgba(48,36,30,.72)'; g.lineWidth = 2.6; g.lineCap = 'round';
  for (let k = 0; k < 9; k++) for (const x0 of [292, 392]) {
    if (k === 8 && x0 > 300) continue;
    let x = x0; const y = 50 + k * 27, n = 3 + (r() * 3 | 0);
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < n * 2; i++) { x += 6 + r() * 5; g.lineTo(x, y + (r() - 0.5) * 15); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(48,36,30,.3)'; g.lineWidth = 1.4;
  for (let k = 0; k < 10; k++) { g.beginPath(); g.moveTo(280, 63 + k * 27); g.lineTo(484, 63 + k * 27); g.stroke(); }
  if (world === 'breakfast') {
    g.strokeStyle = '#1b3a80'; g.lineWidth = 7; g.strokeRect(14, 14, W - 28, H - 28); g.lineWidth = 2; g.strokeRect(25, 25, W - 50, H - 50);
    g.fillStyle = '#c68a5e'; g.beginPath(); g.ellipse(136, 118, 40, 54, 0, 0, 7); g.fill();
    g.fillStyle = '#1b3a80'; g.beginPath(); g.moveTo(84, 128); g.lineTo(188, 128); g.quadraticCurveTo(180, 186, 142, 192); g.lineTo(142, 206); g.lineTo(172, 216); g.lineTo(100, 216); g.lineTo(130, 206); g.lineTo(130, 192); g.quadraticCurveTo(92, 186, 84, 128); g.fill();
  } else if (world === 'paper') {
    card(g, '#33474a', 6, () => torn(g, [[40, 34], [238, 40], [232, 222], [46, 216]], r, 5));
    card(g, '#e6bf62', 7, () => crownPath(g, 139, 172, 138, 96));
  } else if (world === 'ink') {
    const ink = 'rgba(18,16,20,.92)';
    brush(g, [[40, 206, 1], [84, 120, 7], [104, 146, 4], [146, 66, 9], [188, 158, 5], [244, 208, 1]], ink);
    brush(g, [[60, 214, 2], [150, 219, 5], [250, 212, 1]], 'rgba(18,16,20,.4)');
    for (const [x, y] of [[206, 60], [232, 44]] as const) brush(g, [[x - 13, y - 5, 1], [x - 4, y - 7, 2.6], [x, y, 2], [x + 5, y - 8, 2.6], [x + 15, y - 7, 1]], ink);
    g.fillStyle = '#a3170c'; g.fillRect(222, 178, 24, 26);
  }
  g.fillStyle = '#2a1c16'; g.font = '400 92px "Young Serif", Georgia, serif'; g.textAlign = 'center';
  g.fillText(result === 'draw' ? '\u00bd\u2013\u00bd' : result === 'w' ? '1\u20130' : '0\u20131', 146, 326);
  // The fold.
  const f = g.createLinearGradient(W / 2 - 14, 0, W / 2 + 14, 0);
  f.addColorStop(0, 'rgba(70,48,24,0)'); f.addColorStop(0.45, 'rgba(70,48,24,.4)'); f.addColorStop(0.55, 'rgba(255,250,232,.5)'); f.addColorStop(1, 'rgba(255,250,232,0)');
  g.fillStyle = f; g.fillRect(W / 2 - 14, 0, 28, H);
});

/** Lettering cut with a knife: colour with alpha, and the slope of a V-shaped groove. */
export function carved(text: string, font: string, w: number, h: number, x: number, baseline: number, depth: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = font; g.fillStyle = '#fff';
  g.fillText(text, x, baseline);
  const src = g.getImageData(0, 0, w, h), a = src.data, d = new Float32Array(w * h);
  // Distance to the edge of the letter, two sweeps.
  for (let i = 0; i < w * h; i++) d[i] = a[i * 4 + 3]! > 127 ? 1e3 : 0;
  const at = (x0: number, y0: number) => (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h ? 0 : d[y0 * w + x0]!);
  for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const i = y * w + k; if (d[i]) d[i] = Math.min(d[i]!, at(k - 1, y) + 1, at(k, y - 1) + 1, at(k - 1, y - 1) + 1.414, at(k + 1, y - 1) + 1.414); }
  for (let y = h - 1; y >= 0; y--) for (let k = w - 1; k >= 0; k--) { const i = y * w + k; if (d[i]) d[i] = Math.min(d[i]!, at(k + 1, y) + 1, at(k, y + 1) + 1, at(k + 1, y + 1) + 1.414, at(k - 1, y + 1) + 1.414); }
  const r = rng('knife'), nor = g.createImageData(w, h), streak = Float32Array.from({ length: h }, () => r());
  for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) {
    const i = (y * w + k) * 4, v = d[y * w + k]!;
    const nx = at(k - 1, y) - at(k + 1, y), ny = at(k, y - 1) - at(k, y + 1), chip = Math.sin(k * 0.21 + y * 0.6) * 0.16;
    nor.data[i] = 128 + (nx * 0.62 + chip * 0.2) * 127; nor.data[i + 1] = 128 - (ny * 0.62 + chip) * 127; nor.data[i + 2] = 225; nor.data[i + 3] = 255;
    // Fresh wood, with dirt in the bottom of the cut.
    const deep = Math.min(1, v / depth), s = 0.86 + streak[y]! * 0.14 + (r() - 0.5) * 0.07, m = s * (1 - deep * deep * 0.3);
    a[i] = 255 * m; a[i + 1] = 214 * m; a[i + 2] = 160 * m;
  }
  g.putImageData(src, 0, 0);
  const colour = new CanvasTexture(c);
  colour.colorSpace = SRGBColorSpace;
  colour.anisotropy = 8;
  colour.premultiplyAlpha = false;
  return { colour, normal: canvas(w, h, (q) => q.putImageData(nor, 0, 0), false) };
}
