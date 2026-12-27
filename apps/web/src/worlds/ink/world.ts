/** The director: who moves, when, and what stays on the paper. Captures are in acts.ts, endings in finale.ts, small life in life.ts. */
import type { Beat, Color, Gesture, PieceState, PieceSymbol, Result, Square } from '@chess/core';
import {
  clamp, inCubic, inOut, linear, mix, outBack, outCubic, outQuad, outQuint, ring, rng, Scenes, type Ease, type Scene,
} from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { actFor, heft, type Ctx } from './acts';
import { freeMesh, mesh, type Mesh, type Stroke } from './brush';
import { figure, flight, GAIT, leap, sash, scarf, SIZE } from './figures';
import { playEnd, type Close } from './finale';
import { Life } from './life';
import { Painter, type Bloom, type Camera, type Damp, type Land, type Path, type Print, type Sheet } from './painter';
import { composePoster } from './poster';
import { centre, depth, furrow, growth, layout, lying, pathOf, pathTrace, range, rowOfSquares, shore, squareAt, type Growth, type Layout, type Rest } from './scroll';
import { Sound } from './sound';
import { wayOf } from './way';

export type Actor = {
  id: string; color: Color; type: PieceSymbol; square: Square;
  x: number; y: number; seed: number; size: number; turn0: number;
  prog: number; gone: number; lean: number; stretch: number; turn: number; melt: number; wet: number; dry: number; tone: number; swell: number;
  /** Twist, ripple, phase. */
  warp: [number, number, number];
  /** Cut in two: normal and offset of the line in figure units, and how far the halves are apart. */
  cut?: [number, number, number, number];
  way?: ReturnType<typeof wayOf>;
  /** It was a walker once. */
  scarf: number;
  /** Three have fallen to it. */
  sash: number;
  held?: { x: number; y: number; lean: number };
};
/** Something painted on the scroll itself. */
export type Mark = {
  print?: Print; bloom?: Bloom; land?: Land; ground?: boolean;
  /** How it ages, when it was made, and where (screen), so that a crowded place grows quieter. */
  fades?: 'line' | 'stain'; ply?: number; cx?: number; cy?: number;
  /** What it is, for touches. */
  key?: string; what?: 'bird' | 'moon' | 'water' | 'hill';
  /** Where a finger finds it, if that is not where it was painted from. */
  at?: [number, number];
  /** Its place in the pile, whatever dried first: 0 the ground, then every beat, then what a reader left. */
  ord?: number;
  /** On the move just now, so not part of the dry layer. */
  air?: boolean;
};

const FOOT = 0.43;
const NO_MARKS: Marks = { selected: null, targets: [], last: null, check: null, focus: null };
const BUDGET = { quiet: 285, capture: 630, big: 880, mate: 3900 };
type FlyOptions = { piece: PieceSymbol; hit: number; go?: number; ease?: Ease; reach?: number; extra?: [number, number][]; type?: PieceSymbol; gather?: number };

export class InkWorld implements World {
  readonly canvas = document.createElement('canvas');
  readonly painter: Painter;
  readonly scenes = new Scenes();
  readonly sound: Sound;
  readonly life: Life;
  lay: Layout = layout(390, 844, { top: 0, right: 0, bottom: 0, left: 0 }, false);
  private dpr = 1;
  private size = { w: 390, h: 844 };
  actors = new Map<string, Actor>();
  /** Figures that are only there for a scene: the walker under the new queen. */
  extras: Actor[] = [];
  private meshes = new Map<string, Mesh>();
  /** Dry ink, kept as a list too, so that a new size can repaint it. */
  dry: Mark[] = [];
  private toDry: Mark[] = [];
  /** Being painted now: under the figures, and over them. */
  wet: Mark[] = [];
  over: Print[] = [];
  damp: Damp[] = [];
  pieces: PieceState[] = [];
  past: readonly Beat[] = [];
  private marks: Marks = NO_MARKS;
  private markMesh?: Mesh;
  private frameMesh?: Mesh;
  private stampMesh?: Mesh;
  private markProg = 1;
  private sealProg = 0;
  private sealOn: Square | null = null;
  private sealTwice = false;
  /** While a scene plays, the marks of the move wait for it. */
  private hush = false;
  /** Where a dragged figure was let go, for the move that may follow in the same moment. */
  private dropped?: { from: Square; x: number; y: number };
  open = 1;
  /** How it lay there before it was opened, for how long that has been so, and (calm) how far the open one has come through. */
  private rest?: Rest & { since: number };
  private through = 0;
  /** The old painter's range; `done` 0..1. */
  range!: Land;
  /** How the game closed, once it has. */
  close?: Close;
  private waiting?: { result: Result; pace: Pace };
  cam: Camera = { x: 0, y: 0, z: 1 };
  /** Too quick for camera work. */
  private steady = false;
  private camDrawn = '';
  private nextShot?: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] };
  dirty = true;
  private repaint = true;
  private lastWait = 0;

  constructor(readonly host: Host) {
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.painter = new Painter(this.canvas);
    this.sound = new Sound(host);
    this.life = new Life(this);
    this.range = range(this.lay, 0);
    host.root.append(this.canvas);
  }

  // ---- What is on the scroll -------------------------------------------------------------------

  get s() { return this.lay.s; }
  get calm() { return this.host.motion() === 'calm'; }
  foot(sq: Square) {
    const c = centre(this.lay, sq);
    return { x: c.x, y: c.y + FOOT * this.s * depth(this.lay, sq) };
  }
  private keep(key: string, strokes: () => Stroke[]) {
    let m = this.meshes.get(key);
    if (!m) this.meshes.set(key, (m = mesh(this.painter.gl, strokes())));
    return m;
  }
  print(strokes: Stroke[], x: number, y: number, scale: number, seed: number): Mark {
    return { print: { mesh: mesh(this.painter.gl, strokes), x, y, scale, seed } };
  }
  grown(g: Growth, seed: number): Mark { return 'land' in g ? { land: g.land } : this.print(g.strokes, g.x, g.y, g.scale, seed); }
  free(list: Mark[]) {
    for (const m of list) if (m.print) freeMesh(this.painter.gl, m.print.mesh);
  }
  private freeOver() {
    for (const o of this.over) freeMesh(this.painter.gl, o.mesh);
    this.over = [];
  }

  ground(): Mark[] {
    const { x, y, s } = this.lay;
    if (this.lay.plain) return Array.from({ length: 8 }, (_, row) => {
      const f = furrow(this.lay, row);
      const strokes = rowOfSquares(row).map((k) => ({ ...k, p: k.p.map((v, i) => (i % 3 ? v * f.flat : v)) }));
      return { ...this.print(strokes, f.x, f.y, f.scale, row), ground: true };
    });
    return Array.from({ length: 8 }, (_, row) => ({ ...this.print(rowOfSquares(row), x, y + row * s, s, row), ground: true }));
  }
  private shore(): Mark[] {
    return shore(this.lay).map((g) => {
      const m: Mark = { ...this.grown(g, 60), what: 'water', at: [this.lay.w * 0.88, 'land' in g ? 0 : g.y] };
      this.life.remember(m);
      return m;
    });
  }

  private ctx(beat: Beat, path: Path): Ctx {
    const c = centre(this.lay, beat.capture!.square);
    const [a, b] = [this.foot(beat.from), this.foot(beat.to)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return {
      w: this, beat, s: this.s * depth(this.lay, beat.capture!.square), x: c.x, y: c.y, dx: (b.x - a.x) / l, dy: (b.y - a.y) / l,
      dark: beat.capture!.id[0] === 'b', value: heft(beat), seed: (beat.ply * 1.37 + heft(beat)) % 23, path,
      held: this.calm ? 0 : beat.facts.includes('firstBlood') ? 190 : 0,
    };
  }

  /** Everything a move leaves for ever, in the order it lies on the paper. */
  traces(beat: Beat, before: readonly Beat[]) {
    const { lay, s } = this;
    const path = this.way(beat.piece, beat.from, beat.to, beat.id + beat.ply);
    const line = { ...this.print(pathTrace(lay, beat.piece, path, beat.ply), path[0], path[1], s, beat.ply % 17), fades: 'line' as const };
    const parts: Mark[] = [];
    let grows: Mark | undefined;
    if (beat.capture) {
      const nth = before.filter((b) => b.capture).length;
      parts.push(...actFor(beat, before).marks(this.ctx(beat, path)));
      const type = beat.victim?.type ?? beat.capture.type;
      const g = growth(lay, beat.capture.id, type, beat.capture.id[0] as Color, beat.capture.square, nth, this.moon(before));
      grows = { ...this.grown(g, nth + 50), key: beat.capture.id, what: type === 'q' && 'land' in g && g.land.shape[0] === 1 ? 'moon' : 'land' in g ? (type === 'q' ? undefined : 'hill') : g.y < lay.y ? 'bird' : 'water' };
      this.life.remember(grows);
    }
    const extra: Mark[] = [];
    if (beat.castle) {
      // One ground line under both: they live together now.
      const [a, b] = [this.foot(beat.castle.to), this.foot(beat.to)];
      const l = a.x < b.x ? a : b;
      extra.push({ ...this.print([
        { p: [-0.5, -0.03, 0.006, 0.2, -0.05, 0.03, 1.0, -0.035, 0.026, 1.55, -0.06, 0.004], tone: 0.75, dry: 0.3, dryEnd: 0.55, wet: 0.2 },
        { p: [-0.2, -0.12, 0.003, 0.5, -0.125, 0.012, 1.2, -0.115, 0.003], tone: 0.4, dry: 0.42, wet: 0.1 },
      ], l.x, l.y, s, beat.ply), fades: 'line' });
    }
    if (beat.facts.includes('kingAlone')) {
      const k = this.pieces.find((p) => p.type === 'k' && p.color !== beat.color) ?? { square: beat.to };
      const y = this.foot(k.square).y;
      extra.push(this.print([
        { p: [0, 0, 0.004, lay.w / s * 0.3, 0.03, 0.013, lay.w / s * 0.62, -0.01, 0.01, lay.w / s, 0.02, 0.004], tone: 0.8, dry: 0.3, dryEnd: 0.5, wet: 0.15 },
      ], 0, y, s, 3));
    }
    for (const m of [line, ...parts, ...extra]) m.ply = beat.ply;
    const all = [line, ...parts, ...extra, ...(grows ? [grows] : [])];
    all.forEach((m, i) => void (m.ord = beat.ply * 100 + i));
    return { path, line, parts, extra, grows, all };
  }
  /** The first queen that fell before this beat. */
  private moon(before: readonly Beat[]) {
    const falls = before.filter((b) => b.capture);
    const n = falls.findIndex((b) => (b.victim?.type ?? b.capture!.type) === 'q');
    return n < 0 ? undefined : { square: falls[n]!.capture!.square, n };
  }
  /** Travels at the height of its heart, not along its feet. */
  way(type: PieceSymbol, from: Square, to: Square, seed: string) {
    const [a, b] = [this.foot(from), this.foot(to)];
    const h = type === 'p' ? 0.28 : 0.38;
    return pathOf(this.lay, type, { x: a.x, y: a.y - h * this.s * depth(this.lay, from) }, { x: b.x, y: b.y - h * this.s * depth(this.lay, to) }, seed);
  }

  rebuild() {
    this.free(this.dry);
    this.free(this.toDry);
    this.free(this.wet);
    this.freeOver();
    this.wet = [];
    this.toDry = [];
    this.damp = [];
    this.life.forget();
    this.dry = [...this.ground(), ...this.shore()];
    this.past.forEach((b, i) => this.dry.push(...this.traces(b, this.past.slice(0, i)).all));
    this.dry.push(...this.life.lasting());
    this.range = range(this.lay, this.close?.level ?? 0);
    this.range.tone *= this.close?.pale ?? 1;
    if (!this.close) this.range.shape[3] += this.life.helped;
    this.repaint = this.dirty = true;
  }

  faceOf(id: string, type: PieceSymbol) {
    // Horses and pilgrims come in pairs that look at each other; everyone else walks with the wind of their side.
    if (type === 'n' || type === 'b') return id[2]! < 'e' ? 1 : -1;
    return id[0] === 'w' ? 1 : -1;
  }
  actor(p: PieceState): Actor {
    const r = rng(p.id);
    const taken = this.past.filter((b) => b.capture && b.id === p.id).length;
    return {
      id: p.id, color: p.color, type: p.type, square: p.square, ...this.foot(p.square), seed: r() * 9,
      size: (0.985 + r() * 0.04) * depth(this.lay, p.square), turn0: (r() - 0.5) * 0.05,
      prog: 1, gone: 0, lean: 0, stretch: 1, turn: 0, melt: 0, wet: 0, dry: 0, tone: 1, swell: 1, warp: [0, 0, 0],
      scarf: p.id[1] === 'p' && p.type !== 'p' ? 1 : 0, sash: taken >= 3 ? 1 : 0,
    };
  }
  cast(pieces: PieceState[]) {
    this.pieces = pieces;
    this.actors = new Map(pieces.map((p) => [p.id, this.actor(p)]));
    this.extras = [];
    this.freeOver();
    this.wet = [];
    this.damp = [];
    this.cam = { x: 0, y: 0, z: 1 };
    this.close?.settle(this);
    // Everything on the paper is a little older now.
    this.dry.sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0));
    this.repaint = this.dirty = true;
  }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.waiting = undefined;
    this.scenes.skip(true);
    if (!past.length) this.life.newGame();
    this.past = past;
    // The closing belongs to one exact moment of one game.
    const last = past.at(-1);
    if (this.close && (this.close.ply !== past.length || this.close.id !== last?.id)) this.close = undefined;
    if (!this.close && last?.end) this.close = playEnd.closed(this, last.end.kind === 'checkmate' ? { winner: last.end.winner, reason: 'checkmate' } : { winner: null, reason: (last.end as { reason: Result['reason'] }).reason });
    this.open = 1;
    this.hush = false;
    this.cast(pieces);
    this.rebuild();
  }

  // ---- Tools for scenes --------------------------------------------------------------------------

  /** Paints a mark over time, then lets it dry into the scroll. */
  paintIn(sc: Scene, m: Mark, at: number, dur: number, ease: Ease = inOut, fresh = 1, dries = 520) {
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
    const drying = fresh > 1 ? dries : 0;
    if (drying) sc.tween(at + dur, drying, (u) => void (m.print!.tone = mix(fresh, 1, u)));
    sc.call(at + dur * (m.bloom ? 1.45 : 1) + drying, () => {
      this.wet = this.wet.filter((o) => o !== m);
      this.toDry.push(m);
      this.dry.push(m);
    });
  }
  /** Paint over the figures that does not stay. Call `lift` when it has done its work. */
  overlay(sc: Scene, strokes: Stroke[], x: number, y: number, at: number, dur: number, ease: Ease = outQuad, scale = this.s) {
    const o: Print = { mesh: mesh(this.painter.gl, strokes), x, y, scale, seed: (x * 7 + y) % 13, prog: 0, wet: 1, tone: 1, stretch: 1 };
    this.over.push(o);
    sc.tween(at, dur, (u) => void (o.prog = u), ease);
    return o;
  }
  lift(o: Print) {
    if (!this.over.includes(o)) return;
    this.over = this.over.filter((q) => q !== o);
    freeMesh(this.painter.gl, o.mesh);
  }

  /** The figure becomes a stroke, crosses the paper and is painted again. Returns when it stands. */
  fly(sc: Scene, a: Actor, to: Square, path: Path, at: number, o: FlyOptions) {
    if (o.piece === 'k') return this.walk(sc, a, to, at, Math.max(480, o.hit + (o.gather ?? 400) * 0.45));
    const g = GAIT[o.piece];
    const go = o.go ?? at + o.hit;
    const land = at + (o.go === undefined ? o.hit : o.hit);
    const type = o.type ?? a.type;
    const stand = (sq: Square, t: PieceSymbol, x?: number, y?: number) =>
      ({ ...this.foot(sq), ...(x !== undefined && { x, y: y! }), type: t, face: this.faceOf(a.id, t), size: this.s * a.size * SIZE[t] });
    const way = wayOf(stand(a.square, a.type, a.x, a.y), path, stand(to, type), o.extra);
    way.wide = g.wide;
    way.joint = way.land;
    if (o.piece === 'q') way.twist = 2.3;
    const f = Math.sign(path[6] - path[0]) || (a.seed > 4 ? 1 : -1);
    const reach = way.land * (o.reach ?? 1);
    // As long as it is only on its way, or waits before the other, it keeps its full width.
    const joint = way.land;
    const holds = go > land || o.piece === 'r';
    if (holds) way.land = 1.4;
    // Breath in: the figure sinks and leans away from where it will go.
    sc.tween(at, 130, (u) => { a.stretch = 1 - 0.13 * u; a.lean = -0.1 * f * u; a.wet = u; }, outQuad);
    sc.call(at + 90, () => void (a.way = way));
    const lead = land - at;
    sc.tween(at + 100 + lead * 0.12, Math.max(80, lead * 0.5), (u) => void (a.gone = u), linear);
    sc.tween(at + 90, land - at - 90, (u) => void (way.head = u * reach), o.ease ?? (o.piece === 'b' ? outQuint : o.piece === 'p' ? outCubic : inOut));
    const lag = Math.min(way.leave, reach * 0.55);
    sc.tween(at + 170, Math.max(60, land - at - 170), (u) => void (way.tail = lag * u), inCubic);
    sc.effect(at + 90, () => this.sound.brush(g.wide * 2.6, land - at));
    // While it waits it does not stand still: the stroke draws itself together.
    const near = go > land + 60 ? mix(lag, reach, 0.42) : lag;
    if (near !== lag) sc.tween(land, go - land, (u) => void (way.tail = mix(lag, near, u)), linear);
    // It lands along the back of the new figure, and the rest is painted around that line.
    const gather = o.gather ?? 400;
    if (holds) sc.tween(go, 90, (u) => void (way.land = mix(1.4, joint, u)), linear);
    sc.tween(go, 210, (u) => void (way.head = mix(reach, 1, u)), outCubic);
    sc.tween(go, gather + 20, (u) => void (way.tail = mix(near, 1, u)), inOut);
    sc.call(go + 30, () => {
      Object.assign(a, this.foot(to), { square: to, type, lean: 0, stretch: 1, gone: 0, prog: 0, dry: 0, size: a.size, wet: 1 });
    });
    sc.tween(go + 50, gather, (u) => void (a.prog = u), linear);
    sc.call(go + gather + 40, () => void (a.way = undefined));
    const heavy = o.piece === 'r';
    sc.tween(go + gather * 0.8, heavy ? 320 : 260, (v) => void (a.stretch = 1 + v * (heavy ? 0.045 : 0.08)), ring(heavy ? 1 : 1.5, 3));
    if (heavy) sc.effect(go + gather * 0.6, () => this.sound.knock(0.8));
    sc.tween(go + gather * 0.8, 260, (u) => void (a.wet = 1 - u));
    return go + gather + 40;
  }
  /** The old man is the only one who never lets go of his figure. He walks, coat and all, and one hears it. */
  private walk(sc: Scene, a: Actor, to: Square, at: number, dur: number) {
    const from = { x: a.x, y: a.y };
    const home = this.foot(to);
    const steps = 1 + Math.max(1, Math.round(Math.hypot(home.x - from.x, home.y - from.y) / this.s));
    const f = Math.sign(home.x - from.x) || (a.seed > 4 ? 1 : -1);
    sc.tween(at, dur, (_, v) => {
      const i = Math.min(steps - 1, Math.floor(v * steps));
      const q = v * steps - i;
      const u = (i + inOut(Math.min(1, q * 1.3))) / steps;
      const up = Math.sin(Math.PI * Math.min(1, q * 1.3));
      a.x = mix(from.x, home.x, u);
      a.y = mix(from.y, home.y, u) - up * 0.055 * this.s;
      a.lean = 0.09 * f * up;
      a.turn = (i % 2 ? 0.075 : -0.075) * up;
      a.stretch = 1 + 0.04 * up;
    }, linear);
    for (let i = 0; i < steps; i++) sc.effect(at + (dur * (i + 0.75)) / steps, () => { this.sound.knock(0.22 + 0.1 * i); this.sound.brush(0.07, 160); });
    sc.call(at + dur, () => void Object.assign(a, home, { square: to, lean: 0, turn: 0 }));
    sc.tween(at + dur, 280, (v) => void (a.stretch = 1 - 0.05 * v), ring(1, 3));
    return at + dur + 40;
  }
  /** Somebody is swept away as a stroke, and does not arrive. */
  stream(sc: Scene, a: Actor, path: Path, at: number, wide: number) {
    const way = wayOf({ x: a.x, y: a.y, type: a.type, face: this.faceOf(a.id, a.type), size: this.s * a.size * SIZE[a.type] }, path, null);
    way.wide = wide;
    way.head = way.leave * 0.5;
    // It leaves for good, so nothing narrows it at the end.
    way.land = 1.4;
    sc.call(at, () => void (a.way = way));
    sc.tween(at, 260, (u) => void (a.gone = u), linear);
    sc.tween(at, 380, (u) => void (way.head = mix(way.leave * 0.5, 1, u)), outCubic);
    sc.tween(at + 110, 560, (u) => void (way.tail = u), inOut);
    sc.call(at + 690, () => void (a.way = undefined));
  }
  /** Water on the paper: it swells, the neighbours feel it, and one can hear it creep. */
  water(sc: Scene, c: Ctx, at: number, force: number) {
    const { s } = this;
    const first = c.beat.facts.includes('firstBlood');
    const damp: Damp = { x: c.x, y: c.y + 0.1 * s, r: s, s: 0 };
    const k = (first ? 1.5 : 1) * force;
    sc.call(at, () => void this.damp.push(damp));
    sc.tween(at, 420, (u) => { damp.s = u * Math.min(1.2, k); damp.r = s * (0.9 + 0.85 * u * (first ? 1.6 : 1)); }, outCubic);
    sc.tween(at + 900, 1000, (u) => void (damp.s = (1 - u) * Math.min(1.2, k)));
    sc.call(at + 1900, () => void (this.damp = this.damp.filter((d) => d !== damp)));
    sc.effect(at, () => this.sound.bloom(force));
    this.stir(sc, c.beat.capture!.square, at + 20, 0.09 * force * (first ? 1.5 : 1), [c.beat.id, c.beat.capture!.id], first ? 9 : 2.3);
  }
  /** Neighbours bend away and come back. */
  stir(sc: Scene, square: Square, at: number, force: number, except: string[], far = 2.3) {
    const c = centre(this.lay, square);
    for (const a of this.actors.values()) {
      if (except.includes(a.id)) continue;
      const [dx, dy] = [a.x - c.x, a.y - FOOT * this.s - c.y];
      const d = Math.hypot(dx, dy) / this.s;
      if (d > far) continue;
      const f = (force / Math.max(0.8, d)) * (dx ? Math.sign(dx) : a.seed > 4 ? 0.5 : -0.5);
      sc.tween(at + d * 40, force > 0.06 ? 520 : 300, (v) => void (a.lean = v * f * 2.2), ring(1.2, 2.4));
    }
  }
  /** Moves the eye. Always comes back through `cast`. */
  gaze(sc: Scene, at: number, dur: number, to: { x: number; y: number; z: number }, ease: Ease = inOut) {
    if (this.calm || this.steady) return;
    let from: Camera | undefined;
    sc.tween(at, dur, (u) => {
      from ??= { ...this.cam, ...(this.cam.z <= 1.001 && { x: to.x, y: to.y }) };
      this.cam = { x: mix(from.x, to.x, u), y: mix(from.y, to.y, u), z: mix(from.z, to.z, u) };
    }, ease);
  }
  shot(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) { this.nextShot = shot; }

  // ---- The moves ---------------------------------------------------------------------------------

  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.waiting = undefined;
    this.scenes.skip(true);
    const shot = this.nextShot;
    this.nextShot = undefined;
    const hero = this.actors.get(beat.id);
    const before = this.past;
    this.past = [...this.past, beat];
    this.close = undefined;
    if (!hero) return this.show(after, this.past);
    this.pieces = after;
    const t = this.traces(beat, before);
    this.hush = true;
    this.redraw();
    // The move itself comes first in the list: skipping must finish it before `sc` casts everybody anew.
    const inner = this.scenes.start();
    const sc = this.scenes.start();
    const victim = beat.capture && this.actors.get(beat.capture.id);
    const film = pace === 'film';
    this.steady = pace === 'brisk' || pace === 'instant';
    // In the film the eye is there first.
    const lead = film && shot && shot.kind !== 'wide' && !this.calm ? 620 : 0;
    if (lead) {
      const at = shot!.squares.map((q) => centre(this.lay, q));
      const m = { x: at.reduce((s, p) => s + p.x, 0) / at.length, y: at.reduce((s, p) => s + p.y, 0) / at.length };
      this.gaze(sc, 0, lead + 200, { ...m, z: shot!.kind === 'close' ? 2 : 1.6 });
    }
    if (lead) inner.time = -lead;
    this.act(inner, beat, before, hero, victim, t, pace);
    const mate = beat.end?.kind === 'checkmate';
    if (lead && !mate) {
      // Look a little longer, then step back.
      const home = centre(this.lay, beat.to);
      this.gaze(sc, inner.end + lead + 350, 900, { ...home, z: 1 });
    }
    // After a mate the eye stays there for the ending. If none is asked for, it steps back.
    if (mate && !this.calm && !this.steady) {
      let z = 1;
      sc.tween(inner.end + lead - 500, 500, (u) => {
        if (!u) z = this.cam.z;
        if (!this.waiting) this.cam = { ...this.cam, z: mix(z, 1, u) };
      });
    }
    const end = Math.max(inner.end + lead, sc.end);
    sc.call(end, () => {
      const { cam } = this;
      this.cast(after);
      if (mate && this.waiting && !this.steady) this.cam = cam;
    });
    const limit = pace === 'brisk' ? (beat.end ? BUDGET.big : beat.promotion || beat.facts.includes('firstQueenFall') ? BUDGET.big : beat.capture ? BUDGET.capture : BUDGET.quiet) : Infinity;
    sc.speed = inner.speed = Math.max(1, end / limit);
    if (pace === 'instant') this.scenes.skip();
    this.host.wake();
  }

  private act(sc: Scene, beat: Beat, before: readonly Beat[], hero: Actor, victim: Actor | undefined, t: ReturnType<InkWorld['traces']>, pace: Pace) {
    // A figure carried by hand does not travel again: it is set down, or strikes from where it was let go.
    const hand = hero.held ?? (this.dropped?.from === beat.from ? this.dropped : undefined);
    this.dropped = undefined;
    const path: Path = [...t.path];
    if (hand) {
      hero.held = undefined;
      Object.assign(hero, { x: hand.x, y: hand.y });
      [path[0], path[1]] = [hand.x, hand.y - 0.3 * this.s];
      for (const i of [0, 1]) {
        path[2 + i] = mix(path[i]!, path[6 + i]!, 0.33);
        path[4 + i] = mix(path[i]!, path[6 + i]!, 0.66);
      }
    }
    const g = GAIT[beat.piece];
    let stands: number;
    if (this.calm) stands = this.calmMove(sc, beat, hero, victim, t);
    else if (victim) {
      const act = actFor(beat, before);
      const c = { ...this.ctx(beat, path) };
      const times = act.play(sc, c, t.parts, { hero, victim });
      stands = times.stands;
      const queen = beat.facts.includes('firstQueenFall');
      this.paintIn(sc, t.line, Math.max(0, times.grows - 300), 500, inOut, 2.4);
      const grow = queen ? 2100 : 1000;
      if (queen) {
        this.mourn(sc, times.grows - 250, victim.id);
        if (!beat.promotion && !beat.end) {
          // Down here first; then one slow look up, to where she is now.
          const sky = t.grows!.land!;
          if (pace !== 'film') this.gaze(sc, 60, 620, { x: c.x, y: c.y, z: 1.7 });
          this.gaze(sc, times.grows - 180, 1350, { x: sky.x + sky.w / 2, y: sky.y - sky.h / 2, z: 1.55 });
          if (pace !== 'film') this.gaze(sc, times.grows + 1900, 800, { x: c.x, y: c.y, z: 1 });
        }
      }
      this.paintIn(sc, t.grows!, times.grows, grow);
      sc.effect(times.grows, () => this.sound.brush(0.25, grow * 0.7));
      sc.call(times.grows, () => void this.actors.delete(victim.id));
      if (beat.facts.includes('firstBlood') && pace === 'full' && !queen && !beat.end && !beat.promotion) {
        const at = { x: c.x, y: c.y };
        this.gaze(sc, 0, 480, { ...at, z: 1.16 });
        this.gaze(sc, times.grows, 900, { ...at, z: 1 });
      }
      if (beat.facts.includes('veteran')) this.girdle(sc, hero, stands + 120);
    } else if (hand) {
      const to = this.foot(beat.to);
      sc.call(0, () => void Object.assign(hero, { square: beat.to }));
      sc.tween(0, 130, (u) => { hero.x = mix(hand.x, to.x, u); hero.y = mix(hand.y, to.y, u); }, outQuad);
      sc.effect(110, () => this.sound.knock(beat.piece === 'r' ? 0.7 : 0.15));
      sc.tween(110, 300, (v) => void (hero.stretch = 1 + v * 0.1), ring(1.5, 3));
      this.paintIn(sc, t.line, 60, 380, inOut, 2.4);
      stands = 160;
    } else {
      const squares = Math.hypot(path[6] - path[0], path[7] - path[1]) / this.s;
      const dur = Math.min(900, g.ms + g.more * (squares - 1));
      stands = this.fly(sc, hero, beat.to, path, 0, { piece: beat.piece, hit: dur * 0.54, gather: dur * 0.42 });
      this.paintIn(sc, t.line, dur * 0.3, dur * 0.46, inOut, 2.4, 260);
      this.stir(sc, beat.to, dur * 0.72, beat.piece === 'r' ? 0.05 : 0.018, [beat.id]);
    }
    if (beat.end?.kind === 'checkmate' && pace === 'full' && !beat.promotion) {
      // The last move has its own shot: who comes, and to whom.
      const k = this.pieces.find((p) => p.type === 'k' && p.color !== beat.color);
      const [a, b] = [centre(this.lay, beat.to), centre(this.lay, k?.square ?? beat.to)];
      const far = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / this.s;
      this.gaze(sc, 0, 620, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: clamp(Math.min(this.lay.w, this.lay.h) / this.s / (far + 3), 1.2, 1.9) });
    }
    if (beat.castle && !this.calm) {
      // The wall goes round behind him and shuts like a door.
      const rook = this.actors.get(beat.castle.rookId);
      if (rook) {
        const [a, b] = [this.foot(beat.castle.from), this.foot(beat.castle.to)];
        const h = 0.38 * this.s;
        const up = 1.15 * this.s;
        const over: Path = [a.x, a.y - h, a.x + (b.x - a.x) * 0.15, a.y - h - up, b.x - (b.x - a.x) * 0.1, b.y - h - up, b.x, b.y - h];
        const done = this.fly(sc, rook, beat.castle.to, over, stands * 0.55, { piece: 'r', hit: 430, gather: 330 });
        this.stir(sc, beat.castle.to, done - 60, 0.07, [beat.id, rook.id]);
        stands = done;
      }
    }
    t.extra.forEach((m) => {
      this.paintIn(sc, m, stands - 80, beat.facts.includes('kingAlone') ? 1500 : 420, inOut, 1.6);
      sc.effect(stands - 80, () => this.sound.brush(0.15, 700));
    });
    if (beat.promotion) stands = this.transfigure(sc, beat, hero, stands - (this.calm ? -120 : 160));
    sc.call(stands + 40, () => this.speak());
    sc.effect(stands + 60, () => this.sound.phrase(beat.tension));
    return stands;
  }

  /** A queen has fallen: nobody moves, everyone looks down, and the sky is painted. */
  private mourn(sc: Scene, at: number, id: string) {
    for (const a of this.actors.values()) {
      if (a.id === id) continue;
      const f = this.faceOf(a.id, a.type);
      const wait = a.seed * 22;
      sc.tween(at + wait, 520, (u) => { a.tone = 1 - 0.42 * u; a.lean = 0.1 * f * u; a.stretch = 1 - 0.05 * u; });
      sc.tween(at + 1750 + wait, 620, (u) => { a.tone = 0.58 + 0.42 * u; a.lean = 0.1 * f * (1 - u); a.stretch = 0.95 + 0.05 * u; });
    }
    sc.effect(at, () => this.sound.bow(2, 5, 0.04));
  }
  /** The third one it has taken. It ties a sash, and keeps it. */
  private girdle(sc: Scene, a: Actor, at: number) {
    sc.call(at, () => void (a.sash = 0.001));
    sc.tween(at, 420, (u) => void (a.sash = Math.max(0.001, u)), inOut);
    sc.tween(at, 420, (v) => void (a.stretch = 1 + 0.07 * v), ring(1, 2));
    sc.effect(at, () => this.sound.brush(0.12, 380));
  }

  /**
   * The walker has come to the end of the paper. Everybody grows quiet; its whole way is wet once more, from the first
   * square to the last; then the brush paints over it, stroke upon stroke, what it always was. It keeps the scarf.
   */
  private transfigure(sc: Scene, beat: Beat, hero: Actor, at: number) {
    const type = beat.promotion!;
    const { s } = this;
    if (this.calm) {
      sc.tween(at, 500, (u) => void (hero.tone = 1 - u));
      sc.call(at + 500, () => void Object.assign(hero, { type, prog: 0, tone: 1, scarf: 0.001 }));
      sc.tween(at + 520, 1500, (u) => { hero.prog = u; }, linear);
      sc.tween(at + 1700, 500, (u) => void (hero.scarf = Math.max(0.001, u)));
      return at + 2250;
    }
    for (const a of this.actors.values()) {
      if (a === hero) continue;
      sc.tween(at, 450, (u) => void (a.tone = 1 - 0.62 * u));
      sc.tween(at + 2500 + a.seed * 20, 600, (u) => void (a.tone = 0.38 + 0.62 * u));
    }
    const home = centre(this.lay, beat.to);
    // As close as one looks at a face. On a file at the edge the board keeps a third of the picture.
    const { lay } = this;
    const z = clamp((0.36 * Math.min(lay.w, lay.h)) / s, 1.8, 2.9);
    const side = Math.sign(lay.x + 4 * s - home.x) * 0.3 * s;
    const close = { x: home.x + side, y: home.y - 0.12 * s, z };
    this.gaze(sc, at + 260, 780, close);
    // The way it came. Where it stood still, the line gathers.
    const steps = beat.hero.path.map((q) => centre(this.lay, q));
    const p: number[] = [];
    steps.forEach((c, i) => {
      p.push((c.x - home.x) / s, -(c.y - home.y) / s - 0.1, i === 0 ? 0.01 : i === steps.length - 1 ? 0.045 : 0.05);
      const n = steps[i + 1];
      if (n) p.push(((c.x + n.x) / 2 - home.x) / s + (i % 2 ? 0.13 : -0.13), -((c.y + n.y) / 2 - home.y) / s - 0.1 + (i % 2 ? 0.1 : -0.1), 0.02);
    });
    const trail = this.overlay(sc, [{ p, tone: 2.4, fade: 3.4, dry: 0.42, dryEnd: 0.16, wet: 0.6, when: [0, 1] }], home.x, home.y, at + 40, 600, inOut);
    sc.effect(at + 40, () => this.sound.brush(0.2, 600));
    sc.tween(at + 640, 380, (u) => void (trail.gone = u), inOut);
    sc.call(at + 1030, () => this.lift(trail));
    sc.tween(at + 640, 260, (u) => { hero.wet = u; hero.stretch = 1 + 0.12 * u; }, outCubic);
    // Two of them stand on one square for a while: the walker, and who it is.
    const t0 = at + 900;
    const born = this.actor({ id: hero.id, color: hero.color, type, square: beat.to });
    Object.assign(born, { prog: 0, swell: 1.42, wet: 1, scarf: 0, sash: 0 });
    sc.call(t0, () => void this.extras.push(born));
    sc.tween(t0, 1300, (u) => void (born.prog = u), linear);
    [0, 0.2, 0.42, 0.62, 0.8].forEach((u, i) => sc.effect(t0 + u * 1300, () => this.sound.brush(i < 1 ? 0.15 : 0.55, 280)));
    sc.tween(t0 + 480, 700, (u) => void (hero.gone = u), linear);
    const down = t0 + 1360;
    sc.tween(down, 260, (u) => void (born.swell = 1.42 - 0.42 * u), outBack(1.4));
    const damp: Damp = { x: home.x, y: home.y, r: s, s: 0 };
    sc.call(down + 130, () => void this.damp.push(damp));
    sc.effect(down + 130, () => { this.sound.knock(0.9); this.sound.phrase(0.8, true); });
    sc.tween(down + 130, 1100, (u, v) => { damp.r = s * (0.8 + 2.4 * u); damp.s = Math.sin(Math.PI * v); }, outCubic);
    this.stir(sc, beat.to, down + 130, 0.12, [hero.id], 9);
    // Last of all the scarf, as if it had been forgotten.
    sc.call(down + 260, () => void (born.scarf = 0.001));
    sc.tween(down + 260, 420, (u) => void (born.scarf = Math.max(0.001, u)), inOut);
    sc.effect(down + 260, () => this.sound.brush(0.05, 420));
    if (!beat.end) this.gaze(sc, down + 600, 480, { ...close, z: 1 });
    sc.call(down + 1100, () => {
      Object.assign(hero, { type, gone: 0, prog: 1, scarf: 1, stretch: 1, wet: 0 });
      this.extras = [];
    });
    return down + 1100;
  }

  /** Calm: one figure fades into wet paper while the brush paints it again elsewhere. */
  private calmMove(sc: Scene, beat: Beat, hero: Actor, victim: Actor | undefined, t: ReturnType<InkWorld['traces']>) {
    if (victim) {
      sc.tween(0, 600, (u) => void (victim.tone = 1 - u));
      sc.call(600, () => void this.actors.delete(victim.id));
      t.parts.forEach((m) => this.paintIn(sc, m, 150, 700, outQuad));
      this.paintIn(sc, t.grows!, 600, 1100);
      sc.effect(150, () => this.sound.drop(0.5));
    }
    const rook = beat.castle && this.actors.get(beat.castle.rookId);
    for (const [a, to] of [[hero, beat.to], ...(rook ? [[rook, beat.castle!.to]] : [])] as [Actor, Square][]) {
      sc.tween(0, 280, (u) => void (a.tone = 1 - u));
      sc.call(280, () => void Object.assign(a, this.foot(to), { square: to, prog: 0, tone: 1 }));
      sc.tween(290, 520, (u) => { a.prog = u; a.wet = 1 - u; }, linear);
    }
    sc.effect(280, () => this.sound.brush(GAIT[beat.piece].wide * 2, 420));
    this.paintIn(sc, t.line, 150, 400);
    return 830;
  }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    if (pace === 'instant') return;
    const sc = this.scenes.start();
    const { calm } = this;
    this.free(this.dry);
    this.dry = [];
    this.life.forget();
    this.repaint = true;
    this.open = 0;
    this.through = 0;
    // It lies where it lay behind the setup page, if that place is still free: beginning a game must not move it.
    const { lay, rest: old } = this;
    const i = this.host.insets();
    const stays = old && old.since < 200 && old.w === lay.w && old.h === lay.h
      && Math.max(old.sheet[2], lay.across ? 0 : old.brush[2]) <= lay.w - i.right && Math.max(old.sheet[3], lay.across ? 0 : old.roll[1] + old.roll[3]) <= lay.h - i.bottom;
    const rest = (this.rest = stays ? { ...old, since: 0 } : { ...lying(lay, i), since: 0 });
    const home = range(lay, 0);
    home.shape[3] += this.life.helped;
    this.range = { ...home, ...rest.land };
    if (!calm) {
      // The eye comes closer while it unrolls, and the old hill stays on its paper.
      const near = (u: number) => inOut(u) * 0.6 + outCubic(u) * 0.4;
      sc.tween(120, 1500, (u) => {
        this.open = u;
        for (const k of ['x', 'y', 'w', 'h', 'unit'] as const) this.range[k] = mix(rest.land[k], home[k], u);
      }, near);
      sc.effect(120, () => this.sound.roll(1450));
    } else {
      sc.tween(120, 460, (u) => void (this.range.tone = home.tone * (1 - u)));
      sc.tween(120, 1000, (u) => void (this.through = u));
      sc.call(600, () => void (this.range = { ...home, age: 0 }));
      sc.tween(620, 1800, (u) => void (this.range.age = u));
    }
    this.ground().forEach((m, row) => {
      this.paintIn(sc, m, 800 + row * 85, 620, inOut);
      sc.effect(800 + row * 85, () => this.sound.brush(0.5, 480));
    });
    this.shore().forEach((m) => this.paintIn(sc, m, 2300, 1100));
    // Both armies grow from their kings outwards, one master and one pupil.
    for (const a of this.actors.values()) {
      const f = Math.abs(a.square.charCodeAt(0) - 100.5);
      const own = a.color === 'b' ? 0 : 260;
      const at = 1150 + own + (a.type === 'p' ? 620 : 0) + f * 190 + a.seed * 14;
      const dur = a.type === 'p' ? 900 : 1500;
      sc.tween(0, 0, () => void (a.prog = 0));
      sc.tween(at, dur, (u) => { a.prog = u; a.wet = 1; }, linear);
      sc.tween(at + dur, 500, (u) => void (a.wet = 1 - u));
      if (a.type !== 'p') sc.effect(at, () => this.sound.brush(0.15, 300));
    }
    sc.effect(3500, () => this.sound.phrase(0.2, true));
    sc.call(sc.end, () => { this.open = 1; this.through = 0; this.range = home; this.cast(this.pieces); });
    if (pace === 'brisk') sc.speed = sc.end / BUDGET.big;
    this.host.wake();
  }

  end(result: Result, pace: Pace) {
    // The last move may still be in the air; it lands first.
    if (this.scenes.busy() && pace !== 'instant') this.waiting = { result, pace };
    else this.finish(result, pace);
    this.host.wake();
  }
  private finish(result: Result, pace: Pace) {
    this.waiting = undefined;
    this.scenes.skip(true);
    this.close = undefined;
    const { cam } = this;
    this.steady = pace === 'brisk' || pace === 'instant';
    playEnd.scene(this, result, pace);
    // The eye is still where the last blow fell.
    if (!this.calm && !this.steady) this.cam = cam;
    if (pace === 'instant') this.scenes.skip();
  }
  skip() {
    this.scenes.skip(true);
    const w = this.waiting;
    if (w) {
      this.finish(w.result, 'instant');
      this.scenes.skip(true);
    }
    this.dirty = true;
  }
  busy() { return !!this.waiting || this.scenes.busy(); }

  gesture(color: Color, gesture: Gesture) { this.life.gesture(color, gesture); }

  // ---- Touch -----------------------------------------------------------------------------------

  mark(marks: Marks) {
    this.marks = marks;
    this.redraw();
  }
  private redraw() {
    const { marks } = this;
    const strokes: Stroke[] = [];
    const cell = (q: Square) => {
      const c = centre(this.lay, q);
      return { x: (c.x - this.lay.x) / this.s, y: -(c.y - this.lay.y) / this.s };
    };
    const under = (q: Square, w: number, tone: number, half: number) => {
      const { x, y } = cell(q);
      strokes.push({ p: [x - half, y - 0.455, w * 0.8, x, y - 0.465, w, x + half, y - 0.45, w * 0.35], tone, dry: 0.1, dryEnd: 0.45, wet: 0.2, when: [0, 1], seed: 3 });
    };
    if (marks.last && !this.hush && !this.close) {
      under(marks.last.from, 0.022, 0.8, 0.3);
      under(marks.last.to, 0.03, 1.5, 0.4);
    }
    if (marks.focus && marks.focus !== marks.selected) under(marks.focus, 0.02, 1.2, 0.42);
    if (marks.selected) under(marks.selected, 0.05, 3, 0.43);
    for (const t of marks.targets) {
      const { x, y } = cell(t.square);
      if (!t.capture) strokes.push({ p: [x - 0.012, y, 0.085, x + 0.014, y - 0.006, 0.09], tone: 1.5, wet: 0.9, when: [0, 1], seed: x + y });
      else
        // Two corners, as one would frame what is to be cut out.
        for (const f of [-1, 1])
          strokes.push({ p: [x + 0.44 * f, y + 0.06 * f, 0.028, x + 0.44 * f, y + 0.44 * f, 0.044, x + 0.06 * f, y + 0.44 * f, 0.016], straight: true, tone: 2.8, dry: 0.05, dryEnd: 0.4, wet: 0.2, when: [0, 1], seed: x + f });
    }
    if (this.markMesh) freeMesh(this.painter.gl, this.markMesh);
    this.markMesh = strokes.length ? mesh(this.painter.gl, strokes) : undefined;
    this.markProg = 0;
    this.dirty = true;
    this.host.wake();
  }
  /** The figures stand again: now the marks of this move may be seen. */
  private speak() {
    this.hush = false;
    this.redraw();
  }
  /** The seal is pressed when the blow has landed, never before; the mate keeps it for its own end. */
  private seal() {
    const want = this.hush || this.close || this.waiting ? null : this.marks.check;
    if (want === this.sealOn) return;
    this.sealOn = want;
    this.sealProg = 0;
    this.dirty = true;
    if (!want) return;
    this.sealTwice = !!this.past.at(-1)?.facts.includes('doubleCheck');
    this.sound.seal();
    if (this.sealTwice) this.sound.seal(0.22);
    if (this.calm) return;
    const king = [...this.actors.values()].find((a) => a.square === want);
    const { x, y } = centre(this.lay, want);
    const damp: Damp = { x, y, r: this.s * 0.9, s: 0 };
    this.damp.push(damp);
    const sc = this.scenes.start(true);
    sc.tween(60, 700, (v) => { damp.s = Math.max(0, Math.sin(Math.PI * v)) * 0.8; damp.r = this.s * (0.7 + v * 0.7); }, linear);
    sc.call(780, () => void (this.damp = this.damp.filter((d) => d !== damp)));
    if (king) sc.tween(70, 420, (v) => { king.stretch = 1 + 0.12 * v; king.lean = 0.05 * v; }, ring(1.5, 3));
  }
  /** The frame pressed around a king, and the whole seal that closes a game. */
  private seals(): Print[] {
    const out: Print[] = [];
    const e = 0.445;
    const w = 0.036;
    const bar = (p: number[]): Stroke => ({ p, kind: 'seal', tone: 1.35, flat: [1, 1], wet: 0, when: [0, 0.01] });
    this.frameMesh ??= mesh(this.painter.gl, [bar([-e, e, w, e, e, w]), bar([-e, -e, w, e, -e, w]), bar([-e, e - w, w, -e, -e + w, w]), bar([e, e - w, w, e, -e + w, w])]);
    if (this.sealOn) {
      const c = centre(this.lay, this.sealOn);
      const u = outCubic(clamp(this.sealProg * 2));
      const base = { mesh: this.frameMesh, x: c.x, y: c.y, seed: 4 };
      if (this.sealTwice) {
        const v = outCubic(clamp(this.sealProg * 2 - 1));
        out.push({ ...base, x: c.x + 0.05 * this.s, y: c.y - 0.04 * this.s, scale: this.s * (1.2 - 0.12 * v), tone: v * 0.8, turn: 0.11, seed: 9 });
      }
      out.push({ ...base, scale: this.s * (1.08 - 0.08 * u), tone: u, turn: 0.012 });
    }
    const red = this.close?.red;
    if (red && red.tone > 0) {
      // Two squares of a board and nothing written: whoever reads it was there.
      this.stampMesh ??= mesh(this.painter.gl, [
        bar([-0.45, 0.42, 0.05, 0.45, 0.42, 0.05]), bar([-0.45, -0.42, 0.05, 0.45, -0.42, 0.05]),
        bar([-0.42, 0.38, 0.05, -0.42, -0.38, 0.05]), bar([0.42, 0.38, 0.05, 0.42, -0.38, 0.05]),
        bar([-0.3, 0.155, 0.135, -0.02, 0.155, 0.135]), bar([0.02, -0.155, 0.135, 0.3, -0.155, 0.135]),
      ]);
      out.push({ mesh: this.stampMesh, x: red.x, y: red.y, scale: red.size * red.swell, seed: 5, tone: red.tone, turn: -0.03 });
    }
    return out;
  }

  drag(at: { from: Square; x: number; y: number } | null) {
    for (const a of this.actors.values()) {
      if (at && a.square === at.from) {
        const y = at.y + 0.3 * this.s;
        const lean = a.held ? clamp(a.held.lean * 0.8 - (at.x - a.held.x) * 0.006, -0.22, 0.22) : 0;
        if (!a.held) this.sound.brush(0.05, 90);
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
  poke(x: number, y: number) { return this.life.touch(x, y); }
  hover(x: number, y: number) { return this.life.hover(x, y); }

  // ---- Frames ----------------------------------------------------------------------------------

  frame(dt: number) {
    this.scenes.update(dt);
    if (this.rest) this.rest.since += dt;
    if (this.waiting && !this.scenes.busy()) this.finish(this.waiting.result, this.waiting.pace);
    this.dropped = undefined;
    if (this.hush && !this.scenes.busy()) this.speak();
    this.seal();
    // The runner gives at most 50 ms per frame, so the time slept through is counted here.
    const slept = Math.max(dt, this.lastWait);
    if (!this.busy()) this.life.pass(slept);
    if (this.markProg < 1) { this.markProg = Math.min(1, this.markProg + dt / 170); this.dirty = true; }
    if (this.sealOn && this.sealProg < 1) { this.sealProg = Math.min(1, this.sealProg + dt / (this.sealTwice ? 460 : 260)); this.dirty = true; }
    const moving = this.scenes.active();
    if (moving || this.dirty) this.draw();
    if (moving || this.waiting || this.markProg < 1 || (this.sealOn && this.sealProg < 1)) {
      this.lastWait = 0;
      return 0;
    }
    return (this.lastWait = this.life.next());
  }

  private poses(a: Actor): Print[] {
    const size = this.s * a.size * SIZE[a.type] * a.swell;
    const base: Print = {
      mesh: this.keep(a.color + a.type, () => figure(a.type, a.color)), x: a.x, y: a.y, scale: size, seed: a.seed, face: this.faceOf(a.id, a.type),
      prog: a.prog, gone: a.gone, tone: a.tone, wet: a.wet, dry: a.dry, lean: a.lean, stretch: a.stretch, turn: a.turn + a.turn0, melt: a.melt, warp: a.warp,
    };
    if (a.held) Object.assign(base, { x: a.held.x, y: a.held.y, lean: a.held.lean, scale: size * 1.18, wet: 1 });
    else if (this.marks.selected === a.square && !a.way) Object.assign(base, { stretch: a.stretch * 1.05, wet: 1 });
    if (a.prog <= 0 || a.gone >= 1 || a.tone <= 0) return [];
    const out = [base];
    // What it wears goes where it goes, and is the last to be painted and the first to be lost.
    const worn = clamp(1 - a.gone * 3) * clamp(a.prog * 4 - 3);
    if (a.scarf) out.push({ ...base, mesh: this.keep(`${a.type}scarf`, () => scarf(a.type)), prog: a.scarf, gone: 0, tone: a.tone * worn });
    if (a.sash) out.push({ ...base, mesh: this.keep(`${a.color}${a.type}sash`, () => sash(a.type, a.color)), prog: a.sash, gone: 0, tone: a.tone * worn });
    if (!a.cut) return out;
    const [nx, ny, off, gap] = a.cut;
    return out.flatMap((p) => [1, -1].map((k) => ({
      ...p, cut: [nx, ny, off, k] as [number, number, number, number],
      // Apart, and along the cut: each half slides off the other.
      x: p.x + (nx * gap * 0.35 + ny * gap) * k * size, y: p.y + (-ny * gap * 0.35 + nx * gap) * k * size, turn: p.turn! + gap * 0.35 * k,
    })));
  }
  private flights(a: Actor): Print[] {
    if (!a.way || a.way.head - a.way.tail < 0.004) return [];
    const out: Print[] = [];
    if (a.type === 'n' && a.way.joint !== undefined) {
      // In the arc, and only there, one sees that it is a horse.
      const { points, head, joint } = a.way;
      const at = (t: number) => { const u = clamp(t) * 23; const i = Math.min(22, Math.floor(u)); return [0, 1].map((o) => mix(points[i * 2 + o]!, points[i * 2 + 2 + o]!, u - i)) as [number, number]; };
      const t = Math.min(head, joint) - 0.05;
      const [[x, y], [x0, y0], [x1, y1]] = [at(t), at(t - 0.07), at(t + 0.07)];
      const f = x1 < x0 ? -1 : 1;
      const tone = clamp((a.gone - 0.25) * 2.4) * clamp(1 - ((head - joint) / (1 - joint)) * 1.6);
      if (tone > 0.01) out.push({ mesh: this.keep(`${a.color}leap`, () => leap(a.color)), x, y, scale: this.s * 0.92, seed: a.seed, face: f, turn: clamp(Math.atan2(f * (y0 - y1), f * (x1 - x0)), -1, 1) * f * f, tone: a.tone * tone, wet: 0.6 });
    }
    return [...out, { mesh: this.keep(`${a.color}${a.type}flight`, () => flight(a.type, a.color)), x: 0, y: 0, scale: this.s, seed: a.seed, prog: 1, tone: a.tone, wet: 0.7, flight: a.way }];
  }

  /** Lines pale as others are laid over them; a square where many have fallen keeps the last two clearly. */
  private age(m: Mark, all: Mark[]) {
    if (!m.fades || m.ply === undefined) return { tone: 1, dry: 0 };
    const age = Math.max(0, this.past.length - m.ply);
    if (m.fades === 'line' && this.lay.plain) return { tone: 1.5, dry: 0 };
    if (m.fades === 'line') return { tone: Math.max(0.3, 1 - 0.035 * age), dry: Math.min(0.2, age * 0.008) };
    const later = new Set<number>();
    for (const o of all) if (o.fades === 'stain' && o.ply! > m.ply && Math.hypot(o.cx! - m.cx!, o.cy! - m.cy!) < this.s * 1.1) later.add(o.ply!);
    return { tone: Math.max(0.6, 1 - 0.012 * age) * (later.size >= 2 ? 0.42 : later.size ? 0.75 : 1), dry: 0 };
  }
  dryOut(list: Mark[]) {
    const old = list.filter((m) => !m.air).map((m) => {
      const { tone, dry } = this.age(m, this.dry);
      return {
        ...m,
        ...(m.print && { print: { ...m.print, prog: 1, wet: 0, tone, dry } }),
        ...(m.bloom && { bloom: { ...m.bloom, age: 1, dryness: 1, tone: m.bloom.tone * tone } }),
        ...(m.land && { land: { ...m.land, age: 1 } }),
      };
    });
    this.painter.prints(old.flatMap((m) => (m.ground ? [m.print!] : [])), true);
    this.paint(old.filter((m) => !m.ground));
  }
  /** In the order they were painted: a later hill hides what lies behind it. */
  paint(list: Mark[]) {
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
  /** The dry layer has to be painted again. */
  again() { this.repaint = this.dirty = true; }
  /** The marks of the last move and the pressed frame leave before the ending. */
  quiet() {
    this.hush = false;
    this.redraw();
  }
  /** Everything as it is for good, in the present layout: for the poster. */
  pose() {
    this.close?.place(this);
    this.cast(this.pieces);
    this.rebuild();
    this.camDrawn = 'home';
    const marks = this.markMesh;
    this.markMesh = undefined;
    this.draw();
    this.markMesh = marks;
  }

  draw() {
    const { painter, lay, s } = this;
    const cam = `${this.cam.x.toFixed(2)} ${this.cam.y.toFixed(2)} ${this.cam.z.toFixed(4)}`;
    if (this.cam.z <= 1.0005 ? this.camDrawn !== 'home' : cam !== this.camDrawn) {
      this.camDrawn = this.cam.z <= 1.0005 ? 'home' : cam;
      painter.look(this.cam.z <= 1.0005 ? { x: 0, y: 0, z: 1 } : this.cam);
      this.repaint = true;
    }
    if (this.repaint) {
      painter.onto('still', true);
      this.dryOut(this.dry);
      this.repaint = false;
    } else if (this.toDry.length) {
      painter.onto('still', false);
      this.dryOut(this.toDry);
    }
    this.toDry = [];
    painter.onto('live', true);
    const moon = [...this.dry, ...this.wet].find((m) => m.what === 'moon')?.land;
    this.range.moon = moon && moon.age > 0 ? [moon.x + moon.w / 2, moon.y - moon.h / 2, 0.46 * moon.unit * Math.min(1, moon.age * 2.5)] : undefined;
    painter.lands([this.range]);
    const air = this.dry.filter((m) => m.air);
    if (air.length) this.paint(air);
    this.paint(this.wet);
    const under: Print[] = [];
    if (this.markMesh) under.push({ mesh: this.markMesh, x: lay.x, y: lay.y, scale: s, seed: 2, prog: this.markProg, wet: 0.4 });
    under.push(...this.seals());
    painter.prints(under);
    const order = [...this.actors.values()].sort((a, b) => Number(!!a.held) - Number(!!b.held) || a.y - b.y);
    painter.prints(order.flatMap((a) => this.poses(a)));
    painter.prints(this.extras.flatMap((a) => this.poses(a)));
    painter.prints([...order, ...this.extras].flatMap((a) => this.flights(a)));
    painter.prints(this.over);
    painter.present(this.sheet(), this.damp);
    this.dirty = false;
  }
  sheet(): Sheet {
    const { lay, s } = this;
    const c = this.close;
    const out: Sheet = {
      across: lay.across, sheet: lay.sheet, roll: lay.roll, // On the finished picture there is no board any more, so nothing has to stay behind it.
      board: lay.plain ? [-99, -99, -98, -98] : [lay.x, lay.y, lay.x + s * 8, lay.y + s * 8],
      air: [lay.plain ? 0.3 : c ? 1 - 0.45 * c.recede : 1, c?.recede ?? 0, 0, 0],
      blind: c?.blind ?? this.life.hint ?? [0, 0, 1, 0],
    };
    const { open: u, rest } = this;
    if (u >= 1 || !rest) return out;
    const to = <T extends number[]>(a: T, b: T) => a.map((v, i) => mix(v, b[i]!, u)) as T;
    const [a, cx, cy] = rest.tilt;
    // Somebody takes the brush: away from the paper, before that arrives.
    const away = inOut(clamp(u * 2.2)) * (lay.across ? lay.h : lay.w) * 0.8;
    const [bx, by] = lay.across ? [0, away] : [away, 0];
    const b = rest.brush;
    return {
      ...out, sheet: to(rest.sheet, lay.sheet), roll: to(rest.roll, lay.roll),
      rest: { tilt: [a * (1 - u), cx, cy, Math.max(0.001, 1 - u)], brush: [b[0] + bx, b[1] + by, b[2] + bx, b[3] + by], fade: this.through, sheet: lay.sheet, roll: lay.roll },
    };
  }

  resize(width: number, height: number, dpr: number) {
    const next = layout(width, height, this.host.insets(), this.host.flipped());
    const same = JSON.stringify(next) === JSON.stringify(this.lay);
    this.size = { w: width, h: height };
    this.dpr = Math.min(dpr, [1.25, 2, 3][this.host.quality()]!);
    this.painter.resize(width, height, this.dpr);
    this.camDrawn = 'home';
    if (!same) {
      this.skip();
      this.lay = next;
      this.close?.place(this);
      this.cast(this.pieces);
      this.rebuild();
      this.redraw();
    }
    this.repaint = true;
    this.dirty = true;
  }
  /** After the poster has used the brushes for its own picture. */
  restore() {
    this.close?.place(this);
    this.painter.resize(this.size.w, this.size.h, this.dpr);
    this.camDrawn = 'home';
    this.cast(this.pieces);
    this.rebuild();
    this.redraw();
    this.draw();
  }
  async poster() {
    this.skip();
    return composePoster(this);
  }

  dispose() {
    this.scenes.skip(true);
    this.waiting = undefined;
    this.sound.dispose();
    this.free(this.dry);
    this.freeOver();
    this.painter.dispose();
    this.canvas.remove();
  }
}
