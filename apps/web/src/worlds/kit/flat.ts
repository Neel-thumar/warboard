/**
 * A world on a flat, sharp canvas: board, actors, marks, drag, camera, traces and idle life. A world fills in the hooks
 * with its own art and scenes; it shares this machinery, never a look or an animation.
 *
 * Layers: `ground` (still scenery, board and traces, repainted only when stale) and `stage` (everything that moves).
 * All coordinates given to hooks are CSS pixels of an unmoved camera; the camera is applied outside them.
 */
import type { Beat, Color, Gesture, PieceState, PieceSymbol, Result, Square } from '@chess/core';
import type { Host, Marks, Pace, World } from '../types';
import { Scenes, clamp, inOut, linear, mix, type Scene } from './timeline';

export type G = CanvasRenderingContext2D;
export type Place = { x: number; y: number; cell: number; flipped: boolean };
export type Actor = {
  id: string; type: PieceSymbol; color: Color; square: Square;
  /** Where it stands, in files and ranks (fractions while moving). */
  file: number; rank: number;
  /** Squares above the board; radians about its foot; stretch about its foot. */
  lift: number; lean: number; sx: number; sy: number; alpha: number;
  /** A world's own state for its scenes, e.g. how far it is transformed. Reset with every position. */
  own: Record<string, number>;
};
export type Trace = { beat: Beat; square: Square; seed: string };

export const fileRank = (s: Square) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const;
export function centre({ x, y, cell, flipped }: Place, file: number, rank: number) {
  return { x: x + (flipped ? 7.5 - file : file + 0.5) * cell, y: y + (flipped ? rank + 0.5 : 7.5 - rank) * cell };
}
/** Where feet stand inside a square of 100 by 100. Every `piece` is drawn in that box with its feet here. */
export const FOOT = 86;

export abstract class FlatWorld implements World {
  protected readonly ground = document.createElement('canvas');
  protected readonly stage = document.createElement('canvas');
  protected readonly scenes = new Scenes();
  protected actors = new Map<string, Actor>();
  protected place: Place = { x: 0, y: 0, cell: 40, flipped: false };
  protected W = 0; protected H = 0; protected dpr = 1;
  protected marks: Marks | null = null;
  /** Captures so far, oldest first: what stays on the board. */
  protected traces: Trace[] = [];
  protected past: readonly Beat[] = [];
  protected result: Result | null = null;
  /** ms since the world was made; idle life may depend on it. Stands still while asleep. */
  protected time = 0;
  /** The point in the middle of the picture (CSS px) and how close it is. k = 1 and the true middle is home. */
  protected cam = { x: 0, y: 0, k: 1 };
  /** The scene of the last move, for an ending that has to wait for it. */
  protected act: Scene | null = null;
  protected gone = false;
  protected dirty = true;
  private stale = true;
  private painted = { x: 0, y: 0, k: 1 };
  private under: Square | null = null;
  private readonly raised = new Map<string, number>();
  private held: { id: string; x: number; y: number } | null = null;
  private let_: { id: string; file: number; rank: number; age: number } | null = null;
  private sprites = new Map<string, HTMLCanvasElement>();

  /** Room around the 8 squares that belongs to the board (frame, margin, letters), in squares. */
  protected abstract readonly frameRoom: number;

  constructor(protected readonly host: Host) {
    for (const c of [this.ground, this.stage]) c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.root.append(this.ground, this.stage);
    host.root.style.overflow = 'hidden';
  }

  // ------------------------------------------------------------------ hooks: art
  /** Scenery and empty board, everything that never moves. Fills the whole picture. */
  protected abstract paintGround(g: G, W: number, H: number, place: Place): void;
  /** One piece in a box of 100 by 100, centred on x = 50, feet at y = FOOT, nothing outside -30..130. No position, no shadow
   *  that depends on others. Pictures of it are cached per `look`. */
  abstract piece(g: G, type: PieceSymbol, color: Color, look: number): void;
  /** What a capture leaves for the whole game, in a box of 100 by 100 on its square. Must not hide a piece standing there. */
  protected abstract paintTrace(g: G, trace: Trace): void;
  /** Marks in this world's own material. Drawn under the pieces. `box` gives the corner of a square. */
  protected abstract paintMarks(g: G, marks: Marks, place: Place, box: (s: Square) => { x: number; y: number }): void;
  /** Which picture of an actor is needed now (for `piece`); 0 is the ordinary one. */
  protected look(_a: Actor): number { return 0; }
  /** Moving things under or over the pieces. */
  protected paintUnder(_g: G, _place: Place): void {}
  protected paintOver(_g: G, _place: Place): void {}
  /** Draws one actor. Override to draw one that is being transformed; call super for the rest. */
  protected paintActor(g: G, place: Place, a: Actor) {
    if (a.alpha <= 0) return;
    const { cell } = place, c = centre(place, a.file, a.rank), k = 1 + a.lift * 0.2;
    g.save();
    g.globalAlpha *= a.alpha;
    g.translate(c.x, c.y + (FOOT / 100 - 0.5 - a.lift * 0.32) * cell);
    g.rotate(a.lean);
    g.scale(a.sx * k, a.sy * k);
    this.drawSprite(g, a, cell);
    g.restore();
  }
  /** The cached picture of an actor, with its feet at the origin. */
  protected drawSprite(g: G, a: Pick<Actor, 'type' | 'color'>, cell: number, look = this.look(a as Actor)) {
    const px = Math.ceil(cell * this.dpr * 1.6 * Math.min(2, Math.max(1, this.cam.k)) * 1.04), key = `${a.color}${a.type}${look}@${px}`;
    let c = this.sprites.get(key);
    if (!c) {
      if (this.sprites.size > 90) this.clearSprites();
      c = Object.assign(document.createElement('canvas'), { width: px, height: px });
      const s = c.getContext('2d')!;
      s.scale(px / 160, px / 160); s.translate(30, 30);
      this.piece(s, a.type, a.color, look);
      this.sprites.set(key, c);
    }
    g.drawImage(c, -0.8 * cell, (-(FOOT + 30) / 100) * cell, 1.6 * cell, 1.6 * cell);
  }
  /** After a font or picture arrived: paint everything again. */
  protected repaint() { this.clearSprites(); this.stale = this.dirty = true; if (!this.gone) this.host.wake(); }
  private clearSprites() { for (const c of this.sprites.values()) c.width = 0; this.sprites.clear(); }

  // ------------------------------------------------------------------ hooks: scenes
  /** The mover goes from where it is to its square. Set file/rank with `glide` or your own way. Returns the ms of contact. */
  protected abstract moveScene(s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }): number;
  /** The victim leaves. `t` is contact. It must be gone (alpha 0) at the end; the base removes it. */
  protected abstract captureScene(s: Scene, victim: Actor, by: Actor, beat: Beat, t: number, pace: Pace): void;
  protected abstract castleScene(s: Scene, rook: Actor, beat: Beat, t: number, pace: Pace): void;
  /** Must set `a.type = beat.promotion` with s.call. */
  protected abstract promoteScene(s: Scene, a: Actor, beat: Beat, t: number, pace: Pace): void;
  protected checkScene(_s: Scene, _king: Actor, _beat: Beat, _t: number, _pace: Pace): void {}
  /** The ending, from `t` on. Its last state must hold; it is also asked for with pace 'instant' after a refresh. */
  protected abstract endScene(s: Scene, result: Result, king: Actor | undefined, t: number, pace: Pace): void;
  protected abstract arriveScene(s: Scene, actors: Actor[], pace: Pace): void;
  /** Idle life, not counted as busy. Return ms until the next frame it needs (Infinity: none). Called every frame. */
  protected life(_dt: number): number { return Infinity; }
  /** A touched piece, or scenery at this point. True if it answered. */
  protected abstract touchPiece(a: Actor): boolean;
  protected abstract touchScenery(x: number, y: number): boolean;
  /** Does scenery here answer a touch? Only for the pointer. */
  protected overScenery(_x: number, _y: number): boolean { return false; }
  /** Position was set anew: forget scene state (particles, camera, flags) of your own. */
  protected reset(): void {}
  /** What scenery remembers of the captures so far, on a fresh `traces`. */
  protected remembered(): void {}

  // ------------------------------------------------------------------ helpers for scenes
  protected get calm() { return this.host.motion() === 'calm'; }
  protected on(square: Square) { for (const a of this.actors.values()) if (a.square === square) return a; return undefined; }
  protected king(color: Color) { for (const a of this.actors.values()) if (a.type === 'k' && a.color === color) return a; return undefined; }
  protected near(square: Square, d = 1) {
    const [f, r] = fileRank(square);
    return [...this.actors.values()].filter((a) => a.square !== square && Math.max(Math.abs(a.file - f), Math.abs(a.rank - r)) < d + 0.5);
  }
  protected at(a: { file: number; rank: number }) { return centre(this.place, a.file, a.rank); }
  protected glide(s: Scene, a: Actor, to: Square, t: number, dur: number, high = 0, from: { file: number; rank: number } = { file: a.file, rank: a.rank }, ease = inOut) {
    const [f1, r1] = fileRank(to), { file, rank } = from;
    s.tween(t, dur, (v, u) => { a.file = mix(file, f1, v); a.rank = mix(rank, r1, v); a.lift = u >= 1 ? 0 : high * Math.sin(Math.PI * u); }, ease);
  }
  /** Calm way to change place: gone here, there again. */
  protected fade(s: Scene, a: Actor, to: Square, t: number, dur: number) {
    const [f, r] = fileRank(to);
    s.tween(t, dur * 0.45, (v) => { a.alpha = 1 - v; }, linear);
    s.call(t + dur * 0.45 + 1, () => { a.file = f; a.rank = r; });
    s.tween(t + dur * 0.45 + 2, dur * 0.55, (v) => { a.alpha = v; }, linear);
  }
  /** Moves the camera to a point (CSS px of the unmoved picture). k = 1 goes home. Not for calm motion or play against the clock. */
  protected look_(s: Scene, t: number, dur: number, to: { x: number; y: number } | null, k = 1, ease = inOut) {
    let a = { ...this.cam };
    const m = to ? this.within(to, k) : { x: this.W / 2, y: this.H / 2, k: 1 };
    s.call(t, () => { a = { ...this.cam }; });
    s.tween(t + 0.5, dur, (v) => { this.cam = { x: mix(a.x, m.x, v), y: mix(a.y, m.y, v), k: mix(a.k, m.k, v) }; }, ease);
  }
  /** Never shows anything beyond the painted picture. */
  private within(p: { x: number; y: number }, k: number) {
    return { x: clamp(p.x, this.W / 2 / k, this.W - this.W / 2 / k), y: clamp(p.y, this.H / 2 / k, this.H - this.H / 2 / k), k };
  }

  // ------------------------------------------------------------------ the frame
  resize(width: number, height: number, dpr: number) {
    this.W = width; this.H = height;
    this.dpr = Math.min(dpr, this.host.quality() === 0 ? 1.5 : 2.5);
    const { top, right, bottom, left } = this.host.insets(), w = Math.max(120, width - left - right), h = Math.max(120, height - top - bottom);
    const phone = w < 500, air = phone ? 3 : Math.min(w, h) * 0.035, side = phone ? Math.min(this.frameRoom, 0.12) : this.frameRoom;
    const cell = Math.floor(Math.min((w - air * 2) / (8 + side * 2), (h - air * 2) / (8 + this.frameRoom * 2)) * this.dpr) / this.dpr;
    const snap = (v: number) => Math.round(v * this.dpr) / this.dpr;
    this.place = { x: snap(left + (w - cell * 8) / 2), y: snap(top + (h - cell * 8) / 2), cell, flipped: this.host.flipped() };
    for (const c of [this.ground, this.stage]) {
      const cw = Math.round(width * this.dpr), ch = Math.round(height * this.dpr);
      if (c.width !== cw) c.width = cw;
      if (c.height !== ch) c.height = ch;
    }
    this.cam = { x: width / 2, y: height / 2, k: 1 };
    this.clearSprites();
    this.stale = this.dirty = true;
  }
  frame(dt: number) {
    const moving = this.scenes.active();
    this.time += dt;
    this.scenes.update(dt);
    let alive = moving;
    if (this.let_ && (this.let_.age += dt) > 60) this.let_ = null;
    if (this.let_) alive = true;
    const up = this.under && !this.busy() ? this.on(this.under)?.id : undefined;
    if (up && !this.raised.has(up)) this.raised.set(up, 0);
    for (const [id, v] of this.raised) {
      const to = id === up ? 1 : 0, next = v + (to - v) * Math.min(1, dt / 60);
      if (Math.abs(to - next) < 0.02) { if (!to) this.raised.delete(id); else this.raised.set(id, 1); if (v !== to) this.dirty = true; continue; }
      this.raised.set(id, next);
      alive = this.dirty = true;
    }
    const next = this.life(dt);
    if (moving || this.dirty || this.stale || next < Infinity) this.draw(moving);
    return alive ? 0 : next;
  }
  private aim(g: G, dpr: number) {
    const { x, y, k } = this.cam;
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (this.W / 2 - x * k), dpr * (this.H / 2 - y * k));
  }
  private paintStill(g: G) {
    this.paintGround(g, this.W, this.H, this.place);
    for (const t of this.traces) this.inSquare(g, t.square, () => this.paintTrace(g, t));
  }
  private draw(moving: boolean) {
    if (!this.W) return;
    const { cam } = this;
    let p = this.painted;
    const same = Math.abs(cam.x - p.x) + Math.abs(cam.y - p.y) < 0.01 && cam.k === p.k;
    // The still picture is painted again, sharp, as soon as the camera rests; while it travels the old one is scaled.
    if (this.stale || (!same && !this.travelling)) {
      const g = this.ground.getContext('2d')!;
      this.aim(g, this.dpr);
      this.paintStill(g);
      this.painted = { ...cam };
      this.ground.style.transform = '';
    } else if (!same) {
      // On the way back the view may leave a picture painted close by: then the whole one, once, for the rest of the way.
      const half = 0.5 / cam.k - 0.5 / p.k;
      if (Math.abs(cam.x - p.x) > -half * this.W + 0.5 || Math.abs(cam.y - p.y) > -half * this.H + 0.5) {
        const g = this.ground.getContext('2d')!;
        g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.paintStill(g);
        p = this.painted = { x: this.W / 2, y: this.H / 2, k: 1 };
      }
      const k = cam.k / p.k;
      this.ground.style.transformOrigin = '0 0';
      this.ground.style.transform = `translate(${this.W / 2 - cam.x * cam.k - k * (this.W / 2 - p.x * p.k)}px,${this.H / 2 - cam.y * cam.k - k * (this.H / 2 - p.y * p.k)}px) scale(${k})`;
    } else if (this.ground.style.transform) this.ground.style.transform = '';
    const g = this.stage.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.stage.width, this.stage.height);
    this.aim(g, this.dpr);
    if (this.marks && !this.result) this.paintMarks(g, this.marks, this.place, (s) => this.corner(s));
    this.paintUnder(g, this.place);
    this.paintArmy(g);
    this.paintOver(g, this.place);
    this.stale = false;
    this.dirty = false;
    this.was = { ...cam };
    // One more frame after the last one, so that a resting camera is painted sharp.
    if (!moving && !same) { this.dirty = true; this.host.wake(); }
  }
  private was = { x: 0, y: 0, k: 1 };
  private get travelling() { return Math.abs(this.cam.x - this.was.x) + Math.abs(this.cam.y - this.was.y) > 0.01 || this.cam.k !== this.was.k; }
  protected corner(s: Square) { const c = centre(this.place, ...fileRank(s)); return { x: c.x - this.place.cell / 2, y: c.y - this.place.cell / 2 }; }
  protected inSquare(g: G, s: Square, fn: () => void) {
    const { x, y } = this.corner(s), k = this.place.cell / 100;
    g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore();
  }
  private paintArmy(g: G) {
    const { place } = this, held = this.held;
    const list = [...this.actors.values()].sort((a, b) => Number(a.lift > 0.25) - Number(b.lift > 0.25) || centre(place, 0, a.rank).y - centre(place, 0, b.rank).y);
    for (const a of list) {
      if (a.id === held?.id) continue;
      const up = this.raised.get(a.id);
      this.paintActor(g, place, up ? { ...a, lift: a.lift + (up * 4) / place.cell } : a);
    }
    const h = held && this.actors.get(held.id);
    if (h) this.paintActor(g, place, { ...h, ...this.toBoard(held!.x, held!.y), lift: 0.5 });
  }
  private toBoard(px: number, py: number) {
    const { x, y } = this.unaim(px, py), { x: x0, y: y0, cell, flipped } = this.place, u = (x - x0) / cell - 0.5, v = (y - y0) / cell - 0.72;
    return { file: flipped ? 7 - u : u, rank: flipped ? v : 7 - v };
  }
  private unaim(x: number, y: number) { return { x: (x - this.W / 2) / this.cam.k + this.cam.x, y: (y - this.H / 2) / this.cam.k + this.cam.y }; }

  // ------------------------------------------------------------------ the game
  show(pieces: PieceState[], past: readonly Beat[]) {
    this.scenes.skip(true);
    this.act = null; this.result = null; this.held = null;
    this.past = past;
    this.reset();
    this.cam = { x: this.W / 2, y: this.H / 2, k: 1 };
    this.traces = past.flatMap((b) => this.traceOf(b));
    this.remembered();
    this.setUp(pieces);
    this.stale = true;
  }
  private traceOf(beat: Beat): Trace[] { return beat.capture ? [{ beat, square: beat.capture.square, seed: `${beat.ply}${beat.capture.id}` }] : []; }
  protected setUp(pieces: PieceState[]) {
    this.actors = new Map(pieces.map((p) => {
      const [file, rank] = fileRank(p.square);
      return [p.id, { id: p.id, type: p.type, color: p.color, square: p.square, file, rank, lift: 0, lean: 0, sx: 1, sy: 1, alpha: 1, own: {} }];
    }));
    this.dirty = true;
  }
  /** The trace of a capture appears: call it from the scene, at the moment it should be seen. */
  protected leaveTrace(beat: Beat) {
    if (this.traces.some((t) => t.beat.ply === beat.ply)) return;
    this.traces = [...this.traces, ...this.traceOf(beat)];
    this.remembered();
    this.stale = true;
  }
  play(beat: Beat, after: PieceState[], pace: Pace) {
    const a = this.actors.get(beat.id), let_ = this.let_;
    this.let_ = null;
    this.past = [...this.past, beat];
    if (!a || pace === 'instant') { this.leaveTrace(beat); this.setUp(after); return; }
    const s = (this.act = this.scenes.start()), held = let_?.id === a.id;
    const from = held ? { file: let_!.file, rank: let_!.rank, held } : { file: a.file, rank: a.rank, held };
    const victim = beat.capture && this.actors.get(beat.capture.id), rook = beat.castle && this.actors.get(beat.castle.rookId);
    a.square = beat.to;
    const contact = this.moveScene(s, a, beat, pace, from);
    if (victim) { this.captureScene(s, victim, a, beat, contact, pace); }
    if (rook) { rook.square = beat.castle!.to; this.castleScene(s, rook, beat, contact, pace); }
    if (beat.promotion) this.promoteScene(s, a, beat, Math.max(contact, victim ? s.end * 0.7 : contact) + 40, pace);
    const king = beat.check && this.king(beat.color === 'w' ? 'b' : 'w');
    if (king) this.checkScene(s, king, beat, contact, pace);
    s.call(s.end + 1, () => { this.leaveTrace(beat); this.setUp(after); });
  }
  arrive(pace: Pace) {
    if (pace === 'instant' || this.calm) return;
    this.arriveScene(this.scenes.start(), [...this.actors.values()], pace);
  }
  end(result: Result, pace: Pace) {
    const wait = this.act && !this.act.finished ? Math.max(0, this.act.end - this.act.time) + 120 : 0, s = this.scenes.start();
    s.call(wait, () => { this.result = result; });
    const loser = result.winner && (result.winner === 'w' ? 'b' : 'w');
    // The actors are set anew when the last move ends, so scenes must ask for the king when they need him.
    this.endScene(s, result, loser ? this.king(loser) : undefined, wait + 1, pace);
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
      if (this.calm) { a.file = f; a.rank = r; }
      else this.glide(this.scenes.start(true), a, a.square, 0, 140, 0.2, from);
    }
    this.held = null;
  }
  squareAt(px: number, py: number): Square | null {
    const p = this.unaim(px, py), { x, y, cell, flipped } = this.place, u = (p.x - x) / cell, v = (p.y - y) / cell;
    if (u < -0.3 || v < -0.3 || u > 8.3 || v > 8.3) return null;
    const c = clamp(Math.floor(u), 0, 7), r = clamp(Math.floor(v), 0, 7);
    return `${'abcdefgh'[flipped ? 7 - c : c]}${flipped ? r + 1 : 8 - r}` as Square;
  }
  project(square: Square) {
    const c = centre(this.place, ...fileRank(square)), { x, y, k } = this.cam;
    return { x: (c.x - x) * k + this.W / 2, y: (c.y - y) * k + this.H / 2, size: this.place.cell * k };
  }
  private inside(p: { x: number; y: number }) { const { x, y, cell } = this.place; return p.x >= x && p.y >= y && p.x < x + cell * 8 && p.y < y + cell * 8; }
  poke(px: number, py: number) {
    const p = this.unaim(px, py);
    if (this.inside(p)) {
      const a = this.on(this.squareAt(px, py)!);
      return !!a && !this.busy() && !this.result && this.touchPiece(a);
    }
    return this.touchScenery(p.x, p.y);
  }
  hover(px: number, py: number) {
    const p = this.unaim(px, py), inside = this.inside(p);
    this.under = inside && !this.calm ? this.squareAt(px, py) : null;
    return inside ? (this.on(this.squareAt(px, py)!) ? 'pointer' : '') : this.overScenery(p.x, p.y) ? 'pointer' : '';
  }
  abstract gesture(color: Color, gesture: Gesture): void;

  /** Film: go close to what happens next. */
  shot({ kind, squares }: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) {
    if (this.calm) return;
    const s = this.scenes.start(true), all = squares.map((q) => centre(this.place, ...fileRank(q)));
    if (kind === 'wide' || !all.length) return void this.look_(s, 0, 900, null);
    const m = { x: all.reduce((v, c) => v + c.x, 0) / all.length, y: all.reduce((v, c) => v + c.y, 0) / all.length };
    const wide = Math.max(...all.map((c) => Math.hypot(c.x - m.x, c.y - m.y))) * 2 + this.place.cell * 3;
    this.look_(s, 0, 900, m, clamp(Math.min(this.W, this.H) / wide, 1, kind === 'follow' ? 1.6 : 2));
  }
  /** Draws the finished game into another size. Override `dressPoster` for a last touch. */
  async poster() {
    const c = document.createElement('canvas'), W = (c.width = 1200), H = (c.height = 1500), g = c.getContext('2d')!;
    this.scenes.skip(true);
    const kept = { place: this.place, W: this.W, H: this.H, dpr: this.dpr, cam: this.cam }, cell = Math.floor((W - 90) / (8 + this.frameRoom * 2));
    try {
      Object.assign(this, { W, H, dpr: 1, cam: { x: W / 2, y: H / 2, k: 1 }, place: { x: (W - cell * 8) / 2, y: (H - cell * 8) / 2 - 20, cell, flipped: this.host.flipped() } });
      this.paintStill(g);
      this.paintUnder(g, this.place);
      this.paintArmy(g);
      this.dressPoster(g, W, H);
    } finally { Object.assign(this, kept); this.clearSprites(); this.stale = this.dirty = true; this.host.wake(); }
    return c;
  }
  protected dressPoster(_g: G, _W: number, _H: number): void {}
  dispose() { this.gone = true; this.clearSprites(); for (const e of [this.ground, this.stage]) e.remove(); }
}
