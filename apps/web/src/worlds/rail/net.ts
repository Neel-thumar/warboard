/**
 * The network: every move of the game is a line on the map, and lines that share a way lie neatly side by side.
 * Pure geometry in board units (file, rank; centre of a1 = 0,0), so that refresh, review, poster and first page agree.
 */
import type { Color, PieceSymbol } from '@chess/core';
import { INK, LINE, PAPER } from './pieces';

type G = CanvasRenderingContext2D;
export type Pt = { x: number; y: number };
export type Run = { ply: number; type: PieceSymbol; color: Color; from: string; to: string; castle?: { from: string; to: string } | undefined };
export type Leg = { ply: number; type: PieceSymbol; color: Color; pts: Pt[]; /** The way itself, without the side step into a lane. */ way: Pt[]; stops: { x: number; y: number; nx: number; ny: number }[]; corner?: Pt };
/** Widths in squares. */
export const WIDTH = 0.066, PITCH = 0.082;
const LANES = [0, 1, -1, 2, -2, 3, -3];
const point = (s: string): Pt => ({ x: s.charCodeAt(0) - 97, y: Number(s[1]) - 1 });

export function network(runs: readonly Run[]): Leg[] {
  const used = new Map<string, Set<number>>(), legs: Leg[] = [];
  /** One straight part: finds the lane nearest to the middle that is free all the way. */
  const straight = (a: Pt, b: Pt, ply: number) => {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) || 1, dx = (b.x - a.x) / n, dy = (b.y - a.y) / n;
    // Both directions of travel must count sides in the same way.
    const s = dx > 0 || (dx === 0 && dy > 0) ? 1 : -1, l = Math.hypot(dx, dy), nx = (-dy * s) / l, ny = (dx * s) / l;
    const keys = Array.from({ length: Math.round(n) }, (_, i) => `${(a.x + dx * (i + 0.5)).toFixed(1)},${(a.y + dy * (i + 0.5)).toFixed(1)},${dx * s},${dy * s}`);
    const lane = LANES.find((k) => keys.every((q) => !used.get(q)?.has(k))) ?? LANES[ply % LANES.length]!;
    for (const q of keys) { let set = used.get(q); if (!set) used.set(q, (set = new Set())); set.add(lane); }
    const o = lane * PITCH, side = lane < 0 ? -1 : 1;
    return { ox: nx * o, oy: ny * o, stops: Array.from({ length: Math.round(n) - 1 }, (_, i) => ({ x: a.x + dx * (i + 1) + nx * o, y: a.y + dy * (i + 1) + ny * o, nx: nx * side, ny: ny * side })) };
  };
  const lay = (r: Run, from: string, to: string, type: PieceSymbol) => {
    const a = point(from), b = point(to), dx = b.x - a.x, dy = b.y - a.y;
    if (type === 'n' && Math.abs(Math.abs(dx) - Math.abs(dy)) === 1) {
      // The long side first, then round the corner.
      const c = Math.abs(dx) > Math.abs(dy) ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, p = straight(a, c, r.ply), q = straight(c, b, r.ply);
      const pts = [{ x: a.x + p.ox, y: a.y + p.oy }, { x: c.x + p.ox + q.ox, y: c.y + p.oy + q.oy }, { x: b.x + q.ox, y: b.y + q.oy }];
      legs.push({ ply: r.ply, type, color: r.color, pts, way: [a, c, b], stops: [...p.stops, ...q.stops], corner: pts[1]! });
      return;
    }
    const p = straight(a, b, r.ply);
    legs.push({ ply: r.ply, type, color: r.color, pts: [{ x: a.x + p.ox, y: a.y + p.oy }, { x: b.x + p.ox, y: b.y + p.oy }], way: [a, b], stops: p.stops });
  };
  for (const r of runs) {
    lay(r, r.from, r.to, r.type);
    if (r.castle) lay(r, r.castle.from, r.castle.to, 'r');
  }
  return legs;
}
/** From beats or events; a pawn that has just been promoted still arrived as a pawn. */
export const runsOf = (moves: readonly { ply: number; piece: PieceSymbol; color: Color; from: string; to: string; castle?: { from: string; to: string } | undefined }[]): Run[] =>
  moves.map((m) => ({ ply: m.ply, type: m.piece, color: m.color, from: m.from, to: m.to, castle: m.castle }));

/** A way with round corners that knows its length. */
export class Track {
  readonly pts: Pt[] = [];
  private readonly at_: number[] = [0];
  constructor(corners: readonly Pt[], radius = 0) {
    corners.forEach((c, i) => {
      const a = corners[i - 1], b = corners[i + 1];
      if (!a || !b || !radius) return void this.pts.push(c);
      const la = Math.hypot(a.x - c.x, a.y - c.y), lb = Math.hypot(b.x - c.x, b.y - c.y);
      const turn = Math.abs(Math.PI - Math.acos(Math.max(-1, Math.min(1, ((a.x - c.x) * (b.x - c.x) + (a.y - c.y) * (b.y - c.y)) / (la * lb || 1)))));
      const d = Math.min(radius * Math.tan(turn / 2), la / 2, lb / 2), p = { x: c.x + ((a.x - c.x) / la) * d, y: c.y + ((a.y - c.y) / la) * d }, q = { x: c.x + ((b.x - c.x) / lb) * d, y: c.y + ((b.y - c.y) / lb) * d };
      for (let k = 0; k <= 10; k++) { const u = k / 10, v = 1 - u; this.pts.push({ x: v * v * p.x + 2 * u * v * c.x + u * u * q.x, y: v * v * p.y + 2 * u * v * c.y + u * u * q.y }); }
    });
    for (let i = 1; i < this.pts.length; i++) this.at_.push(this.at_[i - 1]! + Math.hypot(this.pts[i]!.x - this.pts[i - 1]!.x, this.pts[i]!.y - this.pts[i - 1]!.y));
  }
  get length() { return this.at_.at(-1)!; }
  /** Beyond its ends the way goes on straight. */
  at(d: number) {
    let i = 1;
    while (i < this.pts.length - 1 && this.at_[i]! < d) i++;
    const a = this.pts[i - 1]!, b = this.pts[i] ?? a, l = this.at_[i]! - this.at_[i - 1]! || 1, u = (d - this.at_[i - 1]!) / l;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  trace(g: G | Path2D, to = this.length) {
    g.moveTo(this.pts[0]!.x, this.pts[0]!.y);
    for (let i = 1; i < this.pts.length; i++) {
      if (this.at_[i]! >= to) { const p = this.at(to); g.lineTo(p.x, p.y); return; }
      g.lineTo(this.pts[i]!.x, this.pts[i]!.y);
    }
  }
}

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const paled = new Map<string, string>();
/** The colour of a line as it fades into the paper: solid, so that crossings stay clean. */
export function pale(c: string, k: number, paper = '#e2dfd0') {
  const key = `${c}${k.toFixed(2)}`;
  let v = paled.get(key);
  if (!v) { const a = rgb(c), b = rgb(paper); paled.set(key, (v = `rgb(${a.map((x, i) => Math.round(b[i]! + (x - b[i]!) * k)).join()})`)); }
  return v;
}
/** How strong a line is printed, by how many moves ago it was laid. */
/** The last few lines are clear, a dozen stay pale, older ones withdraw into the paper: move 60 must read like move 6. */
export const strength = (ago: number) => (ago <= 0 ? 1 : ago < 5 ? 0.9 - ago * 0.12 : Math.max(0.22, 0.42 - Math.max(0, ago - 10) * 0.012));

type View = { to(p: Pt): Pt; cell: number };
/** One line. `grow` 0..1: how much of it is laid. White Line: open in the middle; Night Line: solid. */
export function drawLeg(g: G, v: View, leg: Leg, k: number, grow = 1) {
  if (grow <= 0) return;
  const { cell } = v, t = new Track(leg.pts.map(v.to), cell * 0.34), d = t.length * grow, c = pale(LINE[leg.type], k), w = Math.max(2.2, WIDTH * cell);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); t.trace(g, d); g.strokeStyle = c; g.lineWidth = w; g.stroke();
  if (leg.color === 'w') { g.strokeStyle = PAPER; g.lineWidth = w * 0.4; g.stroke(); }
  // A tick at every station it runs through.
  g.lineCap = 'butt'; g.strokeStyle = c; g.lineWidth = w * 0.8;
  const o = v.to({ x: 0, y: 0 });
  for (const s of leg.stops) {
    const p = v.to(s), n = v.to({ x: s.nx, y: s.ny }), nx = (n.x - o.x) / cell, ny = (n.y - o.y) / cell, gone = Math.hypot(p.x - t.pts[0]!.x, p.y - t.pts[0]!.y);
    if (grow < 1 && gone > d) continue;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + nx * w * 1.45, p.y + ny * w * 1.45); g.stroke();
  }
  if (leg.corner && grow > 0.7) {
    const m = t.at(new Track([leg.pts[0]!, leg.pts[1]!].map(v.to)).length - cell * 0.07);
    g.beginPath(); g.arc(m.x, m.y, w * 0.95, 0, 7); g.fillStyle = PAPER; g.fill(); g.strokeStyle = c; g.lineWidth = w * 0.5; g.stroke();
  }
}
/** Stations: a ring wherever somebody has stopped, larger where many lines meet. */
export function drawStations(g: G, v: View, legs: readonly Leg[], k: number, shown = legs.length) {
  const met = new Map<string, number>();
  legs.slice(0, shown).forEach((l) => { for (const p of [l.way[0]!, l.way.at(-1)!]) { const key = `${p.x},${p.y}`; met.set(key, (met.get(key) ?? 0) + 1); } });
  g.strokeStyle = pale(INK, k); g.fillStyle = PAPER; g.lineWidth = Math.max(1.3, v.cell * 0.032);
  for (const [key, n] of met) {
    const [x, y] = key.split(',').map(Number) as [number, number], p = v.to({ x, y });
    g.beginPath(); g.arc(p.x, p.y, v.cell * (0.078 + 0.014 * Math.min(n, 5)), 0, 7); g.fill(); g.stroke();
  }
}

export type Stock = { n: number; color: Color; trim: string; /** Length and width of a car, in squares. */ long?: number; wide?: number; open?: boolean; lamps?: 'white' | 'red' | undefined };
/** A little train seen from above. `d`: where its nose is on the track, in pixels. */
export function drawTrain(g: G, t: Track, d: number, cell: number, s: Stock, alpha = 1) {
  const L = (s.long ?? 0.3) * cell, W = (s.wide ?? 0.17) * cell, gap = cell * 0.045, face = s.color === 'w' ? '#fdf9ee' : '#2c3953', edge = s.color === 'w' ? INK : '#121a2a', seam = s.color === 'w' ? INK : '#ece3ce';
  g.save(); g.globalAlpha *= alpha; g.lineJoin = 'round';
  for (let i = s.n - 1; i >= 0; i--) {
    const p = t.at(Math.min(t.length, Math.max(0, d - i * (L + gap) - L / 2))), nose = i === 0, tail = i === s.n - 1;
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    g.beginPath(); g.roundRect(-L / 2, -W / 2, L, W, nose ? [W * 0.2, W * 0.5, W * 0.5, W * 0.2] : W * 0.2);
    g.fillStyle = s.open && !nose ? '#b9a98a' : face; g.fill(); g.strokeStyle = edge; g.lineWidth = Math.max(1.2, cell * 0.03); g.stroke();
    if (s.open && !nose) { g.fillStyle = '#6f6252'; g.beginPath(); g.arc(-L * 0.2, 0, W * 0.24, 0, 7); g.arc(L * 0.16, 0, W * 0.28, 0, 7); g.fill(); }
    else {
      g.fillStyle = s.trim; g.fillRect(-L * 0.34, -W * 0.11, L * (nose ? 0.4 : 0.68), W * 0.22);
      if (nose) { g.beginPath(); g.arc(L * 0.24, 0, W * 0.17, 0, 7); g.fillStyle = seam; g.fill(); }
    }
    if (tail && s.lamps === 'red') { g.fillStyle = '#c03a2b'; for (const y of [-1, 1]) { g.beginPath(); g.arc(-L / 2, y * W * 0.3, Math.max(1.6, W * 0.17), 0, 7); g.fill(); } }
    if (nose && s.lamps) { g.fillStyle = '#ffe9b0'; for (const y of [-1, 1]) { g.beginPath(); g.arc(L / 2 - W * 0.1, y * W * 0.26, W * 0.12, 0, 7); g.fill(); } }
    g.restore();
  }
  g.restore();
}
