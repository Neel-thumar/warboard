/** The Last Train: the same printed map as in the game, and the opera game grows on it line by line. */
import { getTimeline, restoreGame, type Move } from '@chess/core';
import { BAND, closed, paintMap, text, type Plan } from '../../worlds/rail/map';
import { Track, drawLeg, drawStations, drawTrain, network, runsOf, strength, type Leg } from '../../worlds/rail/net';
import { GREEN, INK, OCHRE, PAPER, RED, drawPiece } from '../../worlds/rail/pieces';
import { clockFace, compass, ferry, pigeon } from '../../worlds/rail/things';
import { OPERA, PLIES } from '../plan';
import { clamp, type Answer, type G, type Layout, type Mess, type Skin } from './types';
import './rail.css';

const story = getTimeline(restoreGame(OPERA.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }) as Move))!).events;
const runs = runsOf(story);
/** The network after so many moves; its lanes depend only on what was there before. */
const nets: Leg[][] = [];
const net = (n: number) => (nets[n] ??= network(runs.slice(0, n)));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

let made: { key: string; plan: Plan } | null = null;
function planOf(l: Layout): Plan {
  const { w, h, x, y, cell, wide } = l, key = [w, h, x, y, cell].join();
  if (made?.key === key) return made.plan;
  const s = cell * 8, b = BAND * cell, m = w - x - s - b, a = y + cell * 3.5, c = y + cell * 4.5, x0 = x + s + b, u = clamp(cell / 56, 0.8, 1.6);
  const plan: Plan = {
    kind: 'wide', sheet: { x: -20, y: -20, w: w + 40, h: h + 40 }, u, water: cell * 0.46, ferry: null, clock: null, compass: null, ticket: null, line: null, siding: null, points: null, halts: [], title: null, legend: null, pigeon: null,
    // The river comes up between the words and the board, so that nobody has to read through water.
    rivers: [new Track([...(wide ? [{ x: x - cell * 0.75, y: h + 20 }, { x: x - cell * 0.75, y: a }] : [{ x: -20, y: a }]), { x: x + cell * 3, y: a }, { x: x + cell * 4, y: c }, ...(wide && m > cell * 0.8 ? [{ x: x0 + m * 0.4, y: c }, { x: x0 + m * 0.4, y: h + 20 }] : [{ x: w + 20, y: c }])], cell * 0.5)],
  };
  if (wide && m > cell * 0.8) {
    const r = Math.min(m * 0.36, cell * 0.72);
    plan.clock = { x: x0 + m * 0.5, y: y + r, r };
    plan.ferry = new Track([{ x: x0 + m * 0.4, y: y + cell * 5.3 }, { x: x0 + m * 0.4, y: y + cell * 7.4 }]);
    if (m > cell * 2) plan.compass = { x: x0 + m * 0.78, y: y + cell * 7, r: Math.min(cell * 0.5, m * 0.18) };
  }
  // The old line, with the only names on this map, where the page has room for it.
  if (wide ? h > 640 : h - (y + s) > 380) {
    const q = h - (wide ? 46 : 96), end = wide ? x - cell * 3.1 : w * 0.64;
    plan.line = new Track(wide ? [{ x: -30, y: q }, { x: end, y: q }, { x: end + 80, y: q + 80 }] : [{ x: -30, y: q - 34 }, { x: w * 0.36, y: q - 34 }, { x: w * 0.36 + 34, y: q }, { x: w + 30, y: q }], cell * 0.4);
    plan.halts = wide ? [{ x: w * 0.09, y: q, name: 'Long Wait', side: 1, below: true, gap: 27 }, { x: w * 0.24, y: q, name: 'Tea Halt', side: 1, below: true, gap: 27 }] : [{ x: w * 0.2, y: q - 34, name: 'Long Wait', side: 1, below: true, gap: 27 }, { x: w * 0.56, y: q, name: 'Tea Halt', side: 1, below: true, gap: 27 }];
    if (!wide) plan.clock = { x: w - 58, y: q - 8, r: 38 };
  }
  if (wide) plan.pigeon = { x0: x - cell * 2.6, x1: x - cell * 1.5, y: h - 2, s: cell * 0.36 };
  made = { key, plan };
  return plan;
}
/** The stage calls `life` before `rim`: the train on the border runs by the same clock. */
let time = 0;
const age = (mess: Mess, name: string) => mess.own[name] ?? 99;
const ship = (p: Plan, t: number) => { const u = (1 - Math.cos(t * 0.16)) / 2; return { ...p.ferry!.at(p.ferry!.length * u), way: Math.sin(t * 0.16) >= 0 ? 1 : -1 }; };
const bird = (p: Plan, mess: Mess) => { const q = p.pigeon!, k = age(mess, 'railBirdAge'), fly = k < 1.1 ? Math.sin((k / 1.1) * Math.PI) : 0; return { x: q.x0 + (q.x1 - q.x0) * 0.4 + fly * q.s * 1.4, y: q.y - q.s * 0.5 - fly * q.s * 2, fly }; };

/** Heights of the folded edge: four sheets, each a little proud of the next. */
const folds = (w: number) => (w < 700 ? [0, 6, 0, 6, 0] : [0, 9, 0, 9, 0, 9, 0, 9, 0]);

export const rail: Skin = {
  id: 'rail', mark: 'rgba(63,107,84,.62)', last: 'rgba(222,170,74,.4)',
  ground(g, l) {
    paintMap(g, l.w, l.h, { x: l.x, y: l.y, cell: l.cell, flipped: false }, planOf(l));
    // A river has its name along it.
    if (l.wide) { g.save(); g.translate(l.x - l.cell * 0.75, l.y + l.cell * 6); g.rotate(-Math.PI / 2); text(g, 'R. Tarry', 0, l.cell * 0.075, l.cell * 0.22, 500, '#59627a', 'center', 1); g.restore(); }
  },
  piece(g, type, color, act) { g.save(); g.translate(0, 2); drawPiece(g, type, color, act > 0.3 ? 1 : 0); g.restore(); },
  trace(g, seed, color) { closed(g, 88, 88, g.getTransform().a * 100 < 50 * (globalThis.devicePixelRatio || 1) ? 7.6 : 5.6, color === 'b' ? INK : '#59627a', color === 'b'); },
  life(g, l, t, mess, ply) {
    time = t;
    const plan = planOf(l), { x, y, cell } = l, done = Math.min(PLIES, Math.floor(ply + 1e-6)), part = clamp((ply - done) / 0.72), grow = part > 0 ? inOut(part) : 1;
    const legs = net(done + (part > 0 ? 1 : 0)), last = part > 0 ? done + 1 : done, view = { cell, to: (p: { x: number; y: number }) => ({ x: x + (p.x + 0.5) * cell, y: y + (7.5 - p.y) * cell }) };
    [...legs].reverse().sort((a, b) => a.ply - b.ply).forEach((leg) => drawLeg(g, view, leg, strength(last - 1 + grow - leg.ply), leg.ply === last ? grow : 1));
    drawStations(g, view, legs, 0.5, grow < 0.98 ? legs.filter((q) => q.ply < last).length : legs.length);
    // Between two moves a local runs along the newest lines, one after the other.
    if (part === 0 && done > 3 && t > 0) {
      const round = t / 5.5, i = Math.floor(round) % 4, leg = legs.at(-1 - i)!, way = new Track(leg.pts.map(view.to), cell * 0.34), u = (round % 1) * 1.6;
      if (u < 1) drawTrain(g, way, way.length * u + cell * 0.1, cell, { n: 2, color: leg.color, trim: leg.color === 'w' ? RED : OCHRE, long: 0.24, wide: 0.17 }, Math.min(1, u * 8, (1 - u) * 8));
    }
    if (plan.line) { const d = (t * 58) % (plan.line.length + 700); if (d < plan.line.length + 130) drawTrain(g, plan.line, d, 54, { n: 4, color: 'b', trim: OCHRE, long: 0.4, wide: 0.24, lamps: 'red' }); }
    if (plan.ferry) { const p = ship(plan, t + clamp(age(mess, 'railShipAge') / 2) * (mess.own.railShips ?? 0) * 9); ferry(g, p, cell * 0.52, p.way); }
    if (plan.compass) { const k = age(mess, 'railNorthAge'); compass(g, plan.compass, 0.05 * Math.sin(t * 0.7) + (k < 2.4 ? inOut(k / 2.4) * Math.PI * 6 : 0)); }
    if (plan.clock) {
      const c = plan.clock, k = age(mess, 'railClockAge');
      clockFace(g, c.x, c.y, c.r, 1372 + Math.floor(ply / 2) + (k < 1.6 ? Math.round(inOut(k / 1.6) * 720) : 0), t % 60);
    }
    if (plan.pigeon) { const b = bird(plan, mess); pigeon(g, b, plan.pigeon.s, !b.fly && t % 7 < 0.8 ? (t % 0.4) / 0.4 : 0, b.fly, t * 1000); }
  },
  edge(w) { return folds(w).map((d , i, all) => [i / (all.length - 1), d]); },
  rim(g, line, w) {
    const FOLDS = folds(w), k = w < 700 ? 0.68 : 1, RAIL = 27 * k;
    const track = new Track(FOLDS.map((d, i) => ({ x: (i / (FOLDS.length - 1)) * w, y: d + RAIL })));
    // The margin of the sheet: the scale of the map, a rule, and the line on which the train brings it in.
    g.save(); g.lineJoin = 'round';
    g.strokeStyle = PAPER; g.lineWidth = 92 * k; g.stroke(line);
    const n = Math.max(16, Math.round(w / 60));
    for (let i = 0; i < n; i += 2) { const a = track.at((track.length * i) / n), b = track.at((track.length * (i + 1)) / n); g.strokeStyle = INK; g.lineWidth = 4 * k; g.beginPath(); g.moveTo(a.x, a.y - 18 * k); g.lineTo(b.x, b.y - 18 * k); g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); track.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y - 15.5 * k) : g.moveTo(p.x, p.y - 15.5 * k))); g.stroke();
    g.beginPath(); track.trace(g); g.strokeStyle = GREEN; g.lineWidth = 5 * k; g.stroke();
    drawTrain(g, track, ((time * 95) % (track.length + 420)), 62 * k, { n: 7, color: 'b', trim: OCHRE, long: 0.55, wide: 0.24, lamps: 'red' }, 1);
    g.strokeStyle = 'rgba(31,44,69,.35)'; g.lineWidth = 1.6; g.stroke(line);
    g.restore();
  },
  over(l, x, y) { return !!at(l, x, y); },
  scenery(l, x, y, a) {
    const what = at(l, x, y), own = a.mess.own;
    if (what === 'clock') { own.railClockAge = 0; for (let i = 0; i < 3; i++) a.tone(1250 - i * 60, 0.05, 0.12, 'square', 700); a.tone(523, 1.1, 0.16, 'sine'); }
    if (what === 'compass') { own.railNorthAge = 0; a.tone(420, 0.8, 0.09, 'triangle', 880); }
    if (what === 'ferry') { own.railShips = (own.railShips ?? 0) + 1; own.railShipAge = 0; a.tone(196, 0.75, 0.16, 'sawtooth', 190); a.fly(x, y, 4, ['#8a93a6', '#c3c8cf'], 'puff', 40, 0.7); }
    if (what === 'pigeon') { own.railBirdAge = 0; a.tone(330, 0.22, 0.13, 'sine', 270); a.tone(300, 0.4, 0.1, 'triangle', 240); a.fly(x, y, 3, ['#7d8799', '#c3c8cf'], 'chip', 90, 0.8); }
  },
  poke(type, color, x, y, a) { poke(type, color, x, y, a); },
};

function at(l: Layout, x: number, y: number) {
  const p = planOf(l), near = (q: { x: number; y: number; r: number } | null) => !!q && Math.hypot(x - q.x, y - q.y) < Math.max(22, q.r);
  if (near(p.clock)) return 'clock';
  if (near(p.compass)) return 'compass';
  if (p.ferry && Math.abs(x - p.ferry.pts[0]!.x) < 24 && y > p.ferry.pts[0]!.y - 20 && y < p.ferry.pts.at(-1)!.y + 20) return 'ferry';
  if (p.pigeon && Math.abs(x - (p.pigeon.x0 + (p.pigeon.x1 - p.pigeon.x0) * 0.4)) < 24 && y > p.pigeon.y - 44) return 'pigeon';
  return null;
}
/** Enamel, each with a voice of its own: a lamp, hooves, an arm, a coupling, a whistle, a bell. */
function poke(type: string, color: string, x: number, y: number, a: Answer) {
  const low = color === 'b' ? 0.8 : 1;
  a.tone(1900 * low, 0.05, 0.12, 'triangle', 900);
  if (type === 'p') a.tone(880 * low, 0.3, 0.1, 'sine');
  if (type === 'n') { a.fly(x + a.cell * 0.12, y - a.cell * 0.4, 5, ['#aeb4be', '#d9d6cb'], 'puff', 60); a.tone(520 * low, 0.07, 0.14, 'square', 240); }
  if (type === 'b') { a.tone(240 * low, 0.14, 0.16, 'square', 150); a.tone(620, 0.25, 0.06, 'triangle', 540); }
  if (type === 'r') { a.tone(130 * low, 0.18, 0.24, 'square', 70); a.neighbours(); }
  if (type === 'q') { a.tone(784 * low, 0.5, 0.11, 'triangle', 800); a.tone(988 * low, 0.5, 0.09, 'triangle', 1000); a.fly(x, y - a.cell * 0.5, 4, ['#aeb4be', '#e4e0d0'], 'puff', 70); }
  if (type === 'k') { a.tone(659 * low, 1.1, 0.16, 'sine'); a.tone(1318 * low, 0.8, 0.05, 'sine'); a.neighbours(); }
}
