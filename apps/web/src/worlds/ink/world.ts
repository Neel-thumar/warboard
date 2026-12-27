/** The director: who moves, when, and what stays on the paper. */
import type { Beat, PieceState, PieceSymbol, Result, Square } from '@chess/core';
import { pieceValue } from '@chess/core';
import {
  clamp, inCubic, inOut, inQuad, linear, mix, outCubic, outQuad, outQuint, ring, rng, Scenes, thereAndBack, type Ease, type Scene,
} from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { freeMesh, mesh, type Mesh, type Stroke } from './brush';
import { figure, GAIT } from './figures';
import { Painter, type Bloom, type Damp, type Land, type Path, type Print } from './painter';
import { centre, growth, layout, pathOf, pathTrace, rowOfSquares, splash, squareAt, unfinished, type Growth, type Layout } from './scroll';

type Actor = {
  id: string; color: 'w' | 'b'; type: PieceSymbol; square: Square;
  x: number; y: number; seed: number; size: number; turn0: number;
  prog: number; lean: number; stretch: number; turn: number; melt: number; wet: number; dry: number; tone: number;
  run?: Print['run'];
  held?: { x: number; y: number; lean: number };
};
/** Something painted on the scroll itself: strokes, or a stain. */
type Mark = { print?: Print; bloom?: Bloom; land?: Land; ground?: boolean };

const FOOT = 0.43;
const REACH: Record<PieceSymbol, Ease> = { p: outCubic, n: inOut, b: outQuint, r: inOut, q: inOut, k: inOut };
const NO_MARKS: Marks = { selected: null, targets: [], last: null, check: null, focus: null };

export class InkWorld implements World {
  private canvas = document.createElement('canvas');
  private painter: Painter;
  private scenes = new Scenes();
  private lay: Layout = layout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 }, false);
  private dpr = 1;
  private actors = new Map<string, Actor>();
  private figures = new Map<string, Mesh>();
  /** Dry ink, kept as a list too, so that a new size can repaint it. */
  private dry: Mark[] = [];
  private toDry: Mark[] = [];
  private wet: Mark[] = [];
  private damp: Damp[] = [];
  /** Where a dragged figure was let go, for the move that may follow in the same moment. */
  private dropped?: { from: Square; x: number; y: number };
  private touches: { x: number; y: number }[] = [];
  private pieces: PieceState[] = [];
  private past: readonly Beat[] = [];
  private marks: Marks = NO_MARKS;
  private markMesh?: Mesh;
  private sealMesh?: Mesh;
  private markProg = 1;
  private sealProg = 0;
  private sealOn: Square | null = null;
  /** While a scene plays, the marks of the move wait for it. */
  private hush = false;
  private open = 1;
  private dirty = true;
  private repaint = true;
  private idle = 5000;
  private chance = rng('idle');

  constructor(private readonly host: Host) {
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    this.painter = new Painter(this.canvas);
    host.root.append(this.canvas);
    this.canvas.setAttribute('aria-hidden', 'true');
  }

  // ---- What is on the scroll -------------------------------------------------------------------

  private get s() { return this.lay.s; }
  private foot(sq: Square) {
    const c = centre(this.lay, sq);
    return { x: c.x, y: c.y + FOOT * this.s };
  }
  private figureMesh(a: Actor) {
    const key = a.color + a.type;
    let m = this.figures.get(key);
    if (!m) this.figures.set(key, (m = mesh(this.painter.gl, figure(a.type, a.color))));
    return m;
  }
  private print(strokes: Stroke[], x: number, y: number, scale: number, seed: number): Mark {
    return { print: { mesh: mesh(this.painter.gl, strokes), x, y, scale, seed } };
  }
  private grown(g: Growth, seed: number): Mark { return 'land' in g ? { land: g.land } : this.print(g.strokes, g.x, g.y, g.scale, seed); }
  private free(list: Mark[]) {
    for (const m of list) if (m.print) freeMesh(this.painter.gl, m.print.mesh);
  }

  private ground(): Mark[] {
    const { x, y, s } = this.lay;
    return Array.from({ length: 8 }, (_, row) => ({ ...this.print(rowOfSquares(row), x, y + row * s, s, row), ground: true }));
  }
  private old(): Mark[] { return unfinished(this.lay).map((g, i) => this.grown(g, i + 40)); }

  /** Everything a move leaves for ever. The same beat always gives the same marks. */
  private traces(beat: Beat, nth: number) {
    const { lay, s } = this;
    const from = this.foot(beat.from);
    const to = this.foot(beat.to);
    const path = this.way(beat.piece, beat.from, beat.to, beat.id + beat.ply);
    const line = this.print(pathTrace(lay, beat.piece, path, beat.ply), path[0], path[1], s, beat.ply % 17);
    const out: { path: Path; line: Mark; stain?: Mark; drops?: Mark; grows?: Mark } = { path, line };
    if (beat.capture) {
      const c = centre(lay, beat.capture.square);
      const d = { x: to.x - from.x, y: to.y - from.y };
      const l = Math.hypot(d.x, d.y) || 1;
      const dir = { x: d.x / l, y: d.y / l };
      const dark = beat.capture.id[0] === 'b';
      const v = pieceValue(beat.capture.type);
      const push = beat.piece === 'r' || beat.piece === 'q' ? 1 : beat.piece === 'n' ? 0 : 0.35;
      out.stain = {
        bloom: {
          x: c.x + dir.x * push * s * 0.35, y: c.y + dir.y * push * s * 0.35 + s * 0.1,
          r: s * (0.98 + v * 0.05), seed: (beat.ply * 1.37 + v) % 23, tone: dark ? 0.44 : 0.28, age: 1, dryness: 1,
          run: [dir.x, dir.y, push],
        },
      };
      out.drops = this.print(splash(`${beat.ply}${beat.id}`, dir, dark ? 1.3 : 0.6, beat.piece === 'n' ? 24 : 9), c.x, c.y + s * 0.15, s, beat.ply % 13);
      out.grows = this.grown(growth(lay, beat.capture.id, beat.victim?.type ?? beat.capture.type, dark ? 'b' : 'w', beat.capture.square, nth, this.moon(beat)), nth + 50);
    }
    return out;
  }
  /** The first queen that fell before this beat. */
  private moon(beat: Beat) {
    const falls = this.past.filter((b) => b.capture && b.ply < beat.ply);
    const n = falls.findIndex((b) => (b.victim?.type ?? b.capture!.type) === 'q');
    return n < 0 ? undefined : { square: falls[n]!.capture!.square, n };
  }
  /** Travels at the height of its heart, not along its feet. */
  private way(type: PieceSymbol, from: Square, to: Square, seed: string) {
    const up = (type === 'p' ? 0.28 : 0.38) * this.s;
    const [a, b] = [this.foot(from), this.foot(to)];
    return pathOf(this.lay, type, { x: a.x, y: a.y - up }, { x: b.x, y: b.y - up }, seed);
  }
  private drop(p: { x: number; y: number }, i: number): Mark {
    return { bloom: { x: p.x, y: p.y, r: 13 + ((i * 7) % 11), seed: i * 2.3, tone: 0.3, age: 1, dryness: 1, run: [1, 0, 0] } };
  }

  private rebuild(withGround = true) {
    this.free(this.dry);
    this.free(this.toDry);
    this.free(this.wet);
    this.wet = [];
    this.toDry = [];
    this.damp = [];
    this.dry = withGround ? [...this.ground(), ...this.old()] : [];
    let nth = 0;
    for (const b of this.past) {
      const t = this.traces(b, b.capture ? nth++ : nth);
      for (const m of [t.line, t.stain, t.drops, t.grows]) if (m) this.dry.push(m);
    }
    this.touches.forEach((p, i) => this.dry.push(this.drop(p, i)));
    this.repaint = this.dirty = true;
  }

  private actor(p: PieceState): Actor {
    const r = rng(p.id);
    const at = this.foot(p.square);
    return {
      id: p.id, color: p.color, type: p.type, square: p.square, ...at, seed: r() * 9,
      size: 0.98 + r() * 0.05, turn0: (r() - 0.5) * 0.05,
      prog: 1, lean: 0, stretch: 1, turn: 0, melt: 0, wet: 0, dry: 0, tone: 1,
    };
  }
  private cast(pieces: PieceState[]) {
    this.pieces = pieces;
    this.actors = new Map(pieces.map((p) => [p.id, this.actor(p)]));
    this.dirty = true;
  }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.scenes.skip(true);
    if (!past.length) this.touches = [];
    this.past = past;
    this.open = 1;
    this.cast(pieces);
    this.rebuild();
  }

  // ---- Scenes ----------------------------------------------------------------------------------

  /** Paints a mark over time, then lets it dry into the scroll. */
  private paintIn(sc: Scene, m: Mark, at: number, dur: number, ease: Ease = inOut, fresh = 1) {
    if (m.print) { m.print.prog = 0; m.print.tone = fresh; }
    else (m.bloom ?? m.land!).age = 0;
    this.wet.push(m);
    sc.tween(at, dur, (u) => {
      if (m.print) {
        m.print.prog = u;
        m.print.wet = 1 - u;
      } else (m.bloom ?? m.land!).age = u;
    }, ease);
    if (m.bloom) sc.tween(at + dur * 0.55, dur * 0.9, (u) => void (m.bloom!.dryness = u));
    // Wet ink is darker; it pales while it dries.
    const drying = fresh > 1 ? 520 : 0;
    if (drying) sc.tween(at + dur, drying, (u) => void (m.print!.tone = mix(fresh, 1, u)));
    sc.call(at + dur * (m.bloom ? 1.45 : 1) + drying, () => {
      this.wet = this.wet.filter((o) => o !== m);
      this.toDry.push(m);
      this.dry.push(m);
    });
  }

  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.scenes.skip(true);
    const hero = this.actors.get(beat.id);
    const nth = this.past.filter((b) => b.capture).length;
    this.past = [...this.past, beat];
    if (!hero) return this.show(after, this.past);
    const t = this.traces(beat, nth);
    this.hush = true;
    this.redraw();
    const sc = this.scenes.start();
    const victim = beat.capture && this.actors.get(beat.capture.id);
    // A figure carried by hand does not travel again: it is set down, or strikes from where it was let go.
    const hand = hero.held ?? (this.dropped?.from === beat.from ? this.dropped : undefined);
    this.dropped = undefined;
    if (hand) {
      hero.held = undefined;
      [t.path[0], t.path[1]] = [hand.x, hand.y - 0.3 * this.s];
      for (const i of [0, 1]) {
        t.path[2 + i] = mix(t.path[i]!, t.path[6 + i]!, 0.33);
        t.path[4 + i] = mix(t.path[i]!, t.path[6 + i]!, 0.66);
      }
    }
    if (hand && !victim) {
      const to = this.foot(beat.to);
      Object.assign(hero, { square: beat.to, type: beat.promotion ?? hero.type });
      sc.tween(0, 130, (u) => { hero.x = mix(hand.x, to.x, u); hero.y = mix(hand.y, to.y, u); }, outQuad);
      sc.tween(110, 300, (v) => void (hero.stretch = 1 + v * 0.1), ring(1.5, 3));
      sc.call(140, () => this.speak());
      this.paintIn(sc, t.line, 60, 380, inOut, 2.6);
      const rook = beat.castle && this.actors.get(beat.castle.rookId);
      if (rook) this.travel(sc, rook, { ...beat, piece: 'r', to: beat.castle!.to }, this.way('r', beat.castle!.from, beat.castle!.to, rook.id), 60);
    } else if (this.host.motion() === 'calm') this.calmMove(sc, beat, hero, victim, t);
    else if (victim) this.capture(sc, beat, hero, victim, t);
    else {
      const dur = this.travel(sc, hero, beat, t.path, 0);
      this.paintIn(sc, t.line, dur * 0.32, dur * 0.6, inOut, 2.6);
      sc.call(dur + 60, () => this.speak());
      this.stir(sc, beat.to, dur * 0.72, beat.piece === 'r' ? 0.05 : 0.018, [beat.id]);
      if (beat.castle) {
        const rook = this.actors.get(beat.castle.rookId);
        if (rook) {
          this.travel(sc, rook, { ...beat, piece: 'r', to: beat.castle.to }, this.way('r', beat.castle.from, beat.castle.to, rook.id), dur * 0.55);
        }
      }
    }
    sc.call(sc.end, () => this.cast(after));
    if (pace === 'brisk') sc.speed = Math.max(1, sc.end / (beat.end ? 850 : beat.capture ? 620 : 285));
    if (pace === 'instant') this.scenes.skip();
    this.host.wake();
  }

  /** The figure becomes its stroke and gathers again. Returns the length. */
  private travel(sc: Scene, a: Actor, beat: Beat, path: Path, at: number) {
    const g = GAIT[beat.piece];
    const squares = Math.hypot(path[6] - path[0], path[7] - path[1]) / this.s;
    const dur = Math.min(1000, g.ms + g.more * (squares - 1));
    const dir = Math.sign(path[6] - path[0]) || (a.seed > 4 ? 1 : -1);
    const least = 0.55 / Math.max(0.55, squares);
    const run = { k: 0, tail: -least, head: 0, wide: g.wide, path, blunt: beat.piece === 'r' ? 1 : 0 };
    sc.call(at, () => void (a.run = run));
    // Breath in: the figure sinks and leans away from where it will go.
    sc.tween(at, dur * 0.2, (u) => { a.stretch = 1 - 0.13 * u; a.lean = -0.09 * dir * u; a.wet = u; }, outQuad);
    sc.tween(at + dur * 0.12, dur * 0.3, (u) => { run.k = u; a.dry = g.dry * u; }, inOut);
    sc.tween(at + dur * 0.15, dur * 0.5, (u) => void (run.head = u), REACH[beat.piece]);
    sc.tween(at + dur * 0.36, dur * 0.6, (u) => void (run.tail = mix(-least, 1 - least * 0.6, u)), inOut);
    this.gather(sc, a, beat, run, at + dur * 0.62, dur * 0.38, g.dry);
    return dur;
  }
  private gather(sc: Scene, a: Actor, beat: Beat, run: NonNullable<Print['run']>, at: number, dur: number, dry: number) {
    sc.call(at, () => {
      Object.assign(a, this.foot(beat.to), { square: beat.to, lean: 0, stretch: 1 });
      if (beat.promotion && a.id === beat.id) a.type = beat.promotion;
    });
    sc.tween(at, dur, (u) => { run.k = 1 - u; a.dry = dry * (1 - u); }, outCubic);
    sc.call(at + dur, () => void (a.run = undefined));
    const heavy = beat.piece === 'r';
    sc.tween(at + dur * 0.72, heavy ? 340 : 260, (v) => void (a.stretch = 1 + v * (heavy ? 0.05 : 0.09)), ring(heavy ? 1 : 1.5, 3));
    sc.tween(at + dur, 420, (u) => void (a.wet = 1 - u));
  }

  /** Neighbours feel it: they bend away and come back. */
  private stir(sc: Scene, square: Square, at: number, force: number, except: string[]) {
    const c = centre(this.lay, square);
    for (const a of this.actors.values()) {
      if (except.includes(a.id)) continue;
      const [dx, dy] = [a.x - c.x, a.y - FOOT * this.s - c.y];
      const d = Math.hypot(dx, dy) / this.s;
      if (d > 2.3) continue;
      const f = (force / Math.max(0.8, d)) * (dx ? Math.sign(dx) : a.seed > 4 ? 0.5 : -0.5);
      sc.tween(at + d * 50, 520, (v) => void (a.lean = v * f * 2.2), ring(1.2, 2.4));
    }
  }

  private capture(sc: Scene, beat: Beat, hero: Actor, victim: Actor, t: ReturnType<InkWorld['traces']>) {
    const g = GAIT[beat.piece];
    const { s } = this;
    const path = t.path;
    const squares = Math.max(1, Math.hypot(path[6] - path[0], path[7] - path[1]) / s);
    const dir = Math.sign(path[6] - path[0]) || (hero.seed > 4 ? 1 : -1);
    const drag = beat.piece === 'r' || beat.piece === 'q';
    const least = 0.6 / Math.max(0.6, squares);
    const run = { k: 0, tail: -least, head: 0, wide: g.wide * 1.15, path, blunt: beat.piece === 'r' ? 1 : 0 };
    const contact = 360 + (beat.piece === 'n' ? 260 : beat.piece === 'r' ? 300 + squares * 30 : 190);
    const hold = 120;
    const go = contact + hold;
    const reach = drag ? 1 - 0.42 / squares : 1;

    sc.call(0, () => void (hero.run = run));
    sc.tween(0, 250, (u) => { hero.stretch = 1 - 0.2 * u; hero.lean = -0.16 * dir * u; hero.wet = u; }, outQuad);
    // The other one sees it coming, and stands a little taller.
    sc.tween(contact - 240, 200, (u) => { victim.stretch = 1 + 0.06 * u; victim.lean = 0.05 * dir * u; }, outQuad);
    sc.tween(210, 190, (u) => { run.k = u; hero.dry = g.dry * u * 0.7; }, inOut);
    sc.tween(260, contact - 260, (u) => void (run.head = u * reach), beat.piece === 'n' ? inQuad : beat.piece === 'r' ? inQuad : inCubic);
    sc.tween(300, contact - 300, (u) => void (run.tail = mix(-least, 0.4, u)), inQuad);

    // Contact, then nothing for a moment: the drop has touched and has not yet spread.
    sc.call(contact, () => { victim.stretch = drag ? 1 : 0.9; victim.lean = 0.2 * dir; });
    const stain = t.stain!;
    this.paintIn(sc, stain, go, 1050, linear);
    if (drag) {
      const fall: Path = [...path];
      const [ux, uy] = [(path[6] - path[0]) / squares, (path[7] - path[1]) / squares];
      const from = this.foot(beat.capture!.square);
      const swept: Path = [from.x, from.y - s * 0.3, from.x + ux * 0.3, from.y - s * 0.3 + uy * 0.3, from.x + ux * 0.8, from.y - s * 0.3 + uy * 0.8, from.x + ux * 1.15, from.y - s * 0.3 + uy * 1.15];
      fall.splice(0, 8, ...swept);
      const vr = { k: 0, tail: 0, head: 0.3, wide: 0.24, path: swept, blunt: 0 };
      sc.call(go, () => void (victim.run = vr));
      sc.tween(go, 170, (u) => { vr.k = u; victim.dry = 0.42 * u; }, outQuad);
      sc.tween(go, 380, (u) => void (vr.head = 0.3 + 0.7 * u), outCubic);
      sc.tween(go + 60, 520, (u) => void (vr.tail = 0.6 * u), outQuad);
      sc.tween(go + 130, 620, (u) => { victim.melt = u; victim.tone = 1 - 0.4 * u; }, inOut);
      sc.tween(go, 360, (u) => void (run.head = mix(reach, 1, u)), outCubic);
    } else {
      sc.tween(go, 90, (u) => void (victim.stretch = 0.9 - 0.12 * u), outQuad);
      sc.tween(go + 20, 560, (u) => void (victim.melt = u), outQuad);
    }
    sc.call(go + 760, () => void this.actors.delete(victim.id));
    this.paintIn(sc, t.drops!, go, 150, outQuad);
    this.stir(sc, beat.capture!.square, go + 20, 0.09, [hero.id, victim.id]);
    // Wet paper swells around the stain and lies down again.
    const damp: Damp = { x: stain.bloom!.x, y: stain.bloom!.y, r: s * 1.5, s: 0 };
    sc.call(go, () => void this.damp.push(damp));
    sc.tween(go, 420, (u) => { damp.s = u; damp.r = s * (0.9 + 0.75 * u); }, outCubic);
    sc.tween(go + 900, 1000, (u) => void (damp.s = 1 - u));
    sc.call(go + 1900, () => void (this.damp = this.damp.filter((d) => d !== damp)));

    // Recovery: the hero lifts itself out of the water.
    sc.tween(go + 120, 560, (u) => void (run.tail = mix(0.4, 1 - least * 0.6, u)), inOut);
    this.gather(sc, hero, beat, run, go + 330, 520, g.dry * 0.7);
    this.paintIn(sc, t.line, go + 200, 500, inOut, 2.6);
    sc.call(go + 960, () => this.speak());
    // And the water carries what is left to the landscape.
    this.paintIn(sc, t.grows!, go + 760, 1000);
  }

  /** Calm: one figure fades into wet paper while the brush paints it again elsewhere. */
  private calmMove(sc: Scene, beat: Beat, hero: Actor, victim: Actor | undefined, t: ReturnType<InkWorld['traces']>) {
    if (victim) {
      sc.tween(0, 600, (u) => void (victim.melt = u));
      sc.call(600, () => void this.actors.delete(victim.id));
      this.paintIn(sc, t.stain!, 100, 700, outQuad);
      t.drops && this.paintIn(sc, t.drops, 200, 300);
      this.paintIn(sc, t.grows!, 500, 800);
    }
    const others = [[hero, beat.to] as const, ...(beat.castle && this.actors.get(beat.castle.rookId) ? [[this.actors.get(beat.castle.rookId)!, beat.castle.to] as const] : [])];
    for (const [a, to] of others) {
      sc.tween(0, 300, (u) => void (a.tone = 1 - u));
      sc.tween(0, 300, (u) => void (a.melt = u * 0.6));
      sc.call(300, () => {
        Object.assign(a, this.foot(to), { square: to, prog: 0, melt: 0, tone: 1 });
        if (a === hero && beat.promotion) a.type = beat.promotion;
      });
      sc.tween(300, 420, (u) => { a.prog = u; a.wet = 1 - u; });
    }
    this.paintIn(sc, t.line, 150, 400);
  }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    if (pace === 'instant') return;
    const sc = this.scenes.start();
    const calm = this.host.motion() === 'calm';
    this.free(this.dry);
    this.dry = [];
    this.repaint = true;
    this.open = calm ? 1 : 0;
    if (!calm) sc.tween(120, 1500, (u) => void (this.open = u), (u) => inOut(u) * 0.6 + outCubic(u) * 0.4);
    this.old().forEach((m) => this.paintIn(sc, m, 500, 1700));
    this.ground().forEach((m, row) => this.paintIn(sc, m, 620 + row * 105, 620, inOut));
    // Both armies grow from their kings outwards, one master and one pupil.
    for (const a of this.actors.values()) {
      const f = Math.abs(a.square.charCodeAt(0) - 100.5);
      const r = Number(a.square[1]);
      const pawn = r === 2 || r === 7;
      const own = a.color === 'b' ? 0 : 260;
      const at = 1150 + own + (pawn ? 620 : 0) + f * 190 + a.seed * 14;
      const dur = a.type === 'p' ? 800 : 1500;
      sc.tween(0, 0, () => void (a.prog = 0));
      sc.tween(at, dur, (u) => { a.prog = u; a.wet = 1; }, linear);
      sc.tween(at + dur, 500, (u) => void (a.wet = 1 - u));
    }
    sc.call(sc.end, () => { this.open = 1; this.cast(this.pieces); });
    if (pace === 'brisk') sc.speed = sc.end / 900;
    this.host.wake();
  }

  end(_result: Result, _pace: Pace) { this.scenes.skip(); }
  skip() { this.scenes.skip(true); this.dirty = true; }
  busy() { return this.scenes.busy(); }

  // ---- Touch -----------------------------------------------------------------------------------

  mark(marks: Marks) {
    this.marks = marks;
    this.redraw();
  }
  private redraw() {
    const marks = this.marks;
    const strokes: Stroke[] = [];
    const cell = (q: Square) => {
      const c = centre(this.lay, q);
      return { x: (c.x - this.lay.x) / this.s, y: -(c.y - this.lay.y) / this.s };
    };
    const under = (q: Square, w: number, tone: number, half: number) => {
      const { x, y } = cell(q);
      strokes.push({ p: [x - half, y - 0.455, w * 0.8, x, y - 0.465, w, x + half, y - 0.45, w * 0.35], tone, dry: 0.1, dryEnd: 0.45, wet: 0.2, step: 0, seed: 3 });
    };
    if (marks.last && !this.hush) {
      under(marks.last.from, 0.022, 0.8, 0.3);
      under(marks.last.to, 0.03, 1.5, 0.4);
    }
    if (marks.focus && marks.focus !== marks.selected) under(marks.focus, 0.02, 1.2, 0.42);
    if (marks.selected) under(marks.selected, 0.05, 3, 0.43);
    for (const t of marks.targets) {
      const { x, y } = cell(t.square);
      if (!t.capture) strokes.push({ p: [x - 0.012, y, 0.085, x + 0.014, y - 0.006, 0.09], tone: 1.5, wet: 0.9, step: 0, seed: x + y });
      else
        // Two corners, as one would frame what is to be cut out.
        for (const f of [-1, 1])
          strokes.push({ p: [x + 0.44 * f, y + 0.06 * f, 0.028, x + 0.44 * f, y + 0.44 * f, 0.044, x + 0.06 * f, y + 0.44 * f, 0.016], straight: true, tone: 2.8, dry: 0.05, dryEnd: 0.4, wet: 0.2, step: 0, seed: x + f });
    }
    const gl = this.painter.gl;
    if (this.markMesh) freeMesh(gl, this.markMesh);
    this.markMesh = strokes.length ? mesh(gl, strokes) : undefined;
    this.markProg = 0;
    this.dirty = true;
    this.host.wake();
  }
  /** The figures stand again: now the marks of this move may be seen. */
  private speak() {
    this.hush = false;
    this.redraw();
  }
  /** The seal is pressed when the scene is over, never before the blow has landed. */
  private seal() {
    const want = this.hush ? null : this.marks.check;
    if (want === this.sealOn) return;
    this.sealOn = want;
    this.sealProg = 0;
    if (!want || this.sealMesh) return;
    const e = 0.445;
    const w = 0.036;
    this.sealMesh = mesh(this.painter.gl, [
      { p: [-e, e, w, e, e, w], kind: 'seal', tone: 1.35, flat: [1, 1], wet: 0, step: 0 },
      { p: [-e, -e, w, e, -e, w], kind: 'seal', tone: 1.35, flat: [1, 1], wet: 0, step: 0 },
      { p: [-e, e - w, w, -e, -e + w, w], kind: 'seal', tone: 1.35, flat: [1, 1], wet: 0, step: 0 },
      { p: [e, e - w, w, e, -e + w, w], kind: 'seal', tone: 1.35, flat: [1, 1], wet: 0, step: 0 },
    ]);
  }

  drag(at: { from: Square; x: number; y: number } | null) {
    for (const a of this.actors.values()) {
      if (at && a.square === at.from) {
        const y = at.y + 0.3 * this.s;
        const lean = a.held ? clamp(a.held.lean * 0.8 - (at.x - a.held.x) * 0.006, -0.22, 0.22) : 0;
        a.held = { x: at.x, y, lean };
      } else {
        if (a.held) this.dropped = { from: a.square, x: a.held.x, y: a.held.y };
        a.held = undefined;
      }
    }
    this.dirty = true;
    this.host.wake();
  }
  squareAt(x: number, y: number) { return squareAt(this.lay, x, y); }
  project(square: Square) { return { ...centre(this.lay, square), size: this.s }; }

  poke(x: number, y: number) {
    const q = this.squareAt(x, y);
    const a = q && [...this.actors.values()].find((o) => o.square === q);
    if (a) {
      const f = (x < a.x ? 1 : -1) * 0.12;
      this.scenes.start(true).tween(0, 620, (v) => void (a.lean = v * f), ring(1.6, 2.6));
    } else {
      // A drop of water from the brush. It stays.
      if (this.touches.length >= 24) return false;
      this.touches.push({ x, y });
      this.paintIn(this.scenes.start(true), this.drop({ x, y }, this.touches.length - 1), 0, 700, linear);
    }
    this.host.wake();
    return true;
  }

  // ---- Frames ----------------------------------------------------------------------------------

  frame(dt: number) {
    this.scenes.update(dt);
    if (this.dropped) this.dropped = undefined;
    const moving = this.scenes.active();
    if (!moving && this.host.motion() === 'full') {
      this.idle -= dt;
      if (this.idle <= 0) {
        this.idle = 5000 + this.chance() * 6000;
        const all = [...this.actors.values()];
        const a = all[Math.floor(this.chance() * all.length)];
        if (a) this.scenes.start(true).tween(0, 1500, (v) => void (a.lean = v * 0.035), thereAndBack);
      }
    }
    if (this.hush && !this.scenes.busy()) this.speak();
    this.seal();
    if (this.markProg < 1) { this.markProg = Math.min(1, this.markProg + dt / 170); this.dirty = true; }
    if (this.sealOn && this.sealProg < 1) { this.sealProg = Math.min(1, this.sealProg + dt / 130); this.dirty = true; }
    if (moving || this.dirty) this.draw();
    if (this.scenes.active() || this.markProg < 1 || (this.sealOn && this.sealProg < 1)) return 0;
    // The runner gives at most 50 ms per frame, so the wait is counted here.
    if (this.host.motion() === 'calm') return Infinity;
    const wait = Math.max(0, this.idle);
    this.idle = 0;
    return wait;
  }

  /** Horses and pilgrims come in pairs that look at each other; everyone else walks with the wind of their side. */
  private face(a: Actor) {
    if (a.type === 'n' || a.type === 'b') return a.id[2]! < 'e' ? 1 : -1;
    return a.color === 'w' ? 1 : -1;
  }
  private pose(a: Actor): Print {
    const p: Print = {
      mesh: this.figureMesh(a), x: a.x, y: a.y, scale: this.s * a.size, seed: a.seed, face: this.face(a),
      prog: a.prog, tone: a.tone, wet: a.wet, dry: a.dry, lean: a.lean, stretch: a.stretch, turn: a.turn + a.turn0, melt: a.melt, run: a.run,
    };
    if (a.held) Object.assign(p, { x: a.held.x, y: a.held.y, lean: a.held.lean, scale: p.scale * 1.18, wet: 1 });
    else if (this.marks.selected === a.square && !a.run) Object.assign(p, { stretch: a.stretch * 1.05, wet: 1 });
    return p;
  }

  private dryOut(list: Mark[]) {
    for (const m of list) {
      if (m.print) { m.print.prog = 1; m.print.wet = 0; m.print.tone = 1; }
      if (m.bloom) m.bloom.age = m.bloom.dryness = 1;
      if (m.land) m.land.age = 1;
    }
    this.painter.prints(list.flatMap((m) => (m.ground ? [m.print!] : [])), true);
    this.paint(list.filter((m) => !m.ground));
  }

  /** In the order they were painted: a later hill hides what lies behind it. */
  private paint(list: Mark[]) {
    const kind = (m: Mark) => (m.land ? 'l' : m.bloom ? 'b' : 'p');
    for (let i = 0; i < list.length;) {
      let j = i + 1;
      while (j < list.length && kind(list[j]!) === kind(list[i]!)) j++;
      const run = list.slice(i, j);
      if (run[0]!.land) this.painter.lands(run.map((m) => m.land!));
      else if (run[0]!.bloom) this.painter.blooms(run.map((m) => m.bloom!));
      else this.painter.prints(run.map((m) => m.print!));
      i = j;
    }
  }

  private draw() {
    const { painter, lay, s } = this;
    if (this.repaint) {
      painter.onto('still', true);
      this.dryOut(this.dry);
      this.toDry = [];
      this.repaint = false;
    } else if (this.toDry.length) {
      painter.onto('still', false);
      this.dryOut(this.toDry);
      this.toDry = [];
    }
    painter.onto('live', true);
    this.paint(this.wet);
    const under: Print[] = [];
    if (this.markMesh) under.push({ mesh: this.markMesh, x: lay.x, y: lay.y, scale: s, seed: 2, prog: this.markProg, wet: 0.4 });
    if (this.sealOn && this.sealMesh) {
      const c = centre(lay, this.sealOn);
      const u = outCubic(this.sealProg);
      under.push({ mesh: this.sealMesh, x: c.x, y: c.y, scale: s * (1.08 - 0.08 * u), seed: 4, tone: u, turn: 0.012 });
    }
    painter.prints(under);
    const order = [...this.actors.values()].sort((a, b) => Number(!!a.held) - Number(!!b.held) || Number(!!a.run) - Number(!!b.run) || a.y - b.y);
    painter.prints(order.map((a) => this.pose(a)));

    const [r0, r1, w0, w1] = lay.roll;
    const u = this.open;
    painter.present({
      across: lay.across, sheet: lay.sheet, board: [lay.x, lay.y, lay.x + s * 8, lay.y + s * 8],
      roll: [r0, mix(r0 + w0 + 34, r1, u), w0, w1 + 26 * (1 - u)],
    }, this.damp);
    this.dirty = false;
  }

  resize(width: number, height: number, dpr: number) {
    const next = layout(width, height, this.host.insets(), this.host.flipped());
    const same = JSON.stringify(next) === JSON.stringify(this.lay);
    this.lay = next;
    this.dpr = Math.min(dpr, [1.25, 2, 3][this.host.quality()]!);
    this.painter.resize(width, height, this.dpr);
    if (!same) {
      this.scenes.skip(true);
      this.cast(this.pieces);
      this.rebuild();
      this.mark(this.marks);
    }
    this.repaint = this.dirty = true;
  }

  async poster() {
    this.scenes.skip(true);
    this.draw();
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1500;
    const g = c.getContext('2d')!;
    const { width: w, height: h } = this.canvas;
    const k = Math.max(1200 / w, 1500 / h);
    g.drawImage(this.canvas, (1200 - w * k) / 2, (1500 - h * k) / 2, w * k, h * k);
    return c;
  }

  dispose() {
    this.painter.dispose();
    this.canvas.remove();
  }
}
