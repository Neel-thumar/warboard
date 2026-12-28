/** The Last Train: a network map on a station wall, late in the evening. Every move lays a line on it, and the lines stay. */
import type { Beat, Color, Gesture, PieceState, PieceSymbol, Result, Square } from '@chess/core';
import { FOOT, FlatWorld, centre, fileRank, type Actor, type G, type Place, type Trace } from '../kit/flat';
import { clamp, linear, mix, rng, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace } from '../types';
import { castle, move, gesture, answer } from './acts';
import { capture, paintDamaged } from './captures';
import { arrive, check, end, promote } from './finale';
import { BAND, FACE, paintGhost, paintMap, planOf, type Plan } from './map';
import { Track, drawLeg, drawStations, network, runsOf, strength, type Leg, type Pt } from './net';
import { CREAM, GREEN, INK, OCHRE, RED, drawLamp, drawPiece } from './pieces';
import { Sound } from './sound';
import { Yard } from './yard';

/** Something that is only there during a scene. `u` runs from 0 to 1. */
type Prop = { u: number; over: boolean; draw(g: G, u: number): void };

export class RailWorld extends FlatWorld {
  readonly frameRoom = BAND + 0.03;
  declare place: Place; declare actors: Map<string, Actor>; declare cam: { x: number; y: number; k: number };
  declare past: readonly Beat[]; declare result: Result | null; declare dirty: boolean; declare time: number; declare W: number; declare H: number;
  readonly sound: Sound;
  readonly yard: Yard;
  plan!: Plan;
  legs: Leg[] = [];
  /** How much of the newest line is laid. */
  grow = 1;
  /** After the game: how many lines have gone dark, and how far the finished map is printed, 0..1. */
  out = 0; printed = 0;
  /** The lights of the station go down, 0..1; then only the lamps are seen, and `lamps` of them are still burning. */
  night = 0; lamps = 1;
  /** A kind of line picked in the legend, and how clearly it stands out. */
  focus: { type: PieceSymbol | Color; k: number } | null = null;
  /** When the mover stands on its square; later than the moment its victim is touched. */
  arrival = 0;
  /** The player has carried the mover there by hand. */
  byHand = false;
  /** A strip pasted over the timetable: words and where it is, 0 = middle of the board, 1 = at its upper rule. */
  strip: { text: string; k: number; at: number } | null = null;
  private readonly props = new Set<Prop>();
  private kept: { key: string; c: HTMLCanvasElement } | null = null;
  private posing = false;
  private taken = new Map<string, number>();

  constructor(override readonly host: Host) {
    super(host);
    this.sound = new Sound(host);
    this.yard = new Yard(this);
    void Promise.all([document.fonts?.load(`700 16px ${FACE}`), document.fonts?.load(`800 16px ${FACE}`), document.fonts?.load(`500 16px ${FACE}`)]).then(() => this.repaint(), () => {});
  }

  // ----- helpers made public for the scenes -----
  override get calm() { return super.calm; }
  override at(a: { file: number; rank: number }) { return super.at(a); }
  override on(s: Square) { return super.on(s); }
  override king(c: Color) { return super.king(c); }
  override near(s: Square, d = 1) { return super.near(s, d); }
  override fade(s: Scene, a: Actor, to: Square, t: number, dur: number) { super.fade(s, a, to, t, dur); }
  override leaveTrace(beat: Beat) { super.leaveTrace(beat); }
  override look_(s: Scene, t: number, dur: number, to: Pt | null, k = 1) { super.look_(s, t, dur, to, k); }
  override drawSprite(g: G, a: Pick<Actor, 'type' | 'color'>, cell: number, look?: number) { super.drawSprite(g, a, cell, look ?? this.look(a as Actor)); }
  ambient() { return this.scenes.start(true); }
  get view() { return { cell: this.place.cell, to: (p: Pt): Pt => centre(this.place, p.x, p.y) }; }
  /** Which way something goes on the screen: -1 left, 1 right. */
  sideways(from: number, to: number) { return (Math.sign(to - from) || 1) * (this.place.flipped ? -1 : 1); }
  prop(s: Scene, t: number, dur: number, draw: Prop['draw'], over = false) {
    const p: Prop = { u: 0, over, draw };
    s.call(t, () => { this.props.add(p); });
    s.tween(t + 0.01, dur, (_, u) => { p.u = u; if (u >= 1) this.props.delete(p); }, linear);
  }
  /** The lines of the move that is being played. */
  get fresh() { const n = this.past.length; return this.legs.filter((l) => l.ply === (this.past[n - 1]?.ply ?? 0)); }

  // ----- art -----
  protected paintGround(g: G, W: number, H: number, place: Place) {
    this.plan = planOf(W, H, place, this.host.insets(), this.posing);
    paintMap(g, W, H, place, this.plan);
  }
  override resize(w: number, h: number, dpr: number) {
    super.resize(w, h, dpr);
    this.plan = planOf(w, h, this.place, this.host.insets(), false);
    this.kept = null;
  }
  piece(g: G, type: PieceSymbol, color: Color, look: number) { drawPiece(g, type, color, look); }
  protected override look(a: Actor) {
    return (a.own?.act ? 1 : 0) + (a.id && a.id[1] === 'p' && a.type !== 'p' ? 20 : a.id && (this.taken.get(a.id) ?? 0) >= 3 ? 10 : 0);
  }
  protected paintTrace(g: G, t: Trace) {
    const here = this.traces.filter((o) => o.square === t.square), n = here.indexOf(t), [f, r] = fileRank(t.square);
    paintGhost(g, t.beat.capture!.type, t.beat.capture!.id[0] === 'b', n, n === here.length - 1, (f + r) % 2 === 0, this.place.cell < 50 && !this.posing);
  }
  protected paintMarks(g: G, m: Marks, { cell }: Place, box: (s: Square) => Pt) {
    if (m.last) for (const s of [m.last.from, m.last.to]) { const { x, y } = box(s); g.fillStyle = 'rgba(222,170,74,.4)'; g.fillRect(x, y, cell, cell); }
    if (m.check) {
      const { x, y } = box(m.check), w = Math.max(2, cell * 0.05);
      g.fillStyle = 'rgba(165,71,58,.26)'; g.fillRect(x, y, cell, cell);
      g.strokeStyle = RED; g.lineWidth = w; g.strokeRect(x + w / 2, y + w / 2, cell - w, cell - w); g.lineWidth = w * 0.5; g.strokeRect(x + w * 1.9, y + w * 1.9, cell - w * 3.8, cell - w * 3.8);
    }
    if (m.selected) {
      const { x, y } = box(m.selected), w = Math.max(2.5, cell * 0.06);
      g.fillStyle = 'rgba(63,107,84,.3)'; g.fillRect(x, y, cell, cell); g.strokeStyle = GREEN; g.lineWidth = w; g.strokeRect(x + w / 2, y + w / 2, cell - w, cell - w);
    }
    if (m.focus) {
      const { x, y } = box(m.focus), w = Math.max(2, cell * 0.04);
      g.strokeStyle = INK; g.lineWidth = w; g.setLineDash([cell * 0.14, cell * 0.09]); g.strokeRect(x + w, y + w, cell - w * 2, cell - w * 2); g.setLineDash([]);
    }
  }
  /** Lines, then the squares one may go to, then what drives about. All of it passes behind the pieces. */
  protected override paintUnder(g: G, place: Place) {
    this.paintNet(g);
    if (this.marks && !this.result && !this.posing) for (const t of this.marks.targets) {
      const c = this.at({ file: fileRank(t.square)[0], rank: fileRank(t.square)[1] }), { cell } = place;
      g.beginPath();
      if (t.capture) {
        // A square frame with open sides: the crossing is closed there.
        const r = cell * 0.44, l = cell * 0.2;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { g.moveTo(c.x + sx * r, c.y + sy * (r - l)); g.lineTo(c.x + sx * r, c.y + sy * r); g.lineTo(c.x + sx * (r - l), c.y + sy * r); }
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = CREAM; g.lineWidth = cell * 0.13; g.stroke(); g.strokeStyle = GREEN; g.lineWidth = cell * 0.085; g.stroke();
      } else { g.arc(c.x, c.y, cell * 0.15, 0, 7); g.fillStyle = GREEN; g.fill(); g.strokeStyle = CREAM; g.lineWidth = Math.max(1.5, cell * 0.035); g.stroke(); }
    }
    if (!this.posing) this.yard.paint(g);
    for (const p of this.props) if (!p.over) { g.save(); p.draw(g, p.u); g.restore(); }
  }
  protected override paintOver(g: G, place: Place) {
    if (this.night > 0) this.paintNight(g, place);
    for (const p of this.props) if (p.over) { g.save(); p.draw(g, p.u); g.restore(); }
    if (this.strip) this.paintStrip(g, place);
    if (!this.posing) this.yard.paintOver(g);
  }
  /** Everything lies in the dark, evenly. Whoever has a lamp has left it on; they go out one after another. */
  private paintNight(g: G, place: Place) {
    // This canvas lies over the printed map and is empty between the pieces: shade what stands here lightly, the paper beneath it more.
    g.save();
    for (const [how, a] of [['source-atop', 0.42], ['destination-over', 0.74]] as const) { g.globalCompositeOperation = how; g.fillStyle = `rgba(24,35,62,${a * this.night})`; g.fillRect(-9, -9, this.W + 18, this.H + 18); }
    g.restore();
    const all = [...this.actors.values()].sort((a, b) => Number(a.type === 'k') - Number(b.type === 'k') || rng(a.id)() - rng(b.id)()), n = all.length, k = place.cell / 100;
    all.forEach((a, i) => {
      const left = clamp(this.lamps * n - (n - 1 - i));
      if (left <= 0 || a.alpha < 0.5) return;
      const b = boxOf(this, a);
      g.save(); g.translate(b.x, b.y); g.rotate(a.lean); g.scale(k, k); g.translate(-50, -FOOT); g.globalAlpha = this.night * left; drawLamp(g, a.type, a.color); g.restore();
    });
  }
  private paintStrip(g: G, { x, y, cell }: Place) {
    const { text, k, at } = this.strip!, w = cell * mix(7.2, 5.4, at), h = cell * mix(0.74, 0.44, at), cx = x + cell * 4, cy = mix(y + cell * 4, y - BAND * cell * 0.5, at);
    g.save(); g.beginPath(); g.rect(cx - w / 2 - 3, cy - h, (w + 6) * k, h * 2); g.clip();
    g.fillStyle = RED; g.fillRect(cx - w / 2, cy - h / 2, w, h); g.strokeStyle = CREAM; g.lineWidth = Math.max(1, h * 0.05); g.strokeRect(cx - w / 2 + h * 0.1, cy - h * 0.4, w - h * 0.2, h * 0.8);
    let size = h * 0.44; g.font = `700 ${size}px ${FACE}`; size *= Math.min(1, (w * 0.9) / g.measureText(text).width);
    g.font = `700 ${size}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = CREAM; g.fillText(text, cx, cy + size * 0.36);
    g.restore();
  }
  private paintNet(g: G) {
    if (!this.legs.length) return;
    const plain = this.grow >= 1 && !this.out && !this.focus && (this.printed === 0 || this.printed === 1) && this.cam.k === 1 && !this.posing;
    if (!plain) return this.drawNet(g);
    const { x, y, cell, flipped } = this.place, key = [this.past.length, this.past.at(-1)?.san, x, y, cell, flipped, this.dpr, this.printed].join(), px = Math.round(cell * 8.6 * this.dpr), o = cell * 0.3;
    if (this.kept?.key !== key) {
      const c = this.kept?.c ?? document.createElement('canvas');
      c.width = c.height = px;
      const k = c.getContext('2d')!;
      k.setTransform(this.dpr, 0, 0, this.dpr, (o - x) * this.dpr, (o - y) * this.dpr);
      this.drawNet(k);
      this.kept = { key, c };
    }
    g.drawImage(this.kept.c, x - o, y - o, px / this.dpr, px / this.dpr);
  }
  private drawNet(g: G) {
    const last = this.past.at(-1)?.ply ?? 0, now = last - 1 + this.grow, n = this.legs.length, { view, focus } = this, done = this.posing ? 1 : this.printed;
    const k = this.legs.map((l, i) => {
      let v = mix(strength(now - l.ply), 1, done);
      if (this.out && i < this.out * n) v = mix(0.1, 1, done);
      if (focus) v = mix(v, l.type === focus.type || l.color === focus.type ? 1 : 0.14, focus.k);
      return v;
    });
    // The clear ones lie on top.
    const order = this.legs.map((_, i) => i).sort((a, b) => k[a]! - k[b]! || a - b);
    for (const i of order) { const l = this.legs[i]!; drawLeg(g, view, l, k[i]!, l.ply === last ? (this.calm && this.grow < 1 ? 1 : this.grow) : 1); }
    drawStations(g, view, this.legs, mix(0.5, 1, done), this.grow < 0.98 ? n - this.fresh.length : n);
  }
  override paintActor(g: G, place: Place, a: Actor) {
    if (a.alpha > 0 && paintDamaged(this, g, place, a)) return;
    super.paintActor(g, place, a);
  }

  // ----- scenes -----
  protected override reset() {
    this.props.clear(); this.legs = network(runsOf(this.past)); this.grow = 1; this.out = 0; this.printed = 0; this.night = 0; this.lamps = 1; this.strip = null; this.focus = null; this.careers();
    this.yard.reset();
  }
  private careers() { this.taken = new Map(this.past.filter((b) => b.capture).map((b) => [b.id, b.hero.taken.length])); }
  override play(beat: Beat, after: PieceState[], pace: Pace) {
    this.yard.woken(true);
    this.legs = network(runsOf([...this.past, beat]));
    this.grow = pace === 'instant' || !this.actors.has(beat.id) ? 1 : 0;
    super.play(beat, after, pace);
    const settled = () => { this.grow = 1; this.careers(); this.dirty = true; };
    if (this.act && this.grow < 1) this.act.call(this.act.end + 2, settled); else settled();
  }
  protected moveScene(s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }) { return move(this, s, a, beat, pace, from); }
  protected captureScene(s: Scene, v: Actor, by: Actor, beat: Beat, t: number, pace: Pace) { capture(this, s, v, by, beat, t, pace); }
  protected castleScene(s: Scene, rook: Actor, beat: Beat, _t: number, pace: Pace) { castle(this, s, rook, beat, pace); }
  protected promoteScene(s: Scene, a: Actor, beat: Beat, _t: number, pace: Pace) { promote(this, s, a, beat, this.arrival + 40, pace); }
  protected override checkScene(s: Scene, king: Actor, beat: Beat, _t: number, pace: Pace) { check(this, s, king, beat, beat.promotion ? s.end : this.arrival, pace); }
  protected endScene(s: Scene, result: Result, king: Actor | undefined, t: number, pace: Pace) { end(this, s, result, king, t, pace); }
  protected arriveScene(s: Scene, actors: Actor[], pace: Pace) { arrive(this, s, actors, pace); }
  gesture(color: Color, g: Gesture) { const k = this.king(color); if (k && !this.busy() && !this.result) gesture(this, k, g); }

  // ----- between the moves -----
  protected override life(dt: number) { return this.yard.live(dt, this.scenes.active()); }
  protected touchPiece(a: Actor) { this.yard.woken(true); answer(this, a); return true; }
  protected touchScenery(x: number, y: number) { this.yard.woken(true); return this.yard.touch(x, y); }
  protected override overScenery(x: number, y: number) { return !!this.yard.hit(x, y); }
  override hover(x: number, y: number) { this.yard.woken(); return super.hover(x, y); }
  override mark(m: Marks) { this.yard.woken(); super.mark(m); }
  override drag(to: { from: Square; x: number; y: number } | null) { this.yard.woken(true); super.drag(to); }

  // ----- the finished map -----
  override async poster() {
    this.posing = true;
    try { return await super.poster(); } finally { this.posing = false; this.plan = planOf(this.W, this.H, this.place, this.host.insets(), false); }
  }
  protected override dressPoster(g: G) { this.yard.paint(g); }
  override dispose() { this.sound.dispose(); this.kept = null; super.dispose(); }
}
/** The corner of a piece's box on the screen, for things drawn relative to it in units of 100. */
export const boxOf = (w: RailWorld, a: Actor) => { const c = w.at(a), { cell } = w.place; return { x: c.x, y: c.y + (FOOT / 100 - 0.5 - a.lift * 0.32) * cell, cell }; };
export { Track, OCHRE };
