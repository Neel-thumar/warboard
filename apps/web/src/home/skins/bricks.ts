/** The Brick Rebellion: a studded base plate on the rug of a child's room, late in the afternoon. It comes in as a wall that builds itself. */
import type { Color } from '@chess/core';
import { blend, count, drawBricks, knob, plastic, type Plastic, type Shift } from '../../worlds/bricks/draw';
import { BOARD, TONES } from '../../worlds/bricks/parts';
import { pliesOf } from '../plan';
import { chance, clamp, each, mix, type G, type Layout, type Mess, type Skin } from './types';
import './bricks.css';

const CREAM = plastic('#efe7d4'), SAND = plastic('#d8c49c'), SAGE = plastic('#7d9c94'), SLATE = plastic('#46546f', true), OCHRE = plastic('#dba93f'), RED = plastic('#b04a38'), CHAR = plastic('#2f323b', true), WHITE = plastic('#f7f3ea');
const [FIRST, LAST] = pliesOf('bricks');
const FONT = "'Rubik Variable', sans-serif", INK = '#2d2620';
/** The rim of the base plate, in squares: two rows of knobs. Five knobs to a square. */
const RIM = 0.4, PITCH = 0.2;
const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const smooth = (t: number) => t * t * (3 - 2 * t);
const since = (mess: Mess, name: string) => mess.own[`${name}Age`] ?? 99;

// ------------------------------------------------------------------ one toy brick, seen from above and in front
/** How much of the depth and of the height one sees. */
const DEEP = 0.56, HIGH = 0.83;
/** nx, nz: knobs across and deep; `plates`: 3 for a brick, 1 for a plate; u: pixels from knob to knob. x, y: the middle of its underside. */
type Block = { x: number; y: number; nx: number; nz: number; plates: number; m: Plastic; turn?: number; round?: boolean; bare?: boolean };
function block(g: G, b: Block, u: number) {
  const h = b.plates * 0.4 * u * HIGH, c = Math.cos(b.turn ?? 0), s = Math.sin(b.turn ?? 0), m = b.m, hair = Math.max(0.8, u * 0.055);
  const at = (p: number, q: number): [number, number] => [b.x + (p * c - q * s) * u, b.y + (p * s + q * c) * u * DEEP];
  g.lineJoin = 'round'; g.lineWidth = hair; g.strokeStyle = m.joint;
  if (b.round) {
    const r = (b.nx * u) / 2, p = new Path2D(); p.ellipse(b.x, b.y, r, r * DEEP, 0, 0, Math.PI); p.lineTo(b.x - r, b.y - h); p.ellipse(b.x, b.y - h, r, r * DEEP, 0, Math.PI, Math.PI * 2); p.closePath();
    g.fillStyle = blend(m.base, m.shade, 0.5); g.fill(p); g.stroke(p); g.fillStyle = blend(m.base, m.light, 0.3); g.beginPath(); g.ellipse(b.x, b.y - h, r, r * DEEP, 0, 0, 7); g.fill(); g.stroke();
  } else {
    const k: [number, number][] = [[-b.nx / 2, -b.nz / 2], [b.nx / 2, -b.nz / 2], [b.nx / 2, b.nz / 2], [-b.nx / 2, b.nz / 2]], p = k.map(([a, z]) => at(a, z));
    for (let i = 0; i < 4; i++) {
      const a = p[i]!, e = p[(i + 1) % 4]!;
      if (e[0] >= a[0] - 0.01) continue; // This side looks away.
      const lit = (e[1] - a[1]) / (a[0] - e[0]); // Sides that look to the left are in the light.
      g.fillStyle = lit < -0.15 ? blend(m.base, m.shade, 0.9) : lit > 0.15 ? m.base : blend(m.base, m.shade, 0.32);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(e[0], e[1]); g.lineTo(e[0], e[1] - h); g.lineTo(a[0], a[1] - h); g.closePath(); g.fill(); g.stroke();
    }
    g.fillStyle = blend(m.base, m.light, 0.4); g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y - h) : g.moveTo(x, y - h))); g.closePath(); g.fill(); g.stroke();
  }
  if (b.bare) return;
  const spots: [number, number][] = [];
  for (let i = 0; i < b.nx; i++) for (let j = 0; j < b.nz; j++) spots.push(at(i - (b.nx - 1) / 2, j - (b.nz - 1) / 2));
  spots.sort((p, q) => p[1] - q[1]);
  for (const [x, y] of spots) knob(g, m, x, y - h, u * 0.3, u * 0.17, DEEP);
}
/** The sun stands low on the left: shadows fall to the right and a little down. */
function shadow(g: G, b: Block, u: number, up = 0) {
  const h = (b.plates * 0.4 * u + up) * 0.75, c = Math.cos(b.turn ?? 0), s = Math.sin(b.turn ?? 0), pts: [number, number][] = [];
  const n = b.round ? 14 : 4;
  for (let i = 0; i < n; i++) {
    const t = b.round ? (i / n) * Math.PI * 2 : Math.PI / 4 + (i * Math.PI) / 2, p = b.round ? (Math.cos(t) * b.nx) / 2 : (Math.sign(Math.cos(t)) * b.nx) / 2, q = b.round ? (Math.sin(t) * b.nx) / 2 : (Math.sign(Math.sin(t)) * b.nz) / 2;
    const x = b.x + (p * c - q * s) * u, y = b.y + (p * s + q * c) * u * DEEP;
    pts.push([x + up * 0.75, y + up * 0.2], [x + h, y + h * 0.27]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: typeof pts) => { const o: typeof pts = []; for (const p of list) { while (o.length > 1 && (o.at(-1)![0] - o.at(-2)![0]) * (p[1] - o.at(-2)![1]) - (o.at(-1)![1] - o.at(-2)![1]) * (p[0] - o.at(-2)![0]) <= 0) o.pop(); o.push(p); } return o; };
  g.fillStyle = 'rgba(74,50,30,.26)'; g.beginPath(); for (const p of [...half(pts), ...half([...pts].reverse())]) g.lineTo(...p); g.closePath(); g.fill();
}

/** The typeface has come. Asking `document.fonts.check` in every frame costs more than all the bricks. */
let lettered = false;
void document.fonts.load(`800 20px ${FONT}`).then(() => { lettered = true; }, () => {});

/** What does not move is painted once, and again when `key` changes. The box is in pixels of the stage. */
const pictures = new Map<string, { key: string; c: HTMLCanvasElement }>();
function still(g: G, name: string, key: string, x: number, y: number, w: number, h: number, paint: (g: G) => void) {
  const ratio = g.getTransform().a, full = `${key}|${ratio}|${x}|${y}|${w}|${h}`, x0 = Math.floor(x * ratio) / ratio, y0 = Math.floor(y * ratio) / ratio;
  let p = pictures.get(name);
  if (!p) pictures.set(name, (p = { key: '', c: document.createElement('canvas') }));
  if (p.key !== full) {
    p.key = full; p.c.width = Math.ceil(w * ratio) + 1; p.c.height = Math.ceil(h * ratio) + 1;
    const q = p.c.getContext('2d')!; q.scale(ratio, ratio); q.translate(-x0, -y0); paint(q);
  }
  g.drawImage(p.c, x0, y0, p.c.width / ratio, p.c.height / ratio);
}

// ------------------------------------------------------------------ what lies about
type Things = {
  /** The booklet. */
  book: { x: number; y: number; w: number; h: number } | null;
  /** The gate somebody is building; x, y: the middle of its foot. */
  gate: { x: number; y: number; u: number } | null;
  loose: { u: number; from: number; to: number; y0: number; y1: number };
};
let made: { key: string; things: Things } | null = null;
function things(l: Layout): Things {
  const { w, h, x, y, cell, wide } = l, key = [w, h, x, y, cell].join();
  if (made?.key === key) return made.things;
  let out: Things;
  if (wide) {
    const from = x + cell * 8.42, room = w - from, u = Math.min(room / 9.2, cell * 0.34), bw = Math.min(room * 0.8, cell * 2.1), mid = from + room / 2;
    out = {
      book: room > 80 ? { x: mid - bw / 2, y: y + cell * 0.1, w: bw, h: bw * 1.36 } : null,
      gate: room > 80 && h > 480 ? { x: mid + u * 0.35, y: Math.min(h - u * 2.4, y + cell * 7.9), u } : null,
      loose: { u: clamp(h * 0.024, 12, 24), from: w * 0.04, to: x - cell * 1.1, y0: h - clamp(h * 0.075, 34, 84), y1: h - 14 },
    };
  } else {
    // On a phone everything lies under the button, if anything is free there.
    const low = y + cell * 8.4 + 212, free = h - low, big = free > 104, u = big ? Math.min(13, free / 11) : 10, bh = Math.min(free - 24, 150);
    out = {
      book: big ? { x: 20, y: low + (free - bh) / 2, w: bh / 1.36, h: bh } : null,
      gate: big ? { x: w - 20 - u * 4, y: h - Math.max(20, free * 0.14), u } : null,
      loose: { u, from: big ? 24 + bh / 1.36 + 24 : 26, to: big ? w - 20 - u * 8.6 : w - 26, y0: h - (big ? free * 0.5 : Math.min(34, free * 0.6)), y1: h - (big ? 24 : 12) },
    };
  }
  made = { key, things: out };
  return out;
}
type Shape = Omit<Block, 'x' | 'y' | 'turn'>;
const LOOSE: Shape[] = [
  { nx: 2, nz: 2, plates: 3, m: CREAM }, { nx: 4, nz: 2, plates: 1, m: SLATE }, { nx: 1, nz: 1, plates: 1, m: OCHRE, round: true }, { nx: 3, nz: 2, plates: 3, m: SAGE },
  { nx: 2, nz: 1, plates: 3, m: RED }, { nx: 2, nz: 2, plates: 1, m: SAND }, { nx: 4, nz: 1, plates: 3, m: CHAR }, { nx: 1, nz: 1, plates: 1, m: WHITE, round: true },
];
/** How many there is room for. */
const many = (t: Things) => clamp(Math.floor((t.loose.to - t.loose.from) / (t.loose.u * 4.7)), 2, LOOSE.length);
/** Where brick i lies after it was flicked n times. */
function lies(t: Things, i: number, n: number) {
  const r = chance(i * 37 + n * 101 + 5), { from, to, y0, y1 } = t.loose, step = (to - from) / many(t);
  r();
  return { x: from + step * (i + 0.5 + (r() - 0.5) * 0.34), y: mix(y0, y1, (i % 2 ? 0.72 : 0.1) + r() * 0.28), turn: (r() - 0.5) * 1.5 };
}
/** Where it is now: in the air for the first part after a flick. */
function flicked(t: Things, i: number, mess: Mess, time: number) {
  const n = mess.own[`loose${i}`] ?? 0, a = lies(t, i, n), k = clamp(since(mess, `loose${i}`) / 0.72), u = t.loose.u;
  if (k < 1) { const b = lies(t, i, n - 1), bounce = k > 0.72 ? Math.sin(((k - 0.72) / 0.28) * Math.PI) * 0.8 : 0, go = Math.min(1, k / 0.72); return { x: mix(b.x, a.x, go), y: mix(b.y, a.y, go), turn: mix(b.turn, a.turn + Math.PI * 2 * (i % 2 ? 1 : -1), 1 - (1 - go) ** 2), up: (Math.sin(go * Math.PI) * 6.5 + bounce) * u }; }
  // Now and then one of them moves when it thinks that nobody looks.
  const turn = Math.floor(time / 6), part = (time % 6) / 0.45, me = turn > 0 && part < 1 && turn % many(t) === i;
  return { ...a, up: me ? Math.sin(part * Math.PI) * u * 0.8 : 0 };
}

/** The gate, brick by brick from below. x: knobs from its middle; y: plates from the ground. */
type Course = Shape & { x: number; y: number };
const c = (x: number, y: number, nx: number, m: Plastic, plates = 3): Course => ({ x, y, nx, nz: 2, plates, m });
const GATE: Course[] = [
  c(-2, 0, 2, SAND), c(2, 0, 2, CREAM), c(-2, 3, 2, CREAM), c(2, 3, 2, SAND), c(-2, 6, 2, SAND), c(2, 6, 2, CREAM), c(0, 9, 6, SLATE, 1),
  c(-1.5, 10, 3, CREAM), c(1.5, 10, 3, SAND), c(-2, 13, 2, SAND), c(1, 13, 4, CREAM), c(0, 16, 6, SAGE, 1), c(-2.5, 17, 1, CREAM), c(0, 17, 1, RED), c(2.5, 17, 1, CREAM),
];
const FALLEN = 1.5, AGAIN = 0.1;
/** A brick of the gate. While it lies in pieces every brick has a place on the floor, and goes back in the order in which it was built. */
function gate(g: G, t: Things, mess: Mess, ply: number) {
  const o = t.gate!, { u } = o, age = since(mess, 'gate'), built = 7 + clamp((ply - FIRST) / (LAST - FIRST - 0.4)) * (GATE.length - 7);
  const plate: Block = { x: o.x, y: o.y, nx: 8, nz: 4, plates: 1, m: SAGE };
  const all = GATE.map((q, i) => {
    const r = chance(i * 53 + 7), home = { x: o.x + q.x * u, y: o.y - (0.4 + q.y * 0.4) * u * HIGH, up: 0, turn: 0 }, show = clamp((built - i) * 3);
    if (show <= 0) return null;
    if (show < 1) home.y -= (1 - show * show) * u * 5;
    r();
    const floor = { x: o.x + (r() - 0.5) * u * 7.4, y: o.y + (r() * 2.6 - 0.9) * u, turn: (r() - 0.5) * 2.4 }, back = clamp((age - FALLEN - i * AGAIN) / 0.32), drop = clamp((age - (GATE.length - i) * 0.018) / 0.5);
    if (back >= 1 || drop <= 0) return { q, i, ...home, still: true, whole: show >= 1 };
    if (back > 0) { const k = smooth(back); return { q, i, x: mix(floor.x, home.x, k), y: mix(floor.y, home.y, k) - Math.sin(k * Math.PI) * u * 2, turn: floor.turn * (1 - k), up: 0, still: false, whole: true }; }
    return { q, i, x: mix(home.x, floor.x, drop), y: mix(home.y, floor.y, drop * drop) - Math.sin(drop * Math.PI) * u * 1.6, turn: floor.turn * drop, up: 0, still: false, whole: true };
  }).filter((b) => !!b);
  const quiet = all.every((b) => b.still), draw = (g: G) => {
  shadow(g, plate, u);
  if (quiet) shadow(g, { x: o.x, y: o.y, nx: 6, nz: 2, plates: 17, m: SAND }, u);
  block(g, plate, u);
  // What stands is painted from below, what lies about after it, from the back to the front.
  all.sort((a, b) => Number(b.still) - Number(a.still) || (a.still ? a.i - b.i : a.y - b.y));
  for (const b of all) block(g, { ...b.q, x: b.x, y: b.y, turn: b.turn }, u);
  };
  if (quiet && all.every((b) => b.whole)) still(g, 'gate', String(all.length), o.x - u * 5, o.y - u * 10, u * 14, u * 14, draw); else draw(g);
}

const PAGES = ['p', 'n', 'r', 'b', 'q', 'k'] as const;
/** A page of the instructions: a number, the piece as far as it is, and the brick that comes next. */
function page(g: G, x: number, y: number, w: number, h: number, n: number) {
  const type = PAGES[(((Math.floor(n / 3) % 6) + 6) % 6)]!, color: Color = Math.floor(n / 18) % 2 ? 'b' : 'w', all = count(type), step = n % 3, upto = Math.round(all * [0.34, 0.67, 1][step]!), s = (w * 0.92) / 100;
  g.fillStyle = '#fbf8ef'; g.fillRect(x, y, w, h); g.fillStyle = '#d3dedb'; g.fillRect(x + w * 0.05, y + w * 0.05, w * 0.9, h - w * 0.1);
  g.fillStyle = INK; g.font = `800 ${w * 0.25}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(String(step + 1), x + w * 0.1, y + w * 0.28);
  g.save(); g.translate(x + w * 0.04, y + h - w * 1.02); g.scale(s, s);
  drawBricks(g, type, color, (i) => (i < upto ? { x: 0, y: step < 2 && i === upto - 1 ? -9 : 0 } : null));
  g.restore();
  // How far one has come, along the foot of the page.
  for (let i = 0; i < 3; i++) { g.fillStyle = i <= step ? '#a63a29' : '#fbf8ef'; g.fillRect(x + w * (0.6 + i * 0.11), y + w * 0.12, w * 0.08, w * 0.08); }
}
function booklet(g: G, t: Things, mess: Mess, n: number) {
  const { x, y, w, h } = t.book!, k = clamp(since(mess, 'book') / 0.5);
  g.fillStyle = 'rgba(74,50,30,.26)'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + 7, y + h + 5); g.lineTo(x + w + 7, y + h + 5); g.lineTo(x + w + 7, y + 6); g.lineTo(x + w, y); g.fill();
  g.fillStyle = '#c9bfa8'; g.fillRect(x + 2, y + 2, w, h); g.fillStyle = '#efe8d8'; g.fillRect(x + 1, y + 1, w, h);
  page(g, x, y, w, h, n);
  if (k < 1) {
    // The page before is turned over the spine at the left.
    const f = Math.cos(smooth(k) * Math.PI);
    if (f > 0) { g.save(); g.translate(x, 0); g.transform(f, -0.14 * (1 - f), 0, 1, 0, 0); g.translate(-x, 0); page(g, x, y, w, h, n - 1); g.restore(); }
  }
  g.fillStyle = '#8b949a'; for (const q of [0.3, 0.7]) g.fillRect(x + 1, y + h * q - w * 0.05, 2, w * 0.1);
  g.strokeStyle = 'rgba(74,50,30,.35)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

// ------------------------------------------------------------------ the wall that brings it in
type Stone = { x0: number; x1: number; row: number; late: number; look: number };
const LOOKS = [CREAM, SAND, SAGE, SLATE, OCHRE, RED, WHITE], OFTEN = [0, 1, 0, 2, 1, 0, 3, 1, 2, 6, 4, 0, 1, 5, 2, 1];
/** Courses until a brick lies flat again, and over which others are still in the air. */
const STAND = 2, SINK = 1, AIR = 1.5;
let wallOf: { key: string; ch: number; pitch: number; rows: Stone[][] } | null = null;
function wall(l: Layout) {
  const key = [l.w, l.h, l.wide].join();
  if (wallOf?.key === key) return wallOf;
  const ch = Math.round(l.wide ? clamp(l.h * 0.052, 26, 46) : 25), pitch = ch / 1.2, rows: Stone[][] = [];
  for (let row = -1; row < l.h / ch + 9; row++) {
    const r = chance(row * 17 + 60), list: Stone[] = [];
    r(); r();
    let at = -Math.floor(r() * 4) - (row % 2 ? 1 : 2);
    while (at * pitch < l.w) { const n = r() < 0.55 ? 4 : r() < 0.5 ? 3 : 2; list.push({ x0: at * pitch, x1: (at + n) * pitch, row, late: (r() - 0.5) * 0.62, look: OFTEN[Math.floor(r() * OFTEN.length)]! }); at += n; }
    rows.push(list);
  }
  return (wallOf = { key, ch, pitch, rows });
}
/** Courses that the border has gone past a brick: below 0 it is still in the air. */
const gone = (s: Stone, ch: number, line: (x: number) => number) => ((s.row + 0.5) * ch - line((s.x0 + s.x1) / 2)) / ch + s.late;
/** How high above its place it still is. */
const falls = (u: number, ch: number) => (u < 0 ? (1 - clamp((u + AIR) / AIR) ** 2) * ch * 2 : 0);
const faces = new Map<string, HTMLCanvasElement>();
/** A brick of the wall from the front, with its knobs, painted once. */
function face(n: number, look: number, ch: number, pitch: number, ratio: number) {
  const key = [n, look, ch, ratio].join();
  let k = faces.get(key);
  if (!k) {
    if (faces.size > 60) faces.clear();
    const w = n * pitch, top = Math.ceil(ch * 0.2), m = LOOKS[look]!;
    k = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * ratio), height: Math.ceil((ch + top) * ratio) });
    const g = k.getContext('2d')!; g.scale(ratio, ratio);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * pitch, r = pitch * 0.3;
      g.fillStyle = m.joint; g.fillRect(x - r - 1, 0, r * 2 + 2, top); g.fillStyle = m.base; g.fillRect(x - r, 1, r * 2, top); g.fillStyle = m.light; g.fillRect(x - r, 1, r * 2, 1.4); g.fillStyle = m.shade; g.fillRect(x + r * 0.55, 2.4, r * 0.45, top);
    }
    g.fillStyle = m.joint; g.fillRect(0, top, w, ch); g.fillStyle = m.base; g.fillRect(0.7, top + 0.7, w - 1.4, ch - 1.4);
    g.fillStyle = m.light; g.fillRect(0.7, top + 0.7, w - 1.4, 2); g.fillRect(0.7, top + 0.7, 1.8, ch - 1.4); g.fillStyle = m.shade; g.fillRect(0.7, top + ch - 3.6, w - 1.4, 2.9); g.fillRect(w - 2.6, top + 2.7, 1.9, ch - 4);
    faces.set(key, k);
  }
  return k;
}

// ------------------------------------------------------------------ knobs on the rim
/** The place on the rim under this point, counted in knobs from its corner. */
function spot(l: Layout, x: number, y: number) {
  const n = 40 + 4, i = Math.floor((x - l.x) / (l.cell * PITCH)) + 2, j = Math.floor((y - l.y) / (l.cell * PITCH)) + 2;
  if (i < 0 || j < 0 || i >= n || j >= n || (i > 1 && j > 1 && i < n - 2 && j < n - 2) || tile(i, j)) return null;
  return { i, j };
}
/** Smooth tiles with the letters and numbers lie on the left and the lower rim. */
const tile = (i: number, j: number) => (i < 2 && j > 1 && j < 42 && ((j - 2) % 5 === 1 || (j - 2) % 5 === 2 || (j - 2) % 5 === 3)) || (j > 41 && i > 1 && i < 42 && ((i - 2) % 5 === 1 || (i - 2) % 5 === 2 || (i - 2) % 5 === 3));
const CAPS = [RED, OCHRE, CREAM, SLATE, SAND];

/** Bricks that stay on a square: three small ones, from a piece of this colour. k: how far they have come from the middle. */
function rest(g: G, seed: number, color: Color, k: number) {
  const r = chance(seed * 3 + 1), t = TONES[color], dark = color === 'b';
  r();
  const lot: Shape[] = [{ nx: 2, nz: 1, plates: 3, m: plastic(t[0], dark) }, { nx: 1, nz: 1, plates: 1, m: plastic(t[2], dark), round: true }, { nx: 2, nz: 2, plates: 1, m: plastic(t[1], dark) }];
  const spots = [[22, 34], [78, 40], [74, 86], [24, 84]] as const, from = Math.floor(r() * 4);
  const placed = lot.map((q, i) => { const [x, y] = spots[(from + i) % 4]!; return { ...q, x: mix(50, x + (r() - 0.5) * 8, k), y: mix(50, y + (r() - 0.5) * 8, k * k) - Math.sin(k * Math.PI) * (34 + i * 10), turn: (r() - 0.5) * 1.8 + (1 - k) * (i % 2 ? 5 : -5) }; }).sort((a, b) => a.y - b.y);
  if (k >= 1) for (const b of placed) shadow(g, b, 12);
  for (const b of placed) block(g, b, 12);
}

let ready: { l: Layout; c: HTMLCanvasElement } | null = null;
/** The floor, the rug and the base plate, in steps of a few milliseconds. */
function* room(g: G, l: Layout): Generator<void, void> {
  const { w, h, x, y, cell } = l, r = chance(19), size = cell * 8;
  // Boards of pale wood.
  const wide = l.wide ? clamp(h * 0.115, 60, 120) : 58;
  for (let j = 0; j * wide < h; j++) for (let at = -r() * 500; at < w;) {
    const long = 420 + r() * 520, top = j * wide, tone = blend('#dcc39a', r() < 0.5 ? '#d0b283' : '#e4cfab', r() * 0.6);
    g.fillStyle = tone; g.fillRect(at, top, long, wide);
    g.save(); g.beginPath(); g.rect(at, top, long, wide); g.clip(); g.lineWidth = 1;
    const knot = at + long * (0.2 + r() * 0.6), ky = top + wide * (0.3 + r() * 0.4), has = r() < 0.4;
    for (let i = 1; i < 9; i++) {
      const v = top + (i / 9) * wide + r() * 3, sway = r() * 6; g.strokeStyle = `rgba(140,98,56,${0.09 + r() * 0.13})`; g.beginPath(); g.moveTo(at, v);
      for (let k = 1; k <= 14; k++) { const px = at + (k / 14) * long, near = has ? Math.exp(-(((px - knot) / 46) ** 2)) * 9 * Math.sign(v - ky) : 0; g.lineTo(px, v + Math.sin(k * 0.5 + sway) * 1.6 + near); }
      g.stroke();
    }
    if (has) { g.fillStyle = 'rgba(140,92,50,.34)'; g.beginPath(); g.ellipse(knot, ky, 7, 3.4, 0, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = 'rgba(92,60,32,.42)'; g.fillRect(at, top, 1.3, wide); g.fillRect(at, top + wide - 1.3, long, 1.3); g.fillStyle = 'rgba(255,248,226,.4)'; g.fillRect(at, top, long, 1);
    at += long;
    yield;
  }
  // A round rug, plaited in rings.
  const cx = x + size / 2, cy = y + size / 2, R = l.wide ? Math.min(cell * 6.15, h * 0.62) : cell * 5.7, rings = 22;
  g.fillStyle = 'rgba(74,50,30,.24)'; g.beginPath(); g.arc(cx + 5, cy + 6, R, 0, 7); g.fill();
  for (let i = 0; i < rings; i++) {
    const q = R * (1 - i / rings / 1.6), band = i < 2 ? '#8fa39b' : i < 6 ? '#dcd8c6' : i < 8 ? '#c08f7c' : i < 13 ? '#dcd8c6' : '#a9b8b0';
    g.fillStyle = band; g.beginPath(); g.arc(cx, cy, q, 0, 7); g.fill(); g.strokeStyle = 'rgba(70,62,48,.15)'; g.lineWidth = 1; g.stroke();
    const n = Math.round(q / 1.7), step = R / rings / 1.6; g.beginPath();
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + i; g.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); g.lineTo(cx + Math.cos(a + 0.022) * (q - step), cy + Math.sin(a + 0.022) * (q - step)); }
    g.strokeStyle = 'rgba(70,62,48,.09)'; g.stroke();
    yield;
  }
  // The last sun comes through a window with six panes and lies far across the floor.
  g.save(); g.transform(1, 0.1, -0.66, 1, w * (l.wide ? 0.3 : 0.32), l.wide ? h * 0.02 : h * 0.4); g.fillStyle = 'rgba(255,243,206,.66)';
  const pw = l.wide ? w * 0.125 : w * 0.24, ph = h * (l.wide ? 0.27 : 0.17), bar = l.wide ? 13 : 8;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.fillRect(i * (pw + bar) + (i > 1 ? bar * 1.6 : 0), j * (ph + bar), pw, ph);
  g.restore();
  // The base plate.
  const m = RIM * cell, o = x - m, p = y - m, s = size + m * 2, thick = Math.max(3, cell * 0.085), u = cell * PITCH;
  g.fillStyle = 'rgba(66,44,26,.3)'; g.beginPath(); g.moveTo(o, p + s); g.lineTo(o + thick * 3.2, p + s + thick * 2.6); g.lineTo(o + s + thick * 3.2, p + s + thick * 2.6); g.lineTo(o + s + thick * 3.2, p + thick * 2); g.lineTo(o + s, p); g.fill();
  g.fillStyle = blend(BOARD.rim, '#3a2415', 0.48); g.beginPath(); g.roundRect(o, p, s, s + thick, cell * 0.1); g.fill();
  g.fillStyle = BOARD.rim; g.beginPath(); g.roundRect(o, p, s, s, cell * 0.1); g.fill();
  g.strokeStyle = blend(BOARD.rim, '#ffffff', 0.4); g.lineWidth = 1.4; g.beginPath(); g.moveTo(o + 1, p + s - cell * 0.1); g.lineTo(o + 1, p + cell * 0.1); g.quadraticCurveTo(o + 1, p + 1, o + cell * 0.1, p + 1); g.lineTo(o + s - cell * 0.1, p + 1); g.stroke();
  each((i, j, dark) => { g.fillStyle = dark ? BOARD.dark : BOARD.light; g.fillRect(x + i * cell, y + j * cell, cell, cell); });
  // Squares are plates of their own: a fine joint between them.
  g.strokeStyle = 'rgba(52,44,34,.34)'; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= 8; i++) { g.moveTo(x + i * cell, y); g.lineTo(x + i * cell, y + size); g.moveTo(x, y + i * cell); g.lineTo(x + size, y + i * cell); } g.stroke();
  // One knob for each colour, printed again and again.
  const ratio = g.getTransform().a, px = Math.ceil(u * ratio);
  const stamp = (base: string, strong: number) => {
    const k = Object.assign(document.createElement('canvas'), { width: px, height: px }), q = k.getContext('2d')!, a = u * 0.3, mid = u / 2;
    q.scale(px / u, px / u);
    q.fillStyle = blend(base, '#3c2c1c', 0.34 * strong); q.beginPath(); q.arc(mid + u * 0.07, mid + u * 0.09, a, 0, 7); q.fill();
    q.fillStyle = blend(base, '#ffffff', 0.42 * strong); q.beginPath(); q.arc(mid, mid, a, 0, 7); q.fill();
    q.fillStyle = blend(base, '#ffffff', 0.12 * strong); q.beginPath(); q.arc(mid + u * 0.025, mid + u * 0.035, a * 0.9, 0, 7); q.fill();
    return k;
  };
  const light = stamp(BOARD.light, 0.62), dark = stamp(BOARD.dark, 0.62), rim = stamp(BOARD.rim, 1);
  for (let i = 0; i < 44; i++) { if (i % 6 === 5) yield; for (let j = 0; j < 44; j++) {
    const on = i > 1 && j > 1 && i < 42 && j < 42;
    if (!on && tile(i, j)) continue;
    const fx = Math.floor((i - 2) / 5), fy = Math.floor((j - 2) / 5);
    g.drawImage(on ? ((fx + fy) % 2 ? dark : light) : rim, x + (i - 2) * u, y + (j - 2) * u, u, u);
  } }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${Math.max(9, cell * 0.215)}px ${FONT}`;
  for (let i = 0; i < 8; i++) for (const [ax, ay, tw, th, text] of [[x + (i * 5 + 1) * u, y + size + u * 0.1, u * 3, u * 1.8, 'abcdefgh'[l.flipped ? 7 - i : i]!], [x - u * 1.9, y + (i * 5 + 1) * u, u * 1.8, u * 3, String(l.flipped ? i + 1 : 8 - i)]] as const) {
    g.fillStyle = blend(BOARD.rim, '#3a2415', 0.45); g.fillRect(ax + 1, ay + 1.4, tw, th); g.fillStyle = '#e9dfc6'; g.fillRect(ax, ay, tw, th); g.fillStyle = INK; g.fillText(text, ax + tw / 2, ay + th / 2 + 0.6);
  }
}

export const bricks: Skin = {
  id: 'bricks', mark: 'rgba(63,58,48,.6)', last: 'rgba(222,170,66,.42)', shadow: 'rgba(48,38,28,.3)', lively: true, faces: 4,
  *prepare(l, dpr) {
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(l.w * dpr), height: Math.round(l.h * dpr) }), g = c.getContext('2d', { alpha: false })!;
    g.scale(c.width / l.w, c.height / l.h);
    yield* room(g, l);
    ready = { l, c };
  },
  ground(g, l) {
    if (ready?.l === l) g.drawImage(ready.c, 0, 0, l.w, l.h); else for (const _ of room(g, l)) { /* all at once */ }
    if (ready) { ready.c.width = 0; ready = null; }
  },
  piece(g, type, color, act, hurt) {
    // After every touch one ring is put back in another colour: there are always a few wrong ones in the box.
    const odd = hurt ? ODD[color][hurt - 1]!.base : '', n = count(type), ring = (i: number, tone: number) => (odd && tone === 2 && i < n ? { color: odd } : {});
    g.save(); g.translate(0, 2);
    if (act <= 0 || act >= 1) drawBricks(g, type, color, (i, q) => ({ x: 0, y: 0, ...ring(i, q.tone) }));
    else {
      // It jumps apart, every brick for itself, hangs there, and clicks together from below.
      const open = outBack(clamp(act / 0.24)), top = TOP[type];
      drawBricks(g, type, color, (i, q): Shift => {
        const level = q.y / top, shut = clamp((act - 0.42 - level * 0.4) / 0.13), k = open * (1 - shut * shut), side = Math.sin(i * 2.4);
        return { x: k * level * side * 7, y: -k * level * 30, turn: k * level * side * 0.22, ...ring(i, q.tone) };
      });
    }
    g.restore();
  },
  trace(g, seed, color) { rest(g, seed, color, 1); },
  burst(g, type, color, k, seed) {
    const top = TOP[type];
    // The highest go first. Three small ones stay on the square, the others leave it.
    rest(g, seed, color, clamp(k * 1.25));
    g.save(); g.translate(0, 2);
    drawBricks(g, type, color, (i, q): Shift => {
      const u = clamp((k - (1 - q.y / top) * 0.16) / 0.8), side = Math.sin(i * 2.4 + seed) || 0.5, far = 95 + ((i * 37) % 70);
      return u >= 1 ? null : { x: side * far * u, y: -(120 + q.y * 5) * u + 210 * u * u, turn: side * 5 * u, size: 1 - clamp((u - 0.8) / 0.2) };
    });
    g.restore();
  },
  life(g, l, t, mess, ply) {
    const o = things(l), u = l.cell * PITCH;
    for (const key in mess.own) {
      const m = /^cap(\d+)_(\d+)$/.exec(key);
      if (!m || !mess.own[key]) continue;
      const i = Number(m[1]), j = Number(m[2]), age = since(mess, key), drop = age < 0.16 ? (1 - (age / 0.16) ** 2) * u * 3 : 0, a = CAPS[(i * 3 + j) % CAPS.length]!, x = l.x + (i - 1.5) * u, y = l.y + (j - 1.5) * u - drop;
      g.fillStyle = 'rgba(52,34,20,.42)'; g.beginPath(); g.arc(x + u * 0.12 + drop * 0.4, y + u * 0.16 + drop, u * 0.5, 0, 7); g.fill();
      g.fillStyle = a.joint; g.beginPath(); g.arc(x, y, u * 0.52, 0, 7); g.fill(); g.fillStyle = a.base; g.beginPath(); g.arc(x, y, u * 0.44, 0, 7); g.fill(); g.fillStyle = a.shade; g.beginPath(); g.arc(x + u * 0.05, y + u * 0.06, u * 0.27, 0, 7); g.fill(); g.fillStyle = blend(a.base, a.light, 0.6); g.beginPath(); g.arc(x, y, u * 0.25, 0, 7); g.fill();
    }
    if (o.book) { const b = o.book, n = (mess.own.book ?? 0) + Math.floor(clamp(ply - FIRST, 0, LAST - FIRST) + 0.35), draw = (q: G) => booklet(q, o, mess, n); if (since(mess, 'book') < 0.5) draw(g); else still(g, 'book', `${n}${lettered}`, b.x - 2, b.y - 2, b.w + 14, b.h + 12, draw); }
    const lot = LOOSE.slice(0, many(o)).map((q, i) => ({ q, i, p: flicked(o, i, mess, t) }));
    for (const { q, p } of lot) if (p.up) shadow(g, { ...q, x: p.x, y: p.y, turn: p.turn }, o.loose.u, p.up);
    if (o.gate) gate(g, o, mess, ply);
    lot.sort((a, b) => a.p.y - b.p.y);
    const v = o.loose.u;
    for (const { q, p, i } of lot) {
      const b = { ...q, x: p.x, y: p.y - p.up, turn: p.turn };
      if (p.up) block(g, b, v); else still(g, `loose${i}`, `${p.turn}`, p.x - v * 3, p.y - v * 3, v * 7, v * 5, (s) => { shadow(s, b, v); block(s, b, v); });
    }
  },
  edge: () => [[0, 0], [1, 0]],
  rim() {},
  steps(l, line, air) {
    // The old words end where the first brick in the air is, or they would be read across it.
    const { ch, pitch, rows } = wall(l), knobs = Math.ceil(ch * 0.2), n = Math.ceil(l.w / pitch), top = new Array<number>(n).fill(l.h + 9);
    for (const list of rows) for (const s of list) { const u = gone(s, ch, line), y = s.row * ch - (air ? knobs + falls(u, ch) : 0); if (u >= (air ? -AIR : 0)) for (let i = Math.max(0, Math.round(s.x0 / pitch)); i < Math.min(n, Math.round(s.x1 / pitch)); i++) top[i] = Math.min(top[i]!, y); }
    return top.flatMap((y, i): [number, number][] => [[i * pitch, y], [Math.min(l.w, (i + 1) * pitch), y]]);
  },
  wall(g, l, line) {
    const { ch, pitch, rows } = wall(l), ratio = g.getTransform().a, knobs = Math.ceil(ch * 0.2);
    // From below: every course hides the knobs of the one under it.
    for (let k = rows.length - 1; k >= 0; k--) for (const s of rows[k]!) {
      const u = gone(s, ch, line);
      if (u < -AIR || u > STAND + SINK) continue;
      const n = Math.round((s.x1 - s.x0) / pitch), pic = face(n, s.look, ch, pitch, ratio), w = s.x1 - s.x0, y = s.row * ch;
      // It falls, clicks, stands for a while, and then goes down into the floor of the new place.
      const grown = clamp((u + AIR) / 0.22), fall = falls(u, ch), high = 1 - smooth(clamp((u - STAND) / SINK)), show = (knobs + ch) * high;
      if (show < 1) continue;
      // It is not blended in: it comes out of nothing at its full sharpness, from its middle.
      g.drawImage(pic, 0, 0, pic.width, pic.height * high, s.x0 + (w / 2) * (1 - grown), y + ch - show - fall + (show / 2) * (1 - grown), w * grown, show * grown);
      if (u >= 0 && u < 0.3) { g.fillStyle = `rgba(255,255,255,${0.55 * (1 - u / 0.3)})`; g.fillRect(s.x0 + 1, y + 1, w - 2, ch - 2); }
    }
  },
  under: (l) => wall(l).ch * (STAND + SINK + 0.85),
  over: (l, x, y) => !!what(l, x, y),
  scenery(l, x, y, a) {
    const own = a.mess.own, hit = what(l, x, y);
    if (!hit) return;
    if (hit === 'gate') { own.gateAge = 0; a.fly(x, y, 6, [SAND.base, CREAM.base, SLATE.base], 'chip', 190, 0.8); }
    else if (hit === 'book') { own.bookAge = 0; own.book = (own.book ?? 0) + 1; }
    else if (typeof hit === 'object') { const key = `cap${hit.i}_${hit.j}`; own[key] = own[key] ? 0 : 1; own[`${key}Age`] = 0; if (!own[key]) a.fly(x, y, 1, [CAPS[(hit.i * 3 + hit.j) % CAPS.length]!.base], 'drop', 260, 1.2); }
    else {
      // The nearest one flies; those beside it get a push.
      const t = things(l), n = many(t); let best = 0, near = 1e9;
      for (let i = 0; i < n; i++) { const p = lies(t, i, own[`loose${i}`] ?? 0), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; best = i; } }
      own[`loose${best}`] = (own[`loose${best}`] ?? 0) + 1; own[`loose${best}Age`] = 0;
    }
  },
  poke(type, color, x, y, a) {
    a.fly(x, y, 3, [TONES[color][0], TONES[color][2], TONES[color][1]], 'chip', 150, 0.7);
    if (type === 'r' || type === 'k') a.neighbours();
  },
};
const ODD: Record<Color, Plastic[]> = { w: [RED, SAGE, SLATE], b: [OCHRE, SAGE, CREAM] };
/** Heights in plates: how early a brick jumps. */
const TOP = { p: 6, r: 11, n: 13, b: 17.4, q: 16, k: 21 } as const;

function what(l: Layout, x: number, y: number) {
  const t = things(l), rim = spot(l, x, y);
  if (rim) return rim;
  const { book: b, gate: o } = t;
  if (b && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return 'book';
  if (o && Math.abs(x - o.x) < o.u * 4 && y < o.y + o.u * 1.2 && y > o.y - o.u * 7.6) return 'gate';
  return y > t.loose.y0 - t.loose.u * 2.4 && x > t.loose.from - 12 && x < t.loose.to + 12 ? 'loose' : null;
}
