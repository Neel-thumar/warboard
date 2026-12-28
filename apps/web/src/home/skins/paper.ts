/** The pop-up book as a paper theatre: cut hills, towers and trees, and a sky disc on a string. The cast is printed by tools/home/bake.mjs. */
import type { PieceSymbol } from '@chess/core';
import castUrl from './paper-cast.webp';
import { chance, clamp, each, letters, type G, type Layout, type Skin } from './types';

const PAPER = '#fdf9ee', PETROL = '#1d3340', SAGE = '#8fa8a4', MADDER = '#c34d38', STRAW = '#e6c078';
const ORDER: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k'], CW = 210, CH = 240;
let sheet: HTMLImageElement | null = null;
export const paperReady = () => new Promise<void>((done) => {
  if (sheet) return done();
  const i = new Image();
  i.onload = () => { sheet = i; done(); };
  i.onerror = () => done();
  i.src = castUrl;
});

/** A cut card: shadow, white margin, print. */
function card(g: G, p: Path2D, fill: string, margin = 7, drop = 5) {
  g.lineJoin = 'round';
  g.save(); g.translate(drop * 0.7, drop); g.strokeStyle = g.fillStyle = 'rgba(6,18,24,.3)'; g.lineWidth = margin; g.fill(p); g.stroke(p); g.restore();
  g.strokeStyle = PAPER; g.lineWidth = margin; g.stroke(p);
  g.fillStyle = fill; g.fill(p);
}
function tower(g: G, x: number, y: number, w: number, h: number, wall: string, roof: string, lit: boolean) {
  const p = new Path2D(), u = w / 5;
  p.moveTo(x, y); p.lineTo(x, y - h);
  for (let i = 0; i < 5; i++) { const up = i % 2 ? u * 0.8 : 0; p.lineTo(x + i * u, y - h + up); p.lineTo(x + (i + 1) * u, y - h + up); }
  p.lineTo(x + w, y); p.closePath();
  const cone = new Path2D(`M${x + w * 0.1} ${y - h}L${x + w / 2} ${y - h - w * 1.25}L${x + w * 0.9} ${y - h}Z`);
  card(g, cone, roof, 6); card(g, p, wall, 6);
  g.fillStyle = lit ? STRAW : PETROL;
  for (const [i, j] of [[0.3, 0.3], [0.7, 0.3], [0.5, 0.6]] as const) { g.beginPath(); g.roundRect(x + w * i - w * 0.07, y - h + h * j, w * 0.14, w * 0.24, [w * 0.07, w * 0.07, 0, 0]); g.fill(); }
}
function tree(g: G, x: number, y: number, s: number, fir: boolean, fill: string) {
  const trunk = new Path2D(`M${x - s * 0.05} ${y}V${y - s * 0.4}H${x + s * 0.05}V${y}Z`);
  card(g, trunk, '#7a4a30', 4, 3);
  card(g, fir ? new Path2D(`M${x} ${y - s * 1.35}L${x + s * 0.24} ${y - s * 0.92}H${x + s * 0.13}L${x + s * 0.34} ${y - s * 0.55}H${x + s * 0.18}L${x + s * 0.42} ${y - s * 0.16}H${x - s * 0.42}L${x - s * 0.18} ${y - s * 0.55}H${x - s * 0.34}L${x - s * 0.13} ${y - s * 0.92}H${x - s * 0.24}Z`)
    : (() => { const p = new Path2D(); p.arc(x, y - s * 0.72, s * 0.36, 0, 7); return p; })(), fill, 5, 4);
}
function hill(w: number, h: number, base: number, rise: number, f: number, o: number) {
  const p = new Path2D(); p.moveTo(-20, h + 20);
  for (let i = 0; i <= 40; i++) p.lineTo(-20 + ((w + 40) * i) / 40, base - rise * (0.5 + 0.5 * Math.sin((i / 40) * f + o)));
  p.lineTo(w + 20, h + 20); p.closePath(); return p;
}
const disc = (l: Layout) => (l.wide ? { x: Math.min(l.w - l.cell * 0.95, l.x + l.cell * 9.35), y: l.y + l.cell * 1.7, r: l.cell * 0.72 } : { x: l.w - 48, y: l.h * 0.835, r: 25 });

export const paper: Skin = {
  id: 'paper', mark: 'rgba(195,77,56,.8)', last: 'rgba(230,192,120,.55)',
  ground(g, l) {
    const { w, h, x, y, cell } = l, size = cell * 8;
    g.fillStyle = '#23434f'; g.fillRect(0, 0, w, h);
    const r = chance(17);
    g.fillStyle = STRAW;
    for (let i = 0; i < w / 26; i++) { const sx = r() * w, sy = r() * h * 0.72, s = 1.6 + r() * 2.6; if (l.wide ? sx < x - cell * 0.6 && sy > h * 0.2 : sy > y + size) continue; /* none behind the words */ g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * 0.6283 - 1.571, d = k % 2 ? s * 0.45 : s; g.lineTo(sx + Math.cos(a) * d, sy + Math.sin(a) * d); } g.fill(); }
    const low = l.wide ? h * 0.93 : h * 0.965, k = l.wide ? Math.min(1, h / 980) : 0.5;
    card(g, hill(w, h, low, 58 * k, 7, 1.2), '#4f7078');
    if (l.wide) {
      const tx = w * 0.055;
      for (const [dx, tw, th, wall, roof] of [[0, 40, 66, PAPER, MADDER], [118, 40, 78, '#5f7f8a', PETROL], [44, 66, 104, SAGE, MADDER]] as const) tower(g, tx + dx * k, low + 6, tw * k, th * k, wall, roof, true);
      for (const [dx, s, fir] of [[0.02, 60, true], [0.23, 74, true], [0.27, 52, false], [0.315, 66, true], [0.36, 46, false]] as const) tree(g, w * dx, low + 16, s * k, fir, fir ? '#2d5a55' : STRAW);
      for (const [dx, s] of [[0.965, 80], [0.925, 58]] as const) tree(g, w * dx, low + 12, s * k, true, '#2d5a55');
    } else for (const [dx, s, fir] of [[0.08, 56, true], [0.2, 40, false], [0.9, 60, true], [0.78, 40, true]] as const) tree(g, w * dx, low + 10, s, fir, fir ? '#2d5a55' : STRAW);
    card(g, hill(w, h, h * (l.wide ? 0.985 : 0.99), 30 * k, 9, 3), '#2f5560');
    // The open page.
    const m = cell * 0.46, page = new Path2D();
    page.roundRect(x - m, y - m, size + m * 2, size + m * 2, 5);
    g.save(); g.shadowColor = 'rgba(4,14,20,.55)'; g.shadowBlur = cell * 0.5 * g.getTransform().a; g.shadowOffsetY = cell * 0.16 * g.getTransform().a; g.fillStyle = '#9b2f22';
    g.beginPath(); g.roundRect(x - m - 7, y - m - 4, size + m * 2 + 14, size + m * 2 + 12, 7); g.fill(); g.restore();
    for (const i of [3, 2, 1]) { g.fillStyle = i % 2 ? '#e6dcc4' : '#f4ecd9'; g.fillRect(x - m - i, y - m + i, size + m * 2 + i * 2, size + m * 2 + i); }
    g.fillStyle = '#f8f1df'; g.fill(page);
    each((i, j, dark) => {
      if (!dark) return;
      const q = chance(i * 5 + j * 41 + 2), e = () => (q() - 0.5) * cell * 0.022, X = x + i * cell, Y = y + j * cell;
      g.fillStyle = i < 4 ? '#93b3ad' : '#8dada8'; g.beginPath(); g.moveTo(X + e(), Y + e()); g.lineTo(X + cell + e(), Y + e()); g.lineTo(X + cell + e(), Y + cell + e()); g.lineTo(X + e(), Y + cell + e()); g.fill();
    });
    g.strokeStyle = PETROL; g.lineWidth = 1.3; g.strokeRect(x - 1, y - 1, size + 2, size + 2);
    // The fold in the middle.
    const mid = x + size / 2, fold = g.createLinearGradient(mid - cell * 0.5, 0, mid + cell * 0.5, 0);
    fold.addColorStop(0, 'rgba(40,30,10,0)'); fold.addColorStop(0.48, 'rgba(40,30,10,.17)'); fold.addColorStop(0.5, 'rgba(40,30,10,.36)'); fold.addColorStop(0.53, 'rgba(255,255,255,.3)'); fold.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fold; g.fillRect(mid - cell * 0.5, y - m, cell, size + m * 2);
    letters(g, l, "'Sorts Mill Goudy', serif", PETROL, 0.22);
  },
  piece(g, type, color, act) {
    if (!sheet) return;
    const w = 90, h = (w * CH) / CW;
    // The frightened face lasts as long as the fright.
    g.drawImage(sheet, ORDER.indexOf(type) * CW, ((color === 'w' ? 0 : 2) + (act > 0.12 ? 1 : 0)) * CH, CW, CH, 50 - w / 2, 92 - h, w, h);
  },
  trace(g, seed, color) {
    const r = chance(seed);
    for (let i = 0; i < 7; i++) {
      g.save(); g.translate(22 + r() * 56, 34 + r() * 50); g.rotate(r() * 6);
      const s = 6 + r() * 8, p = new Path2D(`M0 0L${s} ${s * 0.3}L${s * 0.7} ${s}L${-s * 0.2} ${s * 0.8}Z`);
      g.fillStyle = 'rgba(29,51,64,.28)'; g.translate(1, 1.8); g.fill(p); g.translate(-1, -1.8);
      g.fillStyle = i % 3 === 0 ? MADDER : color === 'w' ? '#fffdf6' : '#3f5c69'; g.fill(p); g.strokeStyle = 'rgba(29,51,64,.5)'; g.lineWidth = 0.8; g.stroke(p);
      g.restore();
    }
  },
  life(g, l, t, mess) {
    const { w, h, cell } = l, d = disc(l), day = mess.day;
    if (day > 0.01) { g.fillStyle = `rgba(74,132,134,${day * 0.42})`; g.globalCompositeOperation = 'lighten'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
    const string = (x: number, y: number) => { g.strokeStyle = 'rgba(253,249,238,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y); g.stroke(); };
    const cloud = (cx: number, cy: number, s: number) => {
      const p = new Path2D(`M${cx - s} ${cy}C${cx - s * 1.3} ${cy - s * 0.42} ${cx - s * 0.62} ${cy - s * 0.62} ${cx - s * 0.5} ${cy - s * 0.4}C${cx - s * 0.36} ${cy - s * 0.86} ${cx + s * 0.32} ${cy - s * 0.86} ${cx + s * 0.4} ${cy - s * 0.42}C${cx + s * 0.86} ${cy - s * 0.66} ${cx + s * 1.28} ${cy - s * 0.3} ${cx + s} ${cy}Z`);
      string(cx - s * 0.4, cy - s * 0.4); string(cx + s * 0.45, cy - s * 0.4); card(g, p, '#dfe7e2', 5, 6);
    };
    if (l.wide) { cloud(w * 0.33 + Math.sin(t * 0.32) * 12, h * 0.2, cell * 0.52); cloud(w * 0.42 + Math.sin(t * 0.26 + 2) * 9, h * 0.79, cell * 0.36); }
    // Sun on one side, moon on the other; a touch turns it round.
    const sway = Math.sin(t * 0.8) * 0.05, turn = Math.cos(day * Math.PI), sun = day > 0.5;
    if (l.wide) string(d.x, d.y - d.r);
    g.save(); g.translate(d.x, d.y); g.rotate(sway); g.scale(Math.max(0.05, Math.abs(turn)), 1);
    const p = new Path2D(); p.arc(0, 0, d.r, 0, 7);
    if (sun) { const rays = new Path2D(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832, k = i % 2 ? 1.02 : 1.34; rays.lineTo(Math.cos(a) * d.r * k, Math.sin(a) * d.r * k); } rays.closePath(); card(g, rays, MADDER, 5, 5); }
    card(g, p, sun ? STRAW : '#3d5f6d', 5, sun ? 2 : 6);
    g.fillStyle = sun ? PETROL : '#f4ecd9';
    if (!sun) { g.beginPath(); g.arc(0, 0, d.r * 0.7, 0.6, 4.9); g.arc(d.r * 0.3, -d.r * 0.12, d.r * 0.56, 4.4, 0.95, true); g.fill(); }
    else { g.beginPath(); g.arc(-d.r * 0.3, -d.r * 0.1, d.r * 0.08, 0, 7); g.arc(d.r * 0.3, -d.r * 0.1, d.r * 0.08, 0, 7); g.fill(); g.strokeStyle = PETROL; g.lineWidth = d.r * 0.07; g.lineCap = 'round'; g.beginPath(); g.arc(0, d.r * 0.08, d.r * 0.34, 0.4, 2.74); g.stroke(); }
    g.restore();
  },
  edge(w) {
    const r = chance(33), n = Math.max(50, Math.round(w / 11)), out: [number, number][] = [];
    let y = 0;
    for (let i = 0; i <= n; i++) { y = clamp(y + (r() - 0.5) * 9, -15, 15); out.push([i / n, y + (r() - 0.5) * 4]); }
    return out;
  },
  rim(g, line) {
    g.lineJoin = 'round';
    g.strokeStyle = '#e4dcc8'; g.lineWidth = 30; g.stroke(line);
    g.strokeStyle = PAPER; g.lineWidth = 20; g.stroke(line);
  },
  touch(l, x, y, mess) {
    const d = disc(l);
    if (Math.hypot(x - d.x, y - d.y) > Math.max(30, d.r * 1.35)) return null;
    mess.dayGoal = mess.dayGoal ? 0 : 1;
    return 'moon';
  },
};
