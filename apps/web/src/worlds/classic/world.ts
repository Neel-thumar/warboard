/** A good board, played on with quiet hands. */
import type { Beat, Color, Gesture, PieceState, PieceSymbol, Result, Square } from '@chess/core';
import { Scenes, clamp, inOut, linear, mix, outCubic, outQuad, ring, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { FRAME, centre, fileRank, paintGround, paintPiece, pictures, type Actor, type Pictures, type Place } from './draw';
import { Sound } from './sound';

const SIZE: Record<PieceSymbol, number> = { p: 0, n: 0.5, b: 0.55, r: 0.6, q: 0.85, k: 1 };
const DEEP = '#2c6a49';

export class ClassicWorld implements World {
  private readonly ground = document.createElement('canvas');
  private readonly play_ = document.createElement('canvas');
  /** Shade at the edges of the lamp's light; it moves a little with the pointer. */
  private readonly lamp = document.createElement('div');
  private readonly scenes = new Scenes();
  private readonly sound: Sound;
  private actors = new Map<string, Actor>();
  private place: Place = { x: 0, y: 0, cell: 40, flipped: false };
  private W = 0; private H = 0; private dpr = 1;
  private pic: Pictures | null = null;
  private large: boolean | null = null;
  private marks: Marks | null = null;
  private dirty = true; private stale = true; private gone = false;
  private over = false; private dim = 0;
  /** When the scene of the last move ends, for an ending that has to wait for it. */
  private act: Scene | null = null;
  private under: Square | null = null;
  private readonly raised = new Map<string, number>();
  private held: { id: string; x: number; y: number } | null = null;
  /** Where the hand let go: a move that follows at once starts from here. */
  private let_: { id: string; file: number; rank: number; age: number } | null = null;
  private sway = { x: 0, y: 0, tx: 0, ty: 0 };
  private frames = 0;

  constructor(private readonly host: Host) {
    for (const c of [this.ground, this.play_]) c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.lamp.style.cssText = 'position:absolute;inset:-60px;pointer-events:none;background:radial-gradient(75% 70% at 42% 38%,transparent 45%,rgba(14,6,2,.42) 100%)';
    host.root.append(this.ground, this.play_, this.lamp);
    host.root.style.overflow = 'hidden';
    this.sound = new Sound(host);
  }

  // ----- the frame -----
  resize(width: number, height: number, dpr: number) {
    this.W = width; this.H = height;
    this.dpr = Math.min(dpr, this.host.quality() === 0 ? 1.5 : 3);
    const { top, right, bottom, left } = this.host.insets(), w = Math.max(120, width - left - right), h = Math.max(120, height - top - bottom);
    // A phone gives the board its whole width; elsewhere some table is seen around it.
    const air = w < 500 ? 4 : Math.min(w, h) * 0.045, full = 8 + FRAME * 2;
    const cell = Math.floor((Math.min(w - (w < 500 ? 4 : air * 2), h - air * 2) / full) * this.dpr) / this.dpr;
    const snap = (v: number) => Math.round(v * this.dpr) / this.dpr;
    this.place = { x: snap(left + (w - cell * 8) / 2), y: snap(top + (h - cell * 8) / 2), cell, flipped: this.host.flipped() };
    for (const c of [this.ground, this.play_]) {
      const cw = Math.round(width * this.dpr), ch = Math.round(height * this.dpr);
      if (c.width !== cw) c.width = cw;
      if (c.height !== ch) c.height = ch;
    }
    this.stale = this.dirty = true;
    const large = cell * this.dpr > 165;
    if (this.large !== large) {
      this.large = large;
      pictures(large).then((p) => {
        if (this.gone || this.large !== large) return;
        this.pic = p;
        this.stale = this.dirty = true;
        this.host.wake();
      }, (e) => console.warn(e));
      void document.fonts?.load("600 12px 'Alegreya Variable'").then(() => { this.stale = true; if (!this.gone) this.host.wake(); });
    }
  }
  frame(dt: number) {
    this.frames++;
    const moving = this.scenes.active();
    this.scenes.update(dt);
    let alive = moving;
    if (this.let_ && (this.let_.age += dt) > 60) this.let_ = null;
    if (this.let_) alive = true;
    // Under the pointer a piece comes up by two pixels, and goes down again.
    const up = this.under && !this.busy() ? this.on(this.under)?.id : undefined;
    if (up && !this.raised.has(up)) this.raised.set(up, 0);
    for (const [id, v] of this.raised) {
      const to = id === up ? 1 : 0, next = v + (to - v) * Math.min(1, dt / 60);
      if (Math.abs(to - next) < 0.02) { if (!to) this.raised.delete(id); else this.raised.set(id, 1); if (v !== to) this.dirty = true; continue; }
      this.raised.set(id, next);
      alive = this.dirty = true;
    }
    const s = this.sway, dx = s.tx - s.x, dy = s.ty - s.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.3) {
      const k = Math.min(1, dt / 260);
      s.x += dx * k; s.y += dy * k;
      this.lamp.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`;
      alive = true;
    }
    if (moving || this.dirty || this.stale) this.draw();
    return alive ? 0 : Infinity;
  }
  private draw() {
    if (!this.W) return;
    if (this.stale) {
      const g = this.ground.getContext('2d')!;
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      paintGround(g, this.W, this.H, this.place, this.pic);
    }
    const g = this.play_.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.play_.width, this.play_.height);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.marks && !this.over) this.paintMarks(g, this.marks);
    this.paintArmy(g, this.place, this.pic);
    if (this.dim > 0) { g.fillStyle = `rgba(16,7,3,${0.34 * this.dim})`; g.fillRect(0, 0, this.W, this.H); }
    this.stale = this.dirty = false;
  }
  private paintArmy(g: CanvasRenderingContext2D, place: Place, pic: Pictures | null) {
    const list = [...this.actors.values()].sort((a, b) => Number(a.lift > 0.25) - Number(b.lift > 0.25) || centre(place, 0, a.rank).y - centre(place, 0, b.rank).y);
    const held = this.held;
    for (const a of list) {
      if (a.id === held?.id) continue;
      const up = this.raised.get(a.id);
      paintPiece(g, place, up ? { ...a, lift: a.lift + (up * 4) / place.cell } : a, pic);
    }
    const h = held && this.actors.get(held.id);
    if (h) paintPiece(g, place, { ...h, ...this.toBoard(held!.x, held!.y), lift: 0.55 }, pic);
  }
  /** A held piece stands on the pointer, so that a finger does not cover it. */
  private toBoard(x: number, y: number) {
    const { x: x0, y: y0, cell, flipped } = this.place, u = (x - x0) / cell - 0.5, v = (y - y0) / cell - 0.72;
    return { file: flipped ? 7 - u : u, rank: flipped ? v : 7 - v };
  }

  private paintMarks(g: CanvasRenderingContext2D, m: Marks) {
    const { cell } = this.place;
    const box = (s: Square) => { const c = this.project(s); return [c.x - cell / 2, c.y - cell / 2] as const; };
    if (m.last) for (const s of [m.last.from, m.last.to]) {
      g.fillStyle = s === m.last.from ? 'rgba(126,158,62,.36)' : 'rgba(126,158,62,.5)';
      g.fillRect(...box(s), cell, cell);
    }
    if (m.check) {
      const c = this.project(m.check);
      g.strokeStyle = 'rgba(255,214,190,.75)';
      g.lineWidth = cell * 0.075;
      g.beginPath(); g.arc(c.x, c.y, cell * 0.445, 0, 7); g.stroke();
      g.strokeStyle = '#a3261a';
      g.lineWidth = cell * 0.05;
      g.beginPath(); g.arc(c.x, c.y, cell * 0.445, 0, 7); g.stroke();
      g.fillStyle = 'rgba(163,38,26,.2)';
      g.fill();
    }
    if (m.selected) {
      const [x, y] = box(m.selected), w = Math.max(2.5, cell * 0.055);
      g.fillStyle = 'rgba(44,106,73,.34)';
      g.fillRect(x, y, cell, cell);
      g.strokeStyle = DEEP; g.lineWidth = w;
      g.strokeRect(x + w / 2, y + w / 2, cell - w, cell - w);
      g.strokeStyle = 'rgba(240,250,232,.8)'; g.lineWidth = 1;
      g.strokeRect(x + w + 0.5, y + w + 0.5, cell - w * 2 - 1, cell - w * 2 - 1);
    }
    for (const t of m.targets) {
      const c = this.project(t.square);
      g.beginPath();
      if (t.capture) {
        g.arc(c.x, c.y, cell * 0.44, 0, 7);
        g.strokeStyle = 'rgba(240,250,232,.55)'; g.lineWidth = cell * 0.105; g.stroke();
        g.strokeStyle = DEEP; g.lineWidth = cell * 0.075; g.stroke();
      } else {
        g.arc(c.x, c.y, cell * 0.135, 0, 7);
        g.fillStyle = DEEP; g.fill();
        g.strokeStyle = 'rgba(240,250,232,.6)'; g.lineWidth = Math.max(1, cell * 0.022); g.stroke();
      }
    }
    if (m.focus) {
      const [x, y] = box(m.focus), w = Math.max(2, cell * 0.04);
      g.strokeStyle = 'rgba(255,250,235,.9)'; g.lineWidth = w;
      g.strokeRect(x + w / 2, y + w / 2, cell - w, cell - w);
    }
  }

  // ----- the game -----
  show(pieces: PieceState[], _past: readonly Beat[]) {
    this.scenes.skip(true);
    this.act = null;
    this.over = false;
    this.dim = 0;
    this.held = null;
    this.setUp(pieces);
  }
  private setUp(pieces: PieceState[]) {
    this.actors = new Map(pieces.map((p) => {
      const [file, rank] = fileRank(p.square);
      return [p.id, { id: p.id, type: p.type, color: p.color, square: p.square, file, rank, lift: 0, alpha: 1, lean: 0 }];
    }));
    this.dirty = true;
  }
  private on(square: Square) { for (const a of this.actors.values()) if (a.square === square) return a; }

  play(beat: Beat, after: PieceState[], pace: Pace) {
    const a = this.actors.get(beat.id), let_ = this.let_;
    this.let_ = null;
    if (!a || pace === 'instant') { this.setUp(after); return; }
    const s = (this.act = this.scenes.start()), calm = this.host.motion() === 'calm';
    const [f1, r1] = fileRank(beat.to), hand = let_?.id === a.id ? let_ : null;
    const far = Math.hypot(f1 - a.file, r1 - a.rank);
    const dur = hand ? 90 : pace === 'brisk' ? 120 : pace === 'film' ? 460 : clamp(170 + far * 9, 180, 220);
    const victim = beat.capture && this.actors.get(beat.capture.id);
    a.square = beat.to;
    if (calm) this.fade(s, a, f1, r1, dur);
    else this.glide(s, a, hand ? hand.file : a.file, hand ? hand.rank : a.rank, f1, r1, dur, hand ? 0.45 : 0);
    if (victim) {
      const t = calm ? 0 : dur * 0.55, y0 = victim.rank;
      s.tween(t, pace === 'brisk' ? 110 : 190, (v) => { victim.alpha = 1 - v; if (!calm) { victim.lift = 0.5 * v; victim.rank = y0 + (this.place.flipped ? -0.2 : 0.2) * v; } }, outQuad);
      s.call(t + (pace === 'brisk' ? 111 : 191), () => this.actors.delete(victim.id));
    }
    s.effect(dur, () => (victim ? this.sound.take(SIZE[a.type]) : this.sound.down(SIZE[a.type])));
    const rook = beat.castle && this.actors.get(beat.castle.rookId);
    if (rook) {
      const [f, r] = fileRank(beat.castle!.to), t = calm ? 0 : dur * 0.7;
      rook.square = beat.castle!.to;
      if (calm) this.fade(s, rook, f, r, dur); else this.glide(s, rook, rook.file, rook.rank, f, r, dur, 0, t);
      s.effect(t + dur, () => this.sound.down(SIZE.r, 0.42));
    }
    if (beat.promotion) {
      // The pawn has arrived; the new piece takes its place in the same hand.
      const t = dur + 40, to = beat.promotion;
      s.tween(t, 90, (v) => { a.alpha = 1 - v; if (!calm) a.lift = 0.3 * v; }, linear);
      s.call(t + 91, () => { a.type = to; });
      s.tween(t + 92, 150, (v) => { a.alpha = Math.min(1, v * 1.6); if (!calm) a.lift = 0.4 * (1 - v); }, outQuad);
      s.effect(t + 236, () => this.sound.down(SIZE[to]));
    }
    s.call(s.end + 1, () => this.setUp(after));
  }
  private glide(s: Scene, a: Actor, f0: number, r0: number, f1: number, r1: number, dur: number, lift = 0, t = 0) {
    // Up, across, down: a knight has to be carried over others.
    const high = a.type === 'n' ? 0.34 : 0.17;
    s.tween(t, dur, (v, u) => {
      a.file = mix(f0, f1, v);
      a.rank = mix(r0, r1, v);
      a.lift = Math.max(high * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7, lift * (1 - u));
      if (u >= 1) a.lift = 0;
    }, inOut);
  }
  private fade(s: Scene, a: Actor, f: number, r: number, dur: number) {
    s.tween(0, dur * 0.45, (v) => { a.alpha = 1 - v; }, linear);
    s.call(dur * 0.45 + 1, () => { a.file = f; a.rank = r; });
    s.tween(dur * 0.45 + 2, dur * 0.55, (v) => { a.alpha = v; }, linear);
  }

  arrive(pace: Pace) {
    if (pace === 'instant' || this.host.motion() === 'calm') return;
    // Pieces that already stand on the board are only straightened; new ones are set down, from a hand's height.
    const stood = this.frames > 30, s = this.scenes.start(), k = pace === 'brisk' ? 0.6 : 1;
    for (const a of this.actors.values()) {
      const near = this.place.flipped ? 7 - a.rank : a.rank, t = ((near > 3 ? 7 - near : near) * 90 + a.file * 42) * k;
      if (stood) s.tween(t * 0.6, 150, (_, u) => { a.lift = 0.05 * Math.sin(Math.PI * u); if (u >= 1) a.lift = 0; }, linear);
      else {
        a.lift = 0.3;
        s.tween(t, 200 * k, (v) => { a.lift = 0.3 * (1 - v); }, outCubic);
      }
      if ((a.file + near) % 2 === 0) s.effect(t * (stood ? 0.6 : 1) + 140 * k, () => this.sound.down(SIZE[a.type], stood ? 0.05 : 0.13));
    }
  }

  end(result: Result, pace: Pace) {
    const wait = this.act && !this.act.finished ? Math.max(0, this.act.end - this.act.time) + 90 : 0;
    const s = this.scenes.start(), k = pace === 'instant' ? 0.01 : pace === 'brisk' ? 0.7 : 1;
    if (!result.winner) {
      s.tween(wait, 700 * k, (v) => { this.dim = v; }, inOut);
      return;
    }
    const loser: Color = result.winner === 'w' ? 'b' : 'w';
    const king = () => [...this.actors.values()].find((a) => a.type === 'k' && a.color === loser);
    // He is laid down towards the side where there is more board.
    let way = 1, file = 0, rank = 0;
    s.call(wait, () => { const a = king(); if (!a) return; file = a.file; rank = a.rank; way = (this.place.flipped ? 7 - file : file) > 4 ? -1 : 1; this.over = true; });
    s.tween(wait + 1, 500 * k, (_, u) => {
      const a = king();
      if (!a) return;
      const down = u < 0.78 ? (u / 0.78) ** 2.2 : 1 - 0.035 * Math.sin(((u - 0.78) / 0.22) * Math.PI);
      a.lean = way * (Math.PI / 2) * down;
      const f = this.place.flipped ? -1 : 1;
      a.file = file - way * 0.36 * down * f;
      a.rank = rank + 0.26 * down * f;
    }, linear);
    s.effect(wait + 390 * k, () => this.sound.fall());
    if (pace === 'instant') this.scenes.skip();
  }
  skip() { this.scenes.skip(true); this.act = null; this.dirty = true; }
  busy() { return this.scenes.busy(); }

  mark(marks: Marks) { this.marks = marks; this.dirty = true; }
  drag(to: { from: Square; x: number; y: number } | null) {
    this.dirty = true;
    if (to) {
      const a = this.held ? this.actors.get(this.held.id) : this.on(to.from);
      if (a) this.held = { id: a.id, x: to.x, y: to.y };
      return;
    }
    const a = this.held && this.actors.get(this.held.id);
    if (a) {
      const from = this.toBoard(this.held!.x, this.held!.y), [f, r] = fileRank(a.square);
      this.let_ = { id: a.id, ...from, age: 0 };
      const s = this.scenes.start(true);
      if (this.host.motion() === 'calm') { a.file = f; a.rank = r; }
      else this.glide(s, a, from.file, from.rank, f, r, 140, 0.45);
    }
    this.held = null;
  }
  squareAt(px: number, py: number): Square | null {
    const { x, y, cell, flipped } = this.place, u = (px - x) / cell, v = (py - y) / cell;
    if (u < -0.3 || v < -0.3 || u > 8.3 || v > 8.3) return null;
    const c = clamp(Math.floor(u), 0, 7), r = clamp(Math.floor(v), 0, 7);
    return `${'abcdefgh'[flipped ? 7 - c : c]}${flipped ? r + 1 : 8 - r}` as Square;
  }
  project(square: Square) { return { ...centre(this.place, ...fileRank(square)), size: this.place.cell }; }
  poke(x: number, y: number) {
    const { x: x0, y: y0, cell } = this.place, u = (x - x0) / cell, v = (y - y0) / cell;
    if (u >= 0 && v >= 0 && u < 8 && v < 8) {
      const a = this.on(this.squareAt(x, y)!);
      if (!a || this.busy() || this.over) return false;
      this.nudge(a, 0.05);
      this.sound.down(SIZE[a.type], 0.1);
      return true;
    }
    this.sound.knock();
    if (!this.busy() && !this.over) for (const a of this.actors.values()) this.nudge(a, 0.012);
    return true;
  }
  private nudge(a: Actor, by: number) {
    if (this.host.motion() === 'calm') return;
    this.scenes.start(true).tween(0, 320, (_, u) => { a.lean = u >= 1 ? 0 : by * ring(2, 3)(u); }, linear);
  }
  hover(x: number, y: number) {
    const { x: x0, y: y0, cell } = this.place, inside = x >= x0 && y >= y0 && x < x0 + cell * 8 && y < y0 + cell * 8;
    this.under = inside && this.host.motion() === 'full' ? this.squareAt(x, y) : null;
    if (this.host.motion() === 'full') { this.sway.tx = (x / Math.max(1, this.W) - 0.5) * 70; this.sway.ty = (y / Math.max(1, this.H) - 0.5) * 50; }
    return inside && this.on(this.squareAt(x, y)!) ? 'pointer' : '';
  }
  gesture(color: Color, _gesture: Gesture) {
    const king = [...this.actors.values()].find((a) => a.type === 'k' && a.color === color);
    if (king && !this.busy() && !this.over) this.nudge(king, 0.22);
  }

  async poster() {
    const c = document.createElement('canvas'), W = (c.width = 1200), H = (c.height = 1500), g = c.getContext('2d')!;
    const pic = await pictures(true), cell = 126, place = { x: (W - cell * 8) / 2, y: (H - cell * 8) / 2 - 20, cell, flipped: this.host.flipped() };
    this.scenes.skip(true);
    paintGround(g, W, H, place, pic);
    this.paintArmy(g, place, pic);
    const l = g.createRadialGradient(W * 0.4, H * 0.36, W * 0.4, W * 0.45, H * 0.45, W * 0.95);
    l.addColorStop(0, 'rgba(14,6,2,0)');
    l.addColorStop(1, 'rgba(14,6,2,.45)');
    g.fillStyle = l;
    g.fillRect(0, 0, W, H);
    return c;
  }
  dispose() {
    this.gone = true;
    this.sound.dispose();
    for (const e of [this.ground, this.play_, this.lamp]) e.remove();
  }
}
