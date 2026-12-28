/**
 * One board that wears every world. Everything on it is a function of the scroll position (plan.ts), so scrolling back
 * plays the game backwards; touches lie on top of that. Canvas 2D: no three.js on this page.
 */
import { getTimeline, legalTargets, newGame, restoreGame, type Move, type PieceState, type Square } from '@chess/core';
import type { Motion } from '../worlds/types';
import { nowAt, OPERA, PLIES, STOPS, type Now } from './plan';
import { SKIN } from './skins';
import { paperReady } from './skins/paper';
import { clamp, mix, type Answer, type G, type Layout, type Mess, type Skin } from './skins/types';
import { woodReady } from './skins/wood';

const SKINS: Skin[] = STOPS.map((s) => SKIN[s.id]);
const BREAKFAST = STOPS.findIndex((s) => s.id === 'breakfast'), BRICKS = STOPS.findIndex((s) => s.id === 'bricks'), PAPER = STOPS.findIndex((s) => s.id === 'paper'), INK = STOPS.findIndex((s) => s.id === 'ink');
const story = getTimeline(restoreGame(OPERA.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }) as Move))!);
const start = newGame();
const fileOf = (s: string) => s.charCodeAt(0) - 97, rowOf = (s: string) => 8 - Number(s[1]);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** How the border between two places leans. */
const LEAN = -0.07;

type Bit = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; age: number; life: number; size: number; color: string; kind: 'chip' | 'drop' | 'puff' };
type Touch = { age: number; count: number };
/** What a visitor has done to the places; it outlives a game. */
const mess: Mess = { day: 0, dayGoal: 0, blots: [], ripple: 9, touched: new Map(), own: {} };
let entered = false;

/** Where the next place begins: heights at the left and right side, how far below it the words start, and its outline (for `polygon()`, from right to left). */
export type Border = { left: number; right: number; under: number; steps?: string };

export type StageHost = {
  motion(): Motion | 'off';
  /** The board's place, so that the words can stand beside it. */
  onLayout(l: Layout): void;
  onNow(now: Now, border: Border): void;
  onMove(move: Move): void;
};

export class Stage {
  private readonly g: G;
  private l: Layout = { w: 0, h: 0, x: 0, y: 0, cell: 0, wide: true };
  private dpr = 1;
  private grounds: (HTMLCanvasElement | null)[] = [];
  /** The place whose heavy work is being done bit by bit. */
  private work: { i: number; steps: Generator<void, void>; done: boolean } | null = null;
  private sprites = new Map<string, HTMLCanvasElement>();
  private borders: [number, number][][] = [];
  private goal = 0;
  private screens = 0;
  private now: Now = nowAt(0);
  private raf = 0;
  private before = 0;
  private time = 0;
  private drawn = 0;
  private awake = false;
  private ready = false;
  private dirty = true;
  private bits: Bit[] = [];
  private touches = new Map<string, Touch>();
  private picked: Square | null = null;
  private hovered: string | null = null;
  private lift = new Map<string, number>();
  private born = 0;
  private seenAt = 0;
  private gone = false;
  private later?: ReturnType<typeof setTimeout>;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly host: StageHost) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    const again = (i: number) => { this.grounds[i] = null; this.work = null; for (const k of this.sprites.keys()) if (k[0] === String(i)) this.sprites.delete(k); this.wake(); };
    if (entered) this.born = 9;
    // Letters are painted into the pictures: they are painted again when the typeface is there.
    void Promise.all([woodReady(), document.fonts.load("16px 'Alegreya Variable'").catch(() => {})]).then(() => { if (this.gone) return; this.ready = true; again(0); again(1); this.ahead(); });
    void Promise.all([paperReady(), document.fonts.load("16px 'Sorts Mill Goudy'").catch(() => {})]).then(() => { if (!this.gone) again(PAPER); });
    void document.fonts.load("600 16px 'Rubik Variable'").then(() => { if (!this.gone) again(BRICKS); }, () => {});
  }
  dispose() { this.gone = true; cancelAnimationFrame(this.raf); clearTimeout(this.later); this.free(); }
  private free() { for (const c of [...this.grounds, ...this.sprites.values()]) if (c) c.width = 0; this.grounds = []; this.sprites.clear(); this.work = null; }

  resize(w: number, h: number, ratio: number) {
    if (!w || !h) return;
    // Four full pictures are kept: very large screens get a slightly coarser one.
    const dpr = Math.min(ratio, 2, Math.sqrt(5.5e6 / (w * h)));
    if (w === this.l.w && h === this.l.h && dpr === this.dpr) return;
    const wide = w / h >= 1, head = h < 500 ? 46 : 64;
    let cell: number, x: number, y: number;
    if (wide) {
      cell = Math.min((h - head - Math.max(18, h * 0.05)) / 8.95, (w * 0.56) / 9.2);
      const size = cell * 8, room = w * 0.4;
      x = Math.min(w - size - cell * 1.15, Math.max(room, w * 0.69 - size / 2)); y = head + (h - head - size) / 2 - h * 0.008;
    } else {
      cell = Math.min((w - 20) / 8.92, (h - head - Math.max(258, h * 0.36)) / 8.9);
      x = (w - cell * 8) / 2; y = head + cell * 0.5;
    }
    cell = Math.floor(cell * dpr) / dpr; x = Math.round(x * dpr) / dpr; y = Math.round(y * dpr) / dpr;
    this.free();
    this.dpr = dpr; this.l = { w, h, x, y, cell, wide };
    this.borders = SKINS.map((s) => s.edge(w));
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.host.onLayout(this.l);
    this.wake();
    this.tell();
    this.ahead();
  }
  /** Out of sight, or under another page: nothing is drawn. */
  show(on: boolean) { this.awake = on; if (on) this.wake(); else { cancelAnimationFrame(this.raf); this.raf = 0; } }
  scroll(screens: number, jump = false) {
    this.goal = screens;
    if (jump || this.host.motion() !== 'full') this.screens = screens;
    if (screens > 0.02) this.born = 9;
    if (this.picked && screens > 0.05) this.picked = null;
    this.tell();
    this.wake();
  }
  wake() { this.dirty = true; if (!this.raf && this.awake && !this.gone) { this.before = performance.now(); this.raf = requestAnimationFrame(this.frame); } }

  private border() {
    const { w, h } = this.l, tilt = LEAN * w, room = Math.abs(tilt) + 60, y = mix(h + room, -room, this.now.next);
    return { left: y - tilt / 2, right: y + tilt / 2 };
  }
  private tell() {
    const now = nowAt(this.screens);
    // With less motion a place is there or not, and a move is made or not.
    if (this.host.motion() !== 'full') { now.ply = Math.floor(now.ply + 0.001); if (now.next > 0) { if (now.next >= 0.5) now.at++; now.next = 0; } }
    this.now = now;
    if (this.now.at !== this.seenAt) { this.seenAt = this.now.at; if (this.ready) this.ahead(); }
    const b = this.border(), next = now.next > 0 ? SKINS[now.at + 1] : undefined, l = this.l;
    const line = (x: number) => b.left + (b.right - b.left) * (x / l.w), edge = next && this.borders[now.at + 1]!, thin = edge ? Math.ceil(edge.length / 60) : 1;
    const points = next && (next.steps?.(l, line, true) ?? edge!.filter((_, k) => k % thin === 0 || k === edge!.length - 1).map(([u, dy]) => [u * l.w, line(u * l.w) + dy] as const));
    const steps = points?.reverse().map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join();
    this.host.onNow(now, { ...b, under: next?.under?.(l) ?? 40, ...(steps && { steps }) });
  }

  private frame = (stamp: number) => {
    this.raf = 0;
    const full = this.host.motion() === 'full', dt = Math.min(0.05, (stamp - this.before) / 1000);
    this.before = stamp;
    let busy = false;
    if (this.screens !== this.goal) {
      const d = this.goal - this.screens;
      this.screens = Math.abs(d) < 0.0008 ? this.goal : this.screens + d * (1 - Math.exp(-dt * 11));
      this.tell(); busy = true;
    }
    if (this.ready && this.born < 2) { this.born += dt; busy = true; if (!full) this.born = 9; if (this.born >= 2) entered = true; }
    if (full) this.time += dt;
    for (const k in mess.own) if (k.endsWith('Age') && mess.own[k]! < 60) { mess.own[k]! += dt; if (mess.own[k]! < 4) busy = true; }
    if (mess.ripple < 3) { mess.ripple += dt; busy = true; }
    const day = mix(mess.day, mess.dayGoal, full ? 1 - Math.exp(-dt * 7) : 1);
    if (Math.abs(day - mess.day) > 0.0005) { mess.day = day; busy = true; } else mess.day = mess.dayGoal;
    for (const b of mess.blots) if (b.age < 2.5) { b.age += full ? dt : 9; busy = true; }
    for (const [id, t] of this.touches) { t.age += dt; busy = true; if (t.age > 1.1) this.touches.delete(id); }
    for (const b of this.bits) { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; if (b.kind !== 'puff') b.vy += 1500 * dt; }
    this.bits = this.bits.filter((b) => b.age < b.life); if (this.bits.length) busy = true;
    for (const id of new Set([...this.lift.keys(), ...(this.hovered ? [this.hovered] : [])])) {
      const to = id === this.hovered ? 1 : 0, v = mix(this.lift.get(id) ?? 0, to, full ? 1 - Math.exp(-dt * 18) : 1);
      if (Math.abs(v - to) > 0.01) { this.lift.set(id, v); busy = true; } else if (to) this.lift.set(id, 1); else this.lift.delete(id);
    }
    // Scenery alone moves at half speed: steam and clouds need no more.
    const scenery = full && (this.now.at > 0 || this.now.next > 0);
    if (busy || this.dirty || (scenery && stamp - this.drawn > 30)) { this.dirty = false; this.drawn = stamp; this.draw(); }
    if (this.ready) this.prepare();
    if ((busy || scenery) && this.awake && !this.gone) this.raf = requestAnimationFrame(this.frame);
  };

  // ------------------------------------------------------------------ drawing
  private ground(i: number) {
    let c = this.grounds[i];
    if (!c) {
      const { w, h } = this.l;
      c = this.grounds[i] = Object.assign(document.createElement('canvas'), { width: this.canvas.width, height: this.canvas.height });
      const g = c.getContext('2d', { alpha: false })!;
      g.scale(c.width / w, c.height / h);
      SKINS[i]!.ground(g, this.l);
    }
    return c;
  }
  /** A few milliseconds of every frame for a place that is coming and has much to work out. */
  private prepare() {
    const at = this.now.at, i = [at + 1, at + 2, at - 1, at - 2].find((k) => SKINS[k]?.prepare && !this.grounds[k]);
    if (i === undefined) { this.work = null; return; }
    if (this.work?.i !== i) this.work = { i, steps: SKINS[i]!.prepare!(this.l, this.dpr), done: false };
    for (const end = performance.now() + 4; !this.work.done && performance.now() < end;) this.work.done = !!this.work.steps.next().done;
  }
  /** The next places are painted while nobody waits for them, one at a time; those far away are let go, so that memory stays small. */
  private ahead(pause = 350) {
    clearTimeout(this.later);
    this.later = setTimeout(() => {
      if (this.gone || !this.ready || !this.awake) return;
      const at = this.now.at;
      this.grounds.forEach((c, k) => { if (c && Math.abs(k - at) > 2) { c.width = 0; this.grounds[k] = null; } });
      const i = [at, at + 1, at - 1, at + 2].find((k) => SKINS[k] && !this.grounds[k]);
      if (i === undefined) return;
      // Heavy work is never forced here, or the page would stand still for a moment: a little of it now, and soon some more.
      if (SKINS[i]!.prepare && i !== at) {
        this.prepare();
        if (this.work && !(this.work.i === i && this.work.done)) { this.ahead(16); return; }
      }
      if (this.screens === this.goal) {
        this.ground(i);
        for (const color of ['w', 'b'] as const) for (const type of ['p', 'n', 'b', 'r', 'q', 'k'] as const) this.sprite(i, { type, color }, 0, false);
      }
      this.ahead();
    }, pause);
  }
  /** Painted once for this size: 160 by 160 units around the square, so that tall ones fit. */
  private sprite(i: number, p: Pick<PieceState, 'type' | 'color'>, hurt: number, fright: boolean) {
    const key = `${i}${p.color}${p.type}${SKINS[i]!.faces ? hurt : i === BREAKFAST && p.type === 'p' ? Math.min(3, hurt) : 0}${fright ? 1 : 0}`;
    let c = this.sprites.get(key);
    if (!c) {
      const px = Math.ceil(this.l.cell * this.dpr * 1.6);
      c = Object.assign(document.createElement('canvas'), { width: px, height: px });
      const g = c.getContext('2d')!;
      g.scale(px / 160, px / 160); g.translate(30, 30); g.imageSmoothingQuality = 'high';
      SKINS[i]!.piece(g, p.type, p.color, fright ? 1 : 0, hurt);
      this.sprites.set(key, c);
    }
    return c;
  }

  private draw() {
    const { g, l, now, dpr } = this;
    if (!l.w || !this.ready) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.place(now.at);
    if (now.next > 0 && now.next < 1) {
      const i = now.at + 1, b = this.border(), line = new Path2D(), region = new Path2D();
      const y = (u: number) => b.left + (b.right - b.left) * u;
      // The new place casts its shadow on the old one.
      const dusk = g.createLinearGradient(0, b.left - 34, 0, b.left + 8);
      dusk.addColorStop(0, 'rgba(10,14,14,0)'); dusk.addColorStop(1, 'rgba(10,14,14,.3)');
      g.save(); g.transform(1, (b.right - b.left) / l.w, 0, 1, 0, 0); g.fillStyle = dusk; g.fillRect(0, b.left - 34, l.w, 60); g.restore();
      const own = SKINS[i]!.steps?.(l, (x) => y(x / l.w));
      if (own) own.forEach(([x, dy], k) => (k ? region.lineTo(x, dy) : region.moveTo(x, dy)));
      else this.borders[i]!.forEach(([u, dy], k) => { const x = u * l.w; if (k) { line.lineTo(x, dy); region.lineTo(x, y(u) + dy); } else { line.moveTo(x, dy); region.moveTo(x, y(u) + dy); } });
      region.lineTo(l.w, l.h + 9); region.lineTo(0, l.h + 9); region.closePath();
      g.save(); g.clip(region);
      this.place(i);
      g.transform(1, (b.right - b.left) / l.w, 0, 1, 0, b.left);
      if (!own) SKINS[i]!.rim(g, line, l.w);
      g.restore();
      SKINS[i]!.wall?.(g, l, (x) => y(x / l.w));
    }
    for (const b of this.bits) {
      const k = 1 - b.age / b.life;
      g.save(); g.translate(b.x, b.y); g.rotate(b.turn); g.fillStyle = b.color; g.globalAlpha = b.kind === 'puff' ? k * 0.55 : Math.min(1, k * 3);
      if (b.kind === 'chip') { g.beginPath(); g.moveTo(-b.size, -b.size * 0.5); g.lineTo(b.size, -b.size * 0.7); g.lineTo(b.size * 0.5, b.size * 0.8); g.closePath(); g.fill(); }
      else { g.beginPath(); g.arc(0, 0, b.kind === 'puff' ? b.size * (1.5 - k * 0.8) : b.size, 0, 7); g.fill(); }
      g.restore();
    }
  }

  private place(i: number) {
    const { g, l, now } = this, skin = SKINS[i]!, { cell } = l;
    g.drawImage(this.ground(i), 0, 0, l.w, l.h);
    skin.life(g, l, this.time, mess, now.ply);
    const done = Math.min(PLIES, Math.floor(now.ply + 1e-6)), part = clamp((now.ply - done) / 0.72), t = part > 0 ? inOut(part) : 0;
    const event = part > 0 ? story.events[done] : undefined, last = event ?? (done ? story.events[done - 1] : undefined);
    const at = (s: string) => ({ x: l.x + fileOf(s) * cell, y: l.y + rowOf(s) * cell });
    const inSquare = (s: string, fn: () => void) => { const p = at(s); g.save(); g.translate(p.x, p.y); g.scale(cell / 100, cell / 100); fn(); g.restore(); };
    if (last) { g.fillStyle = skin.last; for (const s of [last.from, last.to]) { const p = at(s); g.fillRect(p.x, p.y, cell, cell); } }
    for (let k = 0; k < done; k++) { const c = story.events[k]!.capture; if (c) inSquare(c.square, () => skin.trace(g, k + 1, story.events[k]!.color === 'w' ? 'b' : 'w')); }

    const pieces = story.pieces[done]!.map((p) => {
      let x = fileOf(p.square), y = rowOf(p.square), hop = 0, alpha = 1, lean = 0, burst = 0;
      const go = (from: string, to: string, high: number) => { x = mix(fileOf(from), fileOf(to), t); y = mix(rowOf(from), rowOf(to), t); hop = Math.sin(t * Math.PI) * high; lean = Math.sin(t * Math.PI * 2) * 0.09 * Math.sign(fileOf(to) - fileOf(from) || 1); };
      if (event?.id === p.id) go(event.from, event.to, p.type === 'n' ? 0.62 : p.type === 'r' || p.type === 'k' ? 0.05 : 0.14);
      else if (event?.castle?.rookId === p.id) go(event.castle.from, event.castle.to, 0.5);
      if (event?.capture?.id === p.id && skin.burst) burst = clamp((now.ply - done - 0.42) / 0.56);
      else if (event?.capture?.id === p.id) { const k = clamp((t - 0.7) / 0.3); alpha = 1 - k; lean = k * 0.9; hop = k * 0.25; }
      // They are set down one after the other when the page opens.
      const born = clamp((this.born - 0.12 - (Math.abs(x - 3.5) + (p.color === 'b' ? y : 7 - y) * 1.6) * 0.07) / 0.42);
      if (born < 1) { alpha *= clamp(born * 2.5); hop += (1 - outBack(born)) * 0.7; }
      return { p, x, y, hop, alpha, lean, burst, top: event?.id === p.id };
    });
    // The back rows first, so that tall ones stand in front of those behind them.
    pieces.sort((a, b) => Number(a.top) - Number(b.top) || a.y - b.y);
    for (const a of pieces) {
      if (a.alpha <= 0 || a.burst) continue;
      const touch = this.touches.get(a.p.id), k = touch ? clamp(touch.age / 0.75) : 1, hurt = this.face(i, a.p.id);
      // One jump, a landing that gives, and out.
      const jump = touch && !skin.lively ? Math.sin(clamp(k / 0.55) * Math.PI) * 0.3 : 0, give = touch && !skin.lively && k > 0.5 ? Math.sin(((k - 0.5) / 0.5) * Math.PI * 2) * 0.11 * (1 - k) * 2 : 0;
      const up = a.hop + jump + (this.lift.get(a.p.id) ?? 0) * 0.07 + (this.picked === a.p.square ? 0.1 : 0);
      const act = touch && skin.lively ? clamp(touch.age) : touch && i === BREAKFAST ? Math.sin(clamp(touch.age / 0.95) * Math.PI) : 0, fright = i === PAPER && (!!touch || a.lean > 0.3);
      const x = l.x + (a.x + 0.5) * cell, y = l.y + (a.y + 0.88 - up) * cell;
      g.save(); g.globalAlpha = a.alpha;
      const shade = i === BREAKFAST ? 'rgba(52,66,104,.24)' : i === PAPER ? 'rgba(29,51,64,.26)' : skin.shadow;
      if (shade) { g.fillStyle = shade; const s = 1 - Math.min(0.5, up); g.beginPath(); g.ellipse(x + cell * 0.07, l.y + (a.y + 0.89) * cell, cell * 0.3 * s, cell * 0.075 * s, 0, 0, 7); g.fill(); }
      g.translate(x, y); g.rotate(a.lean + (touch && !skin.lively ? Math.sin(k * 14) * 0.07 * (1 - k) : 0)); g.scale(1 + give, 1 - give);
      if (act > 0.02 && act < 1) { g.scale(cell / 100, cell / 100); g.translate(-50, -88); skin.piece(g, a.p.type, a.p.color, a.p.type === 'k' ? clamp(touch!.age / 0.95) : act, hurt); }
      else g.drawImage(this.sprite(i, a.p, hurt, fright), -0.8 * cell, -1.18 * cell, 1.6 * cell, 1.6 * cell);
      g.restore();
    }
    for (const a of pieces) if (a.burst) inSquare(a.p.square, () => skin.burst!(g, a.p.type, a.p.color, a.burst, done + 1));
    if (this.picked && i === 0) {
      const p = at(this.picked);
      g.strokeStyle = skin.mark; g.lineWidth = cell * 0.06; g.strokeRect(p.x + cell * 0.03, p.y + cell * 0.03, cell * 0.94, cell * 0.94);
      g.fillStyle = skin.mark;
      for (const s of legalTargets(start, this.picked)) { const q = at(s); g.beginPath(); g.arc(q.x + cell / 2, q.y + cell / 2, cell * 0.15, 0, 7); g.fill(); }
    }
  }

  // ------------------------------------------------------------------ touch
  /** Which of its faces a piece shows here, after all the touches. */
  private face(i: number, id: string) { const { faces, id: world } = SKINS[i]!; return faces ? (mess.own[`${world}:${id}`] ?? 0) % faces : (mess.touched.get(id) ?? 0); }
  /** The place under this point, and the piece there. */
  private under(x: number, y: number) {
    const { l, now } = this, b = this.border(), line = b.left + (b.right - b.left) * (x / l.w);
    const i = now.next > 0 && y > line ? now.at + 1 : now.at;
    const file = Math.floor((x - l.x) / l.cell), row = Math.floor((y - l.y) / l.cell), on = file >= 0 && file < 8 && row >= 0 && row < 8;
    const square = on ? (`${'abcdefgh'[file]}${8 - row}` as Square) : null;
    return { i, square, piece: square ? story.pieces[Math.round(now.ply)]!.find((p) => p.square === square) : undefined };
  }
  /** The first move can be made on the good board, before the film has begun. */
  private open(i: number) { return i === 0 && this.now.ply < 0.01 && this.now.next === 0; }

  hover(x: number, y: number): string {
    const { i, square, piece } = this.under(x, y), id = piece?.id ?? null;
    if (id !== this.hovered) { this.hovered = id; this.wake(); }
    if (piece || (square && this.picked && legalTargets(start, this.picked).includes(square))) return 'pointer';
    const { l } = this;
    // Only what answers shows a hand.
    if (SKINS[i]!.over) return SKINS[i]!.over(l, x, y) ? 'pointer' : '';
    if (i === BREAKFAST || i === PAPER) { const probe: Mess = { ...mess, blots: [] }; return SKINS[i]!.touch!(l, x, y, probe) ? 'pointer' : ''; }
    return '';
  }
  leave() { if (this.hovered) { this.hovered = null; this.wake(); } }

  press(x: number, y: number) {
    const { i, square, piece } = this.under(x, y), skin = SKINS[i]!;
    if (this.open(i) && square) {
      this.born = 9;
      if (this.picked && legalTargets(start, this.picked).includes(square)) return this.host.onMove({ from: this.picked, to: square });
      if (piece?.color === 'w' && square !== this.picked && legalTargets(start, square).length) { this.picked = square; return this.wake(); }
      this.picked = null;
    }
    if (piece) this.poke(i, piece);
    else if (skin.scenery) { if (skin.over?.(this.l, x, y)) skin.scenery(this.l, x, y, this.answer(null)); }
    else {
      const what = skin.touch?.(this.l, x, y, mess);
      if (what === 'moon') { this.fly(x, y, 7, ['#fdf9ee', '#e6c078'], 'chip', 200); }
      if (what === 'ink') { this.fly(x, y, 5, ['#1b1816'], 'drop', 170); }
    }
    this.wake();
  }
  private poke(i: number, p: PieceState) {
    const { l } = this, x = l.x + (fileOf(p.square) + 0.5) * l.cell, y = l.y + (rowOf(p.square) + 0.4) * l.cell, n = (mess.touched.get(p.id) ?? 0) + (i === BREAKFAST ? 1 : 0);
    mess.touched.set(p.id, n);
    if (SKINS[i]!.faces) { const key = `${SKINS[i]!.id}:${p.id}`; mess.own[key] = (mess.own[key] ?? 0) + 1; }
    this.touches.set(p.id, { age: 0, count: n });
    if (this.host.motion() !== 'full') this.touches.get(p.id)!.age = SKINS[i]!.lively ? 1 : 0.6;
    SKINS[i]!.poke?.(p.type, p.color, x, y, this.answer(p));
    if (i === BREAKFAST) {
      if (p.type === 'r') this.fly(x, y - l.cell * 0.4, 9, ['#a8662a', '#d79a4c'], 'chip', 210);
      if (p.type === 'p' && n >= 3) this.fly(x, y - l.cell * 0.2, 8, p.color === 'w' ? ['#fff9ee', '#ecd9bd'] : ['#8a5534', '#4d2b19'], 'chip', 220);
      if (p.type === 'n') this.fly(x - l.cell * 0.3, y, 9, ['#ffffff', '#fdf6e3'], 'drop', 240);
      if (p.type === 'q') this.fly(x + l.cell * 0.42, y - l.cell * 0.12, 7, ['#ffffff'], 'puff', 46);
      if (p.type === 'b' || p.type === 'k') this.fly(x, y - l.cell * 0.3, 14, p.color === 'w' ? ['#ffffff', '#dfe6ee'] : ['#2b211c', '#5a4a3e'], 'drop', 170, 0.35);
      // Pepper in the air: the neighbours sneeze.
      if (p.type === 'b') this.neighbours(p);
    }
    if (i === PAPER) { this.fly(x, y, 5, ['#fdf9ee', '#c34d38', '#8fa8a4'], 'chip', 180); this.neighbours(p); }
    if (i === INK) { this.fly(x, y, 9, ['#1b1816'], 'drop', 230); if (mess.blots.length < 24) mess.blots.push({ x: fileOf(p.square) + 0.2 + Math.random() * 0.6, y: rowOf(p.square) + 0.75, seed: 1 + Math.floor(Math.random() * 900), age: 0 }); }
  }
  private answer(p: PieceState | null): Answer {
    return { cell: this.l.cell, mess, tone: () => {}, neighbours: () => { if (p) this.neighbours(p); }, fly: (x, y, n, colors, kind, speed, small) => this.fly(x, y, n, colors, kind, speed, small) };
  }
  /** Those standing next to it jump too, a moment later. */
  private neighbours(p: PieceState) {
    for (const q of story.pieces[Math.round(this.now.ply)]!) {
      const d = Math.max(Math.abs(fileOf(q.square) - fileOf(p.square)), Math.abs(rowOf(q.square) - rowOf(p.square)));
      if (d === 1) this.touches.set(q.id, { age: -0.14 - Math.random() * 0.16, count: 0 });
    }
  }
  private fly(x: number, y: number, n: number, colors: string[], kind: Bit['kind'], speed: number, small = 1) {
    if (this.host.motion() !== 'full') return;
    const k = this.l.cell / 62;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = speed * k * (0.6 + Math.random() * 0.8);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * (kind === 'puff' ? 1 : 1.4), turn: Math.random() * 6, spin: (Math.random() - 0.5) * 14, age: 0, life: kind === 'puff' ? 1 : 0.55 + Math.random() * 0.35, size: (kind === 'puff' ? 8 : 2 + Math.random() * 3.4) * k * small, color: colors[i % colors.length]!, kind });
    }
  }
}
