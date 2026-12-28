/** The printed map: where everything lies on it, and everything on it that never moves. */
import type { G, Place } from '../kit/flat';
import type { Insets } from '../types';
import { Track, drawLeg, type Leg, type Pt } from './net';
import { DARK, INK, LIGHT, LINE, OCHRE, PAPER, RED, silhouette } from './pieces';

export const FACE = "'Overpass Variable', 'Alegreya Variable', sans-serif";
export const BAND = 0.36;
const SOFT = '#59627a', WATER = '#d5dfde', WATER_DARK = '#adbabb', BANK = '#a3b4b8';

export type Box = { x: number; y: number; w: number; h: number };
export type Plan = {
  kind: 'wide' | 'tall' | 'poster';
  sheet: Box;
  /** One printed unit: type and symbols in the margin grow with it. */
  u: number;
  rivers: Track[]; water: number;
  ferry: Track | null;
  clock: { x: number; y: number; r: number } | null;
  compass: { x: number; y: number; r: number } | null;
  ticket: Box | null;
  /** The line in the margin, its siding, and the lever between them. */
  line: Track | null; siding: Track | null; points: Pt | null;
  halts: { x: number; y: number; name: string; side: -1 | 1; below?: boolean; /** How far below, in pixels. */ gap?: number }[];
  title: Box | null;
  legend: (Box & { row: number; cols: number; /** Which entries there is room for: 0-5 the pieces, 6-7 the companies, 8 closed. */ rows: number[] }) | null;
  pigeon: { x0: number; x1: number; y: number; s: number } | null;
};
export const LEGEND = [
  ['p', 'Pawn', 'local'], ['n', 'Knight', 'branch line'], ['b', 'Bishop', 'incline'],
  ['r', 'Rook', 'goods'], ['q', 'Queen', 'express'], ['k', 'King', 'saloon'],
] as const;

export function text(g: G, s: string, x: number, y: number, size: number, weight = 600, color = INK, align: CanvasTextAlign = 'left', spacing = 0) {
  g.font = `${weight} ${size}px ${FACE}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color;
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  g.fillText(s, x, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}

export function planOf(W: number, H: number, { x, y, cell }: Place, i: Insets, poster: boolean): Plan {
  const s = cell * 8, b = BAND * cell, right = W - i.right, bottom = H - i.bottom, mid = [y + cell * 3.5, y + cell * 4.5] as const, water = cell * 0.46;
  const none = { ferry: null, clock: null, compass: null, ticket: null, line: null, siding: null, points: null, halts: [], title: null, legend: null, pigeon: null };
  const across = (from: number, to: Pt[]) => new Track([{ x: from, y: mid[0] }, { x: x + cell * 3, y: mid[0] }, { x: x + cell * 4, y: mid[1] }, ...to], cell * 0.5);
  if (poster) {
    const top = y - b, low = y + s + b, u = 2.1;
    return {
      ...none, kind: 'poster', sheet: { x: 0, y: 0, w: W, h: H }, u, water, rivers: [across(-20, [{ x: W + 20, y: mid[1] }])],
      title: { x, y: top * 0.24, w: s, h: top * 0.6 }, clock: { x: x + s - top * 0.27, y: top * 0.52, r: top * 0.29 },
      legend: { x, y: low + (H - low) * 0.12, w: s * 0.87, h: (H - low) * 0.6, row: (H - low) * 0.22, cols: 3, rows: [0, 1, 2, 3, 4, 5, 6, 7, 8] }, compass: { x: x + s - (H - low) * 0.27, y: low + (H - low) * 0.45, r: (H - low) * 0.27 },
    };
  }
  const left = x - b - i.left, side = Math.min(left, right - (x + s + b));
  if (side > 96) {
    const wall = Math.round(Math.min(14, side * 0.07)), sheet = { x: i.left + wall, y: i.top + wall, w: right - i.left - wall * 2, h: bottom - i.top - wall * 2 };
    const m = left - wall, x0 = x + s + b, end = sheet.y + sheet.h, u = Math.min(1.6, Math.max(0.8, Math.min(m / 176, sheet.h / 620))), pad = 16 * u, r = Math.min(m * 0.2, sheet.h * 0.075);
    const x1 = x0 + m * 0.2, x2 = x0 + m * 0.52, ty = sheet.y + sheet.h * 0.3, rx = x0 + m * 0.24, half = y + cell * 3.1 - sheet.y;
    const turn = mid[1] + (rx - x0), line = new Track([{ x: x1, y: sheet.y }, { x: x1, y: ty }, { x: x2, y: ty + (x2 - x1) }, { x: x2, y: end }], cell * 0.5), py = ty + (x2 - x1) + cell * 0.62;
    const th = 88 * u, room = half - th - pad * 0.5, few = Math.floor(room / 16), rows = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => ![5, 0, 3, 2].slice(0, Math.max(0, 9 - few)).includes(i)), row = Math.min(20 * u, room / rows.length), tw = Math.min(m - pad * 2, 132 * u);
    return {
      ...none, kind: 'wide', sheet, u, water,
      rivers: [across(sheet.x, [{ x: x0, y: mid[1] }, { x: rx, y: turn }, { x: rx, y: end }])],
      ferry: new Track([{ x: rx, y: turn + cell * 0.7 }, { x: rx, y: end - cell * 0.7 }]),
      clock: { x: x0 + m * 0.66, y: sheet.y + r + 18 * u, r }, line,
      siding: new Track([{ x: x2, y: py }, { x: x2 + m * 0.2, y: py + m * 0.2 }, { x: x2 + m * 0.2, y: py + m * 0.2 + cell * 0.9 }], cell * 0.3), points: { x: x2, y: py },
      halts: [{ x: x1, y: sheet.y + sheet.h * 0.12, name: '', side: 1 }, { x: x1, y: ty - cell * 0.4, name: 'Long Wait', side: 1 }, { x: x2, y: py - cell * 0.35, name: 'Tea Halt', side: 1 }, { x: x2, y: end - sheet.h * 0.09, name: 'Dither', side: 1 }],
      compass: { x: x0 + m * 0.79, y: end - sheet.h * 0.2, r: m * 0.15 },
      title: { x: sheet.x + pad, y: sheet.y + pad, w: m - pad * 2, h: th }, legend: few < 5 ? null : { x: sheet.x + pad, y: sheet.y + pad + th, w: m - pad * 2, h: row * rows.length, row, cols: 1, rows },
      ticket: { x: sheet.x + pad, y: y + cell * 5.1, w: tw, h: tw * 0.56 },
      pigeon: { x0: sheet.x + pad, x1: x0 - cell * 0.6, y: end - 3, s: Math.min(cell * 0.36, 30) },
    };
  }
  // A phone: two strips, above and below the board. What finds no room is left out.
  const top = { y: i.top, h: y - b - i.top }, low = { y: y + s + b, h: bottom - (y + s + b) }, plan: Plan = {
    ...none, kind: 'tall', sheet: { x: 0, y: 0, w: W, h: H }, u: Math.min(1.5, Math.max(0.8, cell / 46)), water, rivers: [across(-20, [{ x: W + 20, y: mid[1] }])],
  };
  const { u } = plan;
  if (top.h > 30) {
    const a = top.y + top.h * 0.3, c = top.y + top.h * 0.62, r = Math.min(top.h * 0.42, 34 * u);
    plan.clock = { x: right - r - 12 * u, y: top.y + top.h * 0.5, r };
    const end = plan.clock.x - r - 10 * u, px = W * 0.52;
    plan.line = new Track([{ x: -30, y: a }, { x: W * 0.3, y: a }, { x: W * 0.3 + (c - a), y: c }, { x: W + 30, y: c }], cell * 0.4);
    plan.points = { x: px, y: c };
    plan.siding = new Track([{ x: px, y: c }, { x: px + (c - a), y: a }, { x: Math.min(end, px + W * 0.2), y: a }], cell * 0.2);
    plan.halts = [{ x: W * 0.17, y: a, name: 'Long Wait', side: 1, below: true }, { x: W * 0.42, y: c, name: 'Tea Halt', side: -1, below: top.h > 56 }];
    if (top.h > 44) plan.pigeon = { x0: 14, x1: W * 0.72, y: y - b - 1, s: Math.min(cell * 0.36, top.h * 0.3) };
  }
  if (low.h > 34) {
    const c = low.y + low.h * 0.5, w = Math.min(94 * u, low.h * 1.5), h = w * 0.56, r = low.h * 0.36;
    const water2 = new Track([{ x: -20, y: c - low.h * 0.14 }, { x: W * 0.42, y: c - low.h * 0.14 }, { x: W * 0.42 + low.h * 0.28, y: c + low.h * 0.14 }, { x: W + 20, y: c + low.h * 0.14 }], cell * 0.4);
    plan.rivers.push(water2);
    plan.ticket = { x: 12 * u, y: c - h / 2, w, h };
    plan.compass = { x: right - r - 14 * u, y: c, r };
    plan.ferry = new Track([water2.at(w + 60 * u), water2.at(W * 0.42 + 20), water2.at(W - r * 2 - 40 * u)].map(({ x, y }) => ({ x, y })), cell * 0.3);
  }
  return plan;
}

// ------------------------------------------------------------------ painting
function wall(g: G, W: number, H: number) {
  g.fillStyle = '#35504a'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#2b423d'; g.lineWidth = 2; g.beginPath();
  for (let j = 0; j * 30 < H + 30; j++) { g.moveTo(0, j * 30 + 1); g.lineTo(W, j * 30 + 1); for (let i = 0; i * 60 < W + 60; i++) { const x = i * 60 + (j % 2) * 30; g.moveTo(x, j * 30); g.lineTo(x, j * 30 + 30); } }
  g.stroke();
}
export const box = (g: G, b: Box, r = 0) => { g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, r); };

function squares(g: G, { x, y, cell }: Place, dark: boolean) {
  g.beginPath();
  for (let i = 0; i < 64; i++) if (((i + (i >> 3)) % 2 === 1) === dark) g.rect(x + (i % 8) * cell, y + (i >> 3) * cell, cell, cell);
}
function river(g: G, t: Track, w: number, body: string, bank: string) {
  g.lineCap = 'butt'; g.lineJoin = 'round';
  g.beginPath(); t.trace(g); g.strokeStyle = bank; g.lineWidth = w; g.stroke(); g.strokeStyle = body; g.lineWidth = w - 2.4; g.stroke();
}

export function paintMap(g: G, W: number, H: number, place: Place, p: Plan) {
  const { x, y, cell, flipped } = place, s = cell * 8, b = BAND * cell, { sheet, u } = p;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  if (p.kind === 'wide') {
    wall(g, W, H);
    g.fillStyle = '#22312e'; box(g, { x: sheet.x - 5, y: sheet.y - 5, w: sheet.w + 10, h: sheet.h + 10 }, 3); g.fill();
    g.fillStyle = PAPER; box(g, sheet, 1); g.fill();
  }
  g.save(); g.beginPath(); g.rect(sheet.x, sheet.y, sheet.w, sheet.h); g.clip();
  // Contour of the land: a faint printed grid goes on beyond the board, in the size of its squares.
  g.strokeStyle = 'rgba(31,44,69,.07)'; g.lineWidth = 1; g.beginPath();
  for (let i = -30; i < 40; i++) { const a = Math.round(x + i * cell) + 0.5, c = Math.round(y + i * cell) + 0.5; g.moveTo(a, sheet.y); g.lineTo(a, sheet.y + sheet.h); g.moveTo(sheet.x, c); g.lineTo(sheet.x + sheet.w, c); }
  g.stroke();
  for (const r of p.rivers) river(g, r, p.water, WATER, BANK);
  if (p.rivers[1]) text(g, 'R. Tarry', p.rivers[1].at(W * 0.42 + 80 * u).x, p.rivers[1].at(W * 0.42 + 80 * u).y + 3 * u, 9.5 * u, 500, SOFT, 'left', 0.6);
  // The board, printed on the land; the river runs through it without changing how light a square is.
  g.fillStyle = PAPER;
  if (p.kind === 'tall') { g.fillRect(0, y - b, W, b); g.fillRect(0, y + s, W, b); } else g.fillRect(x - b, y - b, s + b * 2, s + b * 2);
  g.fillStyle = LIGHT; g.fillRect(x, y, s, s);
  squares(g, place, true); g.fillStyle = DARK; g.fill();
  for (const dark of [false, true]) { g.save(); squares(g, place, dark); g.clip(); river(g, p.rivers[0]!, p.water, dark ? '#b7c3c4' : '#e3ebe8', dark ? WATER_DARK : '#cddad9'); g.restore(); }
  index(g, place, b, p.kind === 'tall');
  if (p.line) margin(g, p, cell);
  if (p.title) title(g, p);
  if (p.legend) legend(g, p, cell);
  if (p.kind === 'wide' && p.ticket) {
    // The scale of this map, for those who want to be sure.
    const a = p.ticket.x, c = p.ticket.y + p.ticket.h + 34 * u, w = p.ticket.w / 4;
    if (c + 22 * u < sheet.y + sheet.h - 40 * u && x - b - a > 134 * u) {
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? PAPER : INK; g.fillRect(a + i * w, c, w, 5 * u); }
      g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(a + 0.5, c + 0.5, w * 4 - 1, 5 * u - 1);
      text(g, 'One square to one square', a, c + 20 * u, 10.5 * u, 500, INK);
    }
  }
  if (p.kind === 'wide' && p.title) text(g, 'R. Tarry', (sheet.x + x - b) / 2, y + cell * 3.5 + 4.2 * u, 12.5 * u, 500, SOFT, 'center', 1.2);
  // It was folded once each way, along the grid.
  const fx = Math.round(x + cell * 4), fy = Math.round(y + cell * 4);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(fx - 1, sheet.y, 1, sheet.h); g.fillRect(sheet.x, fy - 1, sheet.w, 1);
  g.fillStyle = 'rgba(31,44,69,.13)'; g.fillRect(fx, sheet.y, 1, sheet.h); g.fillRect(sheet.x, fy, sheet.w, 1);
  if (p.kind === 'poster') { g.strokeStyle = PAPER; g.lineWidth = 60; g.strokeRect(0, 0, W, H); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(22, 22, W - 44, H - 44); g.lineWidth = 1; g.strokeRect(29.5, 29.5, W - 59, H - 59); }
  if (p.kind === 'wide') for (const [cx, cy] of [[sheet.x + 7, sheet.y + 7], [sheet.x + sheet.w - 7, sheet.y + 7], [sheet.x + 7, sheet.y + sheet.h - 7], [sheet.x + sheet.w - 7, sheet.y + sheet.h - 7]] as const) screw(g, cx, cy, 3.2, 0.7);
  g.restore();
  void flipped;
}
export function screw(g: G, x: number, y: number, r: number, turn: number, alpha = 1) {
  g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(turn);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = '#cfc6ae'; g.fill(); g.strokeStyle = INK; g.lineWidth = r * 0.36; g.stroke();
  g.beginPath(); g.moveTo(-r * 0.6, 0); g.lineTo(r * 0.6, 0); g.stroke(); g.restore();
}

/** Letters and numbers, as in the index of a map, between two exact rules. */
function index(g: G, { x, y, cell, flipped }: Place, b: number, tall: boolean) {
  const s = cell * 8, size = tall ? cell * 0.235 : cell * 0.2, mid = b * 0.44, t = Math.max(2.5, cell * 0.055);
  const f = (i: number) => 'ABCDEFGH'[flipped ? 7 - i : i]!, r = (i: number) => String(flipped ? i + 1 : 8 - i);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? PAPER : INK;
    const a = i * cell / 2;
    g.fillRect(x + a, y - b, cell / 2, t); g.fillRect(x + a, y + s + b - t, cell / 2, t);
    if (!tall) { g.fillRect(x - b, y + a, t, cell / 2); g.fillRect(x + s + b - t, y + a, t, cell / 2); }
  }
  g.strokeStyle = INK; g.lineWidth = 1;
  if (tall) { g.beginPath(); for (const [k, d] of [[y - b, -0.5], [y - b + t, 0.5], [y + s + b - t, -0.5], [y + s + b, 0.5]] as const) { g.moveTo(0, k + d); g.lineTo(x * 2 + s, k + d); } g.stroke(); }
  else { g.strokeRect(x - b, y - b, s + b * 2, s + b * 2); g.strokeRect(x - b + t, y - b + t, s + b * 2 - t * 2, s + b * 2 - t * 2); }
  g.lineWidth = 1.5; g.strokeRect(x - 0.75, y - 0.75, s + 1.5, s + 1.5);
  for (let i = 0; i < 8; i++) {
    const c = (i + 0.5) * cell, k = size * 0.35;
    text(g, f(i), x + c, y - mid + k, size, 700, INK, 'center'); text(g, f(i), x + c, y + s + mid + k, size, 700, INK, 'center');
    if (tall) text(g, r(i), x + cell * 0.05, y + i * cell + size * 0.86, size * 0.86, 700, 'rgba(31,44,69,.62)');
    else { text(g, r(i), x - mid, y + c + k, size, 700, INK, 'center'); text(g, r(i), x + s + mid, y + c + k, size, 700, INK, 'center'); }
  }
}

/** The line that was there before this evening: the only one with names. */
function margin(g: G, p: Plan, cell: number) {
  const w = Math.max(3, cell * 0.08), { u } = p;
  g.lineCap = 'butt'; g.lineJoin = 'round'; g.strokeStyle = '#8f98a6';
  for (const t of [p.siding, p.line]) if (t) { g.beginPath(); t.trace(g); g.lineWidth = w; g.stroke(); }
  if (p.siding) { const e = p.siding.at(p.siding.length); g.save(); g.translate(e.x, e.y); g.rotate(e.a); g.fillStyle = '#8f98a6'; g.fillRect(-w / 2, -w * 1.3, w, w * 2.6); g.restore(); }
  for (const h of p.halts) {
    g.beginPath(); g.arc(h.x, h.y, w * 0.95, 0, 7); g.fillStyle = PAPER; g.fill(); g.strokeStyle = INK; g.lineWidth = w * 0.42; g.stroke();
    if (h.name) text(g, h.name, h.below ? h.x : h.x + h.side * 10 * u, h.y + (h.below ? h.gap ?? 15 * u : 4 * u), 11 * u, 600, INK, h.below ? 'center' : h.side < 0 ? 'right' : 'left');
  }
}
function title(g: G, p: Plan) {
  const t = p.title!, big = p.kind === 'poster' ? t.h * 0.58 : Math.min(t.h * 0.36, t.w * 0.2);
  if (p.kind === 'poster') {
    text(g, 'The Last Train', t.x, t.y + big * 0.86, big, 800, INK, 'left', -1.5);
    g.fillStyle = RED; g.fillRect(t.x, t.y + big * 1.12, t.w * 0.64, 7);
    return;
  }
  text(g, 'The Last', t.x - 1, t.y + big * 0.86, big, 800, INK, 'left', -0.5); text(g, 'Train', t.x - 1, t.y + big * 1.8, big, 800, INK, 'left', -0.5);
  g.fillStyle = RED; g.fillRect(t.x, t.y + big * 2.04, t.w, 3 * p.u);
}
function legend(g: G, p: Plan, cell: number) {
  const { x, y, row, cols, w } = p.legend!, { u } = p, poster = p.kind === 'poster', size = Math.min(row * 0.7, (poster ? 11.2 : 12.5) * u), len = 30 * u;
  const view = { cell: Math.min(cell, 62 * u), to: (q: Pt) => q };
  const rows: [string, (a: number, c: number) => void][] = LEGEND.map(([t, name, kind]) => [`${name}, ${kind}`, (a, c) => {
    drawLeg(g, view, { ply: 0, type: t, color: 'b', pts: [{ x: a, y: c }, { x: a + len, y: c }], way: [{ x: a, y: c }, { x: a, y: c }], stops: [] } as Leg, 1);
  }]);
  for (const [color, name] of [['w', 'White Line'], ['b', 'Night Line']] as const) rows.push([name, (a, c) => drawLeg(g, view, { ply: 0, type: 'k', color, pts: [{ x: a, y: c }, { x: a + len, y: c }], way: [], stops: [] } as unknown as Leg, 1)]);
  rows.push(['Station closed', (a, c) => closed(g, a + len / 2, c, 5 * u, INK)]);
  p.legend!.rows.map((i) => rows[i]!).forEach(([name, swatch], i, shown) => {
    const per = Math.ceil(shown.length / cols), a = x + Math.floor(i / per) * (w / cols), c = y + (i % per + 0.5) * row;
    swatch(a + 2, c);
    text(g, name, a + len + 11 * u, c + size * 0.35, size, 500, INK);
  });
}
/** The sign for a station that is no more. */
export function closed(g: G, x: number, y: number, r: number, color: string, solid = false) {
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = solid ? color : PAPER; g.fill(); g.strokeStyle = color; g.lineWidth = r * 0.36; g.stroke();
  g.beginPath(); g.moveTo(x - r * 1.25, y + r * 1.25); g.lineTo(x + r * 1.25, y - r * 1.25); g.strokeStyle = solid ? PAPER : color; g.lineWidth = r * (solid ? 0.95 : 0.36); g.stroke();
  if (solid) { g.strokeStyle = color; g.lineWidth = r * 0.36; g.stroke(); }
}
/** Where a sign hung, the paper has stayed cleaner; and the small sign for "closed" in a corner. */
export function paintGhost(g: G, type: Parameters<typeof silhouette>[0], night: boolean, nth: number, top: boolean, dark: boolean, small = false) {
  if (top) {
    g.save(); g.fillStyle = dark ? 'rgba(246,241,226,.26)' : 'rgba(255,255,255,.5)'; g.fill(silhouette(type)); g.restore();
    g.fillStyle = 'rgba(31,44,69,.38)'; for (const x of [40, 60]) { g.beginPath(); g.arc(x, 80, 1.7, 0, 7); g.fill(); }
  }
  // On a phone one sign says it for all of them: four would be specks.
  if (small) { if (top) closed(g, 88, 88, 7.6, night ? INK : '#59627a', night); }
  else if (nth < 4) closed(g, 90 - nth * 15, 90, 5.2, night ? INK : '#59627a', night);
}
export { LINE, OCHRE };
