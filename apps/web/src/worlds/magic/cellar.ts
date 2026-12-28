/** What can be seen: the floor, the people, what they became, and everything drawn in chalk while a spell lasts. */
import type { Beat, Color, PieceSymbol, Square } from '@chess/core';
import { FlatWorld, FOOT, centre, fileRank, type Actor, type Place, type Trace } from '../kit/flat';
import { clamp, linear, mix, rng, type Scene } from '../kit/timeline';
import type { Marks } from '../types';
import { CHALK, chalk, put, ring, type G, type Line } from './chalk';
import { becomes, rest } from './lore';
import { BODY, SIDE, drawPiece, hat, painter, twinkle } from './pieces';
import { book, broom, candle, jar, mouse, owl, wand, type JarKind } from './props';
import { arrange, paintFloor, paintNames, type Room, type Spot } from './room';
import { paintLeft } from './traces';
import { THING, paintBetween, wears, type Kind, type Look } from './things';

export const KINDS = Object.keys(THING) as Kind[];
export const JARS: JarKind[] = ['frog', 'herbs', 'odd'];
export type Folk = { ply: number; id: string; color: Color; type: PieceSymbol; kind: Kind; seat: number };
/** How somebody in the margin sits just now. */
export type Pose = Look & { hop: number; alpha: number; back: number };
type Fx = { draw(g: G, u: number): void; u: number; on: boolean };
export type Fin = { how: '' | 'toad' | 'door' | 'stone' | 'even'; color: Color; kind: Kind; turn: number; ring: number; door: number; away: number; stone: number; even: number; look: Look; sy: number };
const FIN = (): Fin => ({ how: '', color: 'w', kind: 'frog', turn: 0, ring: 0, door: 0, away: 0, stone: 0, even: 0, look: {}, sy: 1 });
const FONT = "'Almendra', 'Alegreya Variable', serif";
const PICTURES: Line[][] = [
  // What the wand writes: a frog, a hat, and what the apprentice wants to have said in any case.
  [[-0.8, 0.5, -0.7, 0, -0.45, -0.3, -0.45, -0.6, -0.2, -0.65, -0.1, -0.35, 0.1, -0.35, 0.2, -0.65, 0.45, -0.6, 0.45, -0.3, 0.7, 0, 0.8, 0.5, -0.8, 0.5], [-0.4, 0.1, 0, 0.2, 0.4, 0.1]],
  [[-0.9, 0.5, 0.9, 0.5], [-0.5, 0.5, -0.1, -0.7, 0.35, -0.75, 0.15, -0.45, 0.5, 0.5], [-0.42, 0.25, 0.42, 0.25]],
  [[-1.5, 0.4, -1.5, -0.4, -1, 0.4, -1, -0.4], ring(-0.6, 0.12, 0.27), [-0.12, -0.4, -0.12, 0.4, 0.1, 0.36], [-0.3, -0.12, 0.08, -0.12], [0.5, 0.4, 0.5, -0.12, 0.72, -0.14, 0.76, 0.4, 0.76, -0.1, 1, -0.14, 1.05, 0.4], [1.28, 0, 1.6, 0.04, 1.55, -0.16, 1.32, -0.14, 1.26, 0.2, 1.4, 0.42, 1.62, 0.32]],
];

export abstract class Cellar extends FlatWorld {
  protected readonly frameRoom = 0.62;
  protected room: Room = { spots: [], seat: () => ({ x: 0, y: 0, k: 1 }), floor: { x0: 0, x1: 0, y: 0 } };
  private roomKey = '';
  private printing = false;
  private floor: HTMLCanvasElement | null = null;
  private floorKey = '';
  private under_: Fx[] = [];
  private over_: Fx[] = [];
  protected folk: Folk[] = [];
  protected poses = new Map<number, Pose>();
  private many = new Map<string, number>();
  protected fin = FIN();

  // What touches have changed. It stays for the game.
  /** 1 burns, 0 is out; between: just now. `smoke` 0..1 since then. */
  protected flame = [1, 1, 1, 1];
  protected smoke = [1, 1, 1, 1];
  protected draught = [0, 0, 0, 0];
  protected stir = [0, 0, 0];
  protected marked = -1;
  protected page = 0;
  protected leaf = 0;
  protected bird = { turn: 0, shutL: 0, shutR: 0, up: 0, dx: 0, dy: 0, own: false };
  protected written = -1;
  protected writing = 1;
  protected wandAt = { x: 0, y: 0, turn: 0 };
  protected sweep: { x: number; bend: number; alpha: number } | null = null;
  protected guest: { x: number; step: number } | null = null;
  protected chalkMarks: { x: number; y: number; r: number; seed: number }[] = [];

  // ------------------------------------------------------------------ the still picture
  protected paintGround(g: G, W: number, H: number, place: Place) {
    const wide = W > H, paint = (c: G) => { paintFloor(c, W, H, place, wide); paintNames(c, place, FONT); };
    // Painting slate takes a while; captures only add to it.
    if (this.printing || this.cam.k !== 1) return paint(g);
    const w = Math.round(W * this.dpr), h = Math.round(H * this.dpr), key = `${w} ${h} ${place.x} ${place.y} ${place.cell} ${place.flipped} ${document.fonts.check(`700 12px 'Almendra'`)}`;
    if (this.floorKey !== key || !this.floor) {
      this.floor ??= document.createElement('canvas');
      this.floor.width = w; this.floor.height = h;
      const c = this.floor.getContext('2d')!;
      c.scale(this.dpr, this.dpr);
      paint(c);
      this.floorKey = key;
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.floor, 0, 0); g.restore();
  }
  dispose() { super.dispose(); if (this.floor) this.floor.width = 0; }
  piece(g: G, type: PieceSymbol, color: Color, look: number) { drawPiece(g, type, color, look); }
  protected look(a: Actor) { return (a.own.wink ? 1 : 0) + ((this.many.get(a.id) ?? 0) >= 3 ? 2 : 0); }

  protected paintTrace(g: G, { beat }: Trace) {
    const kind = becomes(beat);
    paintLeft(g, kind, beat.capture!.id[0] as Color, rest(beat, kind), `mark${beat.ply}`);
  }

  // ------------------------------------------------------------------ marks, in chalk
  protected paintMarks(g: G, m: Marks, { cell }: Place, box: (s: Square) => { x: number; y: number }) {
    const w = Math.max(1.8, cell * 0.05), dark = 'rgba(26,36,34,.62)';
    const twice = (lines: Line[], k: number, color = CHALK) => { chalk(g, lines, w * k + 2.2, 1, 1, dark); chalk(g, lines, w * k, 1, 1, color); };
    if (m.last) for (const [i, s] of [m.last.from, m.last.to].entries()) {
      const { x, y } = box(s), e = cell * 0.05, l = cell * (i ? 0.24 : 0.15), a = x + e, b = y + e, c = x + cell - e, d = y + cell - e;
      g.fillStyle = i ? 'rgba(226,170,86,.34)' : 'rgba(226,170,86,.22)'; g.fillRect(x, y, cell, cell);
      chalk(g, [[a, b + l, a, b, a + l, b], [c - l, b, c, b, c, b + l], [c, d - l, c, d, c - l, d], [a + l, d, a, d, a, d - l]], w * 0.8);
    }
    if (m.selected) { const { x, y } = box(m.selected), e = cell * 0.05; g.fillStyle = 'rgba(226,170,86,.4)'; g.fillRect(x, y, cell, cell); twice([[x + e, y + e, x + cell - e, y + e, x + cell - e, y + cell - e, x + e, y + cell - e, x + e, y + e]], 1.1); }
    for (const t of m.targets) {
      const { x, y } = box(t.square), cx = x + cell / 2, cy = y + cell / 2;
      if (t.capture) {
        const r = cell * 0.44;
        twice([0, 1, 2, 3].map((i) => ring(cx, cy, r, i / 4 + 0.035, 0.18, 10)), 1.3);
        twice([0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2; return [cx + Math.sin(a) * r * 0.86, cy - Math.cos(a) * r * 0.86, cx + Math.sin(a) * r * 1.1, cy - Math.cos(a) * r * 1.1]; }), 1.3);
      } else { g.fillStyle = dark; g.beginPath(); g.arc(cx, cy, cell * 0.135, 0, 7); g.fill(); chalk(g, [[cx, cy, cx + 0.01, cy]], cell * 0.19); }
    }
    // Not before the piece that gives it has arrived; checkScene closes the circle.
    if (m.check && !this.busy()) {
      const { x, y } = box(m.check), cx = x + cell / 2, cy = y + cell / 2;
      twice([ring(cx, cy, cell * 0.485)], 1.3, '#ffe2a6');
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; twice([[cx + Math.cos(a) * cell * 0.5, cy + Math.sin(a) * cell * 0.5, cx + Math.cos(a) * cell * 0.6, cy + Math.sin(a) * cell * 0.6]], 0.9, '#ffe2a6'); }
    }
    if (m.focus) { const { x, y } = box(m.focus), e = cell * 0.09, l = cell * 0.2; twice([[x + e, y + e + l, x + e, y + e, x + e + l, y + e], [x + cell - e - l, y + cell - e, x + cell - e, y + cell - e, x + cell - e, y + cell - e - l]], 0.8); }
  }

  // ------------------------------------------------------------------ for a while
  /** Draws something from `t` for `dur` ms. In screen units; `u` runs evenly. */
  protected fx(s: Scene, t: number, dur: number, draw: Fx['draw'], over = false) {
    const f: Fx = { draw, u: 0, on: false }, list = over ? this.over_ : this.under_;
    list.push(f);
    s.tween(t, dur, (_, u) => {
      f.u = u; f.on = u < 1;
      if (u >= 1) for (const k of ['under_', 'over_'] as const) this[k] = this[k].filter((o) => o !== f);
    }, linear);
  }
  /** Draws in a square of 100 by 100 with its foot at x, y; 100 units are `k` pixels. */
  protected stand(g: G, x: number, y: number, k: number, fn: () => void, turn = 0) { g.save(); g.translate(x, y); g.rotate(turn); g.scale(k / 100, k / 100); g.translate(-50, -FOOT); fn(); g.restore(); }

  protected arrange() {
    const i = this.printing ? { top: 10, left: 0, right: 0, bottom: 24 } : this.host.insets(), key = `${this.W} ${this.H} ${Object.values(i)} ${Object.values(this.place)}`;
    if (key === this.roomKey) return this.room;
    this.roomKey = key;
    const wide = this.W > this.H, max = this.place.cell * 6.2;
    // On a very wide floor the things stay near the board.
    const x0 = Math.max(i.left, wide ? this.place.x - max : 0), x1 = Math.min(this.W - i.right, wide ? this.place.x + this.place.cell * 8 + max : this.W);
    return (this.room = arrange({ x0, y0: i.top, x1, y1: this.H - i.bottom }, this.place));
  }
  /** The actor's place that looks like this point of the floor. */
  protected offBoard(x: number, y: number) {
    const { x: x0, y: y0, cell, flipped } = this.place, u = (x - x0) / cell - 0.5, v = (y - y0) / cell - 0.5 - (FOOT / 100 - 0.5);
    return { file: flipped ? 7 - u : u, rank: flipped ? v : 7 - v };
  }
  protected pose(ply: number): Pose { let p = this.poses.get(ply); if (!p) this.poses.set(ply, (p = { hop: 0, alpha: 1, back: 0 })); return p; }
  protected remembered() {
    this.many.clear();
    const n = { w: 0, b: 0 };
    this.folk = [];
    for (const { beat } of this.traces) {
      this.many.set(beat.id, (this.many.get(beat.id) ?? 0) + 1);
      const kind = becomes(beat), color = beat.capture!.id[0] as Color;
      if (kind === 'frog' || kind === 'swan') this.folk.push({ ply: beat.ply, id: beat.capture!.id, color, type: beat.capture!.type, kind, seat: n[color]++ });
    }
  }
  protected reset() {
    this.under_ = []; this.over_ = []; this.poses.clear(); this.fin = FIN(); this.sweep = this.guest = null; this.leaf = 0; this.writing = 1;
    this.draught = [0, 0, 0, 0]; this.stir = [0, 0, 0]; this.smoke = [1, 1, 1, 1];
    this.flame = this.flame.map((v) => (v > 0.5 ? 1 : 0));
    Object.assign(this.bird, { turn: 0, shutL: 0, shutR: 0, up: 0, own: false });
  }
  protected print(on: boolean) { this.printing = on; this.roomKey = ''; }
  protected spot(what: Spot['what'], n = 0) { return this.arrange().spots.find((s) => s.what === what && s.n === n)!; }

  private paintSpot(g: G, o: Spot) {
    const { k } = o, i = o.n;
    if (o.what === 'candle') {
      const lit = this.flame[i]!, burnt = Math.min(0.42, this.past.length * 0.0042);
      if (lit > 0.5) { const l = g.createRadialGradient(o.x, o.y - k * 0.5, 0, o.x, o.y - k * 0.5, k * 1.5); l.addColorStop(0, 'rgba(236,190,112,.17)'); l.addColorStop(1, 'rgba(236,190,112,0)'); g.fillStyle = l; g.fillRect(o.x - k * 1.5, o.y - k * 2, k * 3, k * 3); }
      this.stand(g, o.x, o.y, k, () => candle(g, Math.max(0.08, [0.95, 0.62, 0.8, 0.52][i]! - burnt), lit, this.draught[i], this.smoke[i]));
    }
    if (o.what === 'jar') this.stand(g, o.x, o.y, k, () => jar(g, JARS[i]!, this.stir[i], this.marked === i), Math.sin(this.stir[i]! * 40) * 0.06 * this.stir[i]!);
    if (o.what === 'book') this.stand(g, o.x, o.y, k, () => book(g, this.page, this.leaf));
    if (o.what === 'owl') {
      const b = this.bird;
      if (!b.own) { const last = this.past.at(-1), c = last && centre(this.place, ...fileRank(last.to)), d = c ? Math.hypot(c.x - o.x, c.y - o.y + k * 0.6) : 1; b.dx = c ? (c.x - o.x) / d : 0; b.dy = c ? (c.y - o.y + k * 0.6) / d : 0.4; }
      this.stand(g, o.x, o.y, k, () => owl(g, b.dx, b.dy, b.turn, b.shutL, b.shutR, b.up));
    }
    if (o.what === 'wand') {
      if (this.written >= 0) chalk(g, put(PICTURES[this.written]!, o.x + k * 0.05, o.y - k * 0.3, k * (this.written === 2 ? 0.3 : 0.34)), Math.max(1.6, k * 0.045), this.writing, 0.92);
      const free = this.written >= 0 && this.writing >= 1;
      this.stand(g, o.x + (this.writing < 1 ? this.wandAt.x : free ? k * 0.5 : 0), o.y + (this.writing < 1 ? this.wandAt.y : 0), k, () => { g.translate(50, FOOT); wand(g); }, this.wandAt.turn);
    }
  }
  private paintFolk(g: G, f: Folk) {
    const at = this.arrange().seat(f.color, f.seat), p = this.pose(f.ply);
    if (p.alpha <= 0) return;
    g.save(); g.globalAlpha *= p.alpha;
    this.stand(g, at.x, at.y - p.hop * at.k, at.k * (f.kind === 'swan' ? 1.12 : 1), () => {
      if (p.back > 0) { g.translate(50, FOOT); g.scale(Math.abs(Math.cos(p.back * Math.PI)), 1); g.translate(-50, -FOOT); }
      if (p.back > 0.5) drawPiece(g, f.type, f.color); else THING[f.kind].paint(g, SIDE[f.color], { ...p, was: f.type });
    });
    g.restore();
  }
  /** 0 = every candle burns, 1 = none. */
  protected get dark() { return 1 - this.flame.reduce((a, b) => a + b, 0) / this.flame.length; }
  protected paintUnder(g: G, place: Place) {
    const { W, H } = this, { x, y, cell } = place, d = this.dark;
    if (d > 0.01) { g.fillStyle = `rgba(12,18,22,${d * 0.4})`; g.beginPath(); g.rect(-9, -9, W + 18, H + 18); g.rect(x, y + cell * 8, cell * 8, -cell * 8); g.fill(); g.fillStyle = `rgba(12,18,22,${d * 0.13})`; g.fillRect(x, y, cell * 8, cell * 8); }
    for (const m of this.chalkMarks) chalk(g, [ring(m.x, m.y, m.r, m.seed, 0.92)], 2, 1, 0.55);
    const list: { y: number; draw(): void }[] = this.arrange().spots.map((s) => ({ y: s.y, draw: () => this.paintSpot(g, s) }));
    for (const f of this.folk) { const s = this.room.seat(f.color, f.seat); list.push({ y: s.y, draw: () => this.paintFolk(g, f) }); }
    list.sort((a, b) => a.y - b.y);
    for (const l of list) l.draw();
    const { x0, x1, y: fy } = this.room.floor;
    if (this.guest) this.stand(g, mix(x0 - cell, x1 + cell, this.guest.x), fy, cell * 0.62, () => mouse(g, this.guest!.step));
    if (this.sweep) { g.save(); g.globalAlpha *= this.sweep.alpha; this.stand(g, mix(x0, x1, this.sweep.x), fy, cell * 1.1, () => broom(g, this.sweep!.bend), this.sweep.bend * 0.16); g.restore(); }
    if (this.fin.ring > 0) this.paintFinRing(g, place);
    for (const f of this.under_) if (f.on) f.draw(g, f.u);
  }
  protected paintOver(g: G, _place: Place) { for (const f of this.over_) if (f.on) f.draw(g, f.u); }
  private paintFinRing(g: G, { cell }: Place) {
    const k = this.king(this.fin.color);
    if (!k) return;
    const c = this.at(k), u = this.fin.ring;
    chalk(g, [ring(c.x, c.y, cell * 0.62, 0.1), ring(c.x, c.y, cell * 0.72, 0.4), ...Array.from({ length: 16 }, (_, i): Line => { const a = (i / 16) * Math.PI * 2; return [c.x + Math.cos(a) * cell * 0.76, c.y + Math.sin(a) * cell * 0.76, c.x + Math.cos(a) * cell * 0.86, c.y + Math.sin(a) * cell * 0.86]; })], cell * 0.05, u);
  }

  // ------------------------------------------------------------------ people, and what they are becoming
  protected paintActor(g: G, place: Place, a: Actor) {
    const o = a.own, { cell } = place, fin = this.fin;
    if (a.type === 'k' && fin.how && (fin.how === 'even' || a.color === fin.color)) return this.paintEnd(g, place, a);
    if (o.sink) {
      // Down through a door in the floor: cut off at the feet.
      const c = centre(place, a.file, a.rank), y = c.y + 0.4 * cell;
      g.save(); g.beginPath(); g.rect(c.x - cell, y - cell * 2, cell * 2, cell * 2); g.clip(); g.translate(0, o.sink * cell); super.paintActor(g, place, a); g.restore();
      return;
    }
    if (o.kind === undefined) {
      super.paintActor(g, place, a);
      if (o.hat) this.paintHat(g, place, a);
      return;
    }
    if (a.alpha <= 0) return;
    const kind = KINDS[o.kind]!, c = centre(place, a.file, a.rank), k = 1 + a.lift * 0.2, turn = o.turn ?? 0;
    g.save(); g.globalAlpha *= a.alpha;
    g.translate(c.x, c.y + (FOOT / 100 - 0.5 - a.lift * 0.32) * cell);
    g.rotate(a.lean); g.scale((a.sx * k * cell) / 100, (a.sy * k * cell) / 100); g.translate(-50, -FOOT);
    if (turn >= 0.995) THING[kind].paint(g, SIDE[a.color], { was: a.type, dx: o.dx ?? 0, shut: o.shut ?? 0, cross: !!o.cross, jump: o.jump ?? 0, mouth: o.mouth ?? 0 });
    else if (turn > 0.01) paintBetween(g, a.type, a.color, kind, turn, o.first ?? 1);
    else { drawPiece(g, a.type, a.color, this.look(a)); THING[kind].first(g, SIDE[a.color], o.first ?? 0, a.type === 'q' || a.type === 'k' || a.type === 'r' ? { x0: 20, x1: 80, y0: 22, y1: 86 } : { x0: 26, x1: 75, y0: 14, y1: 86 }); }
    g.restore();
  }
  /** The hat of a pawn that is about to be more: `hat` 1 fits, 3 reaches the floor; `up` lifts it off. */
  private paintHat(g: G, place: Place, a: Actor) {
    const { hat: k = 1, up = 0 } = a.own, c = centre(place, a.file, a.rank), { cell } = place;
    g.save(); g.translate(c.x, c.y + (FOOT / 100 - 0.5 - a.lift * 0.32) * cell); g.rotate(a.lean); g.scale(cell / 100, cell / 100);
    g.globalAlpha *= clamp((1 - up) * 3);
    g.translate(up * 34, mix(-58, 3, clamp((k - 1) / 2.4)) - up * 95); g.rotate(-0.13 * clamp(3.4 - k) + up * 1.3 + (a.own.tilt ?? 0)); g.scale(k * (1 - up * 0.6), k * (1 - up * 0.6) * (1 + (a.own.puff ?? 0)));
    hat(g, SIDE[a.color], 6 / k);
    g.restore();
  }
  private paintEnd(g: G, place: Place, a: Actor) {
    const f = this.fin, { cell } = place, c = centre(place, a.file, a.rank), y = c.y + (FOOT / 100 - 0.5) * cell, s = SIDE[a.color];
    this.stand(g, c.x, y, cell, () => {
      if (f.how === 'toad') {
        g.translate(50, FOOT); g.rotate(a.lean); g.scale(1 / Math.sqrt(f.sy), f.sy); g.translate(-50, -FOOT);
        if (f.turn <= 0.01) { drawPiece(g, 'k', a.color); if (f.look.jump) THING[f.kind].first(g, s, f.look.jump, { x0: 20, x1: 80, y0: 24, y1: 86 }); }
        else if (f.turn < 0.995) paintBetween(g, 'k', a.color, f.kind, f.turn, 1);
        else {
          THING[f.kind].paint(g, s, { ...f.look, jump: 0, was: 'k' });
          if (f.kind !== 'frog') { g.translate(50, f.kind === 'turnip' ? 14 : f.kind === 'teacup' ? 43 : 26); wears(g, s, 'k'); }
        }
      } else if (f.how === 'door') {
        const u = f.door, open = clamp(u * 2 - 1), gone = f.away;
        chalk(g, [[14, 93, 14, 5, 86, 5, 86, 93, 14, 93], [74, 50, 78, 50]], 4, clamp(u * 2), 1 - 0.55 * clamp(gone * 2 - 1));
        if (open > 0.01 && gone < 1) { g.fillStyle = '#141a1a'; g.fillRect(17, 8, 66 * open * (1 - clamp(gone * 2 - 1)), 82); }
        // He makes himself small enough for it first.
        if (gone < 0.5) { const k = 1 - 0.3 * clamp(u * 1.6) - gone * 0.7; g.save(); if (gone > 0.02) { g.beginPath(); g.rect(17, 0, 66, 90); g.clip(); } g.globalAlpha *= clamp((0.5 - gone) * 5); g.translate(50, FOOT - gone * 26); g.scale(k, k); g.translate(-50, -FOOT); drawPiece(g, 'k', a.color); g.restore(); }
        if (gone > 0.4) { g.save(); g.globalAlpha *= clamp((gone - 0.4) * 5); g.translate(82, 92); g.rotate(0.42); g.scale(0.9, 0.9); wears(g, s, 'k'); g.restore(); }
      } else if (f.how === 'stone') {
        const top = 90 - 90 * f.stone;
        drawPiece(g, 'k', a.color);
        g.save(); g.beginPath(); g.rect(-30, top, 160, 130 - top); g.clip();
        stone(g, a.color);
        g.restore();
        if (f.stone > 0.02 && f.stone < 1) chalk(g, [[8, top, 30, top + 2, 50, top - 1, 72, top + 2, 92, top]], 3.4);
      } else {
        drawPiece(g, 'k', a.color);
        if (f.even > 0) { const o = SIDE[a.color === 'w' ? 'b' : 'w'], p = painter(g, o, 5.4); g.save(); g.translate(50, 16); g.scale(f.even, f.even); g.translate(-50, -16); p.solid('M46.500 5H53.500V11H60.500V18H53.500V27H46.500V18H39.500V11H46.500Z', a.color === 'w' ? o.seam : o.fill[0]); g.restore(); }
      }
    }, f.how === 'toad' ? 0 : a.lean);
  }
}
/** A king of slate, with moss where one would lean. */
function stone(g: G, color: Color) {
  const c = color === 'w' ? ['#c5cbbf', '#828d84', '#5e6a62'] : ['#6d776f', '#3a4540', '#99a498'], p = painter(g, { ...SIDE[color], fill: [c[0]!, c[0]!, c[1]!], line: '#222b28' }, 6);
  p.solid(BODY.k, c[0]); p.solid('M46.500 5H53.500V11H60.500V18H53.500V27H46.500V18H39.500V11H46.500Z', c[0]);
  p.seam('M25 65Q50 57 75 65M25 75Q50 69 75 75M38 34L44 44L40 52M66 80L62 72', 2.4, c[1]);
  for (const [x, y, r] of [[24, 83, 5], [31, 85, 4], [70, 84, 4], [80, 31, 4], [74, 29, 3], [18, 45, 3]] as const) p.dot(x, y, r, '#7b8a58');
  p.solid(twinkle(50, 69, 0.1), c[1], 0);
}
/** What the scene of a capture needs to know about it. */
export const fate = (b: Beat) => ({ kind: becomes(b), index: KINDS.indexOf(becomes(b)) });
