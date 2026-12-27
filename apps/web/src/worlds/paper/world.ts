import type { Beat, PieceState, Square } from '@chess/core';
import { Matrix4, NeutralToneMapping, Color as Color3, Vector3 } from 'three';
import { mixView, Stage3D, squareFrom, type View } from '../kit/stage3d';
import { clamp, inOut, inQuad, mix, outBack, outCubic, outQuad, rng, ring, Scenes, thereAndBack, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { cleared, glide, grave, Hand, layGrave, posted, rip, shake, tearing, WALK, type Spot, type Stage } from './acting';
import { Deck, type Slip } from './cards';
import { cutCast } from './cast';
import { Figure } from './figure';
import { Book, cutScenery, NEAR } from './set';

const NONE: Marks = { selected: null, targets: [], last: null, check: null, focus: null };
const flat = (x: number, y: number, z: number, turn = 0) =>
  new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeRotationX(-Math.PI / 2));

export class PaperWorld implements World, Stage {
  private readonly stage: Stage3D;
  private readonly scenes = new Scenes();
  private readonly deck = new Deck();
  private readonly prints = new Deck(true);
  private readonly cast;
  private readonly cards = new Map<string, Figure>();
  private readonly extras = new Set<Figure>();
  private traces: { ply: number; slips: Slip[]; half?: Figure }[] = [];
  private marks: Slip[] = [];
  private marked: Marks = NONE;
  private readonly rng = rng('idle');
  private truth: { after: PieceState[]; past: readonly Beat[] } = { after: [], past: [] };
  private held: Square | null = null;
  private idle = 5000;
  private dirty = true;
  private flipped = false;
  readonly book: Book;
  readonly hand: Hand;

  constructor(private readonly host: Host) {
    this.stage = new Stage3D(host, { pitch: { wide: 54, tall: 64 }, fov: 24, half: 4.16, height: 0.75 });
    const { renderer, scene } = this.stage;
    renderer.toneMapping = NeutralToneMapping;
    scene.background = new Color3('#0d0b0d');
    this.cast = cutCast(this.deck);
    cutScenery(this.deck, this.prints);
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.deck.finish(2048, 700, sharp);
    this.prints.finish(1024, 200, sharp);
    this.book = new Book(scene, this.deck);
    this.book.root.add(this.deck.mesh, this.prints.mesh);
    for (let i = 0; i < 32; i++) {
      const [x, z] = [((i * 2) % 8) + ((i >> 2) % 2 ? 0 : 1), i >> 2];
      const slip = this.deck.deal(`square${(i * 7) % 4}`);
      slip.m.copy(flat(x - 3.5, 0.008, z - 3.5));
      this.squares.push(slip);
    }
    this.hand = new Hand(this.deck);
    this.book.face(false);
  }
  private readonly squares: Slip[] = [];

  // ----------------------------------------------------------------------------------- places and people
  private spot(square: Square): Spot {
    const x = 'abcdefgh'.indexOf(square[0]!) - 3.5;
    const z = 4.5 - Number(square[1]);
    return this.flipped ? { x: -x, z: -z } : { x, z };
  }
  figures() { return this.cards.values(); }
  copy(f: Figure) {
    const c = new Figure(this.deck, this.prints, f.role, f.piece);
    for (const k of ['homeX', 'homeZ', 'x', 'z', 'lift', 'lean', 'turn', 'yaw', 'roll', 'rise', 'bend', 'curl', 'head'] as const) c[k] = f[k];
    c.joints = { ...f.joints };
    this.extras.add(c);
    return c;
  }
  hide(f: Figure) {
    this.cards.delete(f.piece.id);
    this.extras.delete(f);
    f.remove();
  }
  private person(p: PieceState) {
    let f = this.cards.get(p.id);
    if (f && f.type !== p.type) {
      this.hide(f);
      f = undefined;
    }
    if (!f) {
      f = new Figure(this.deck, this.prints, this.cast[p.color][p.type], p);
      this.cards.set(p.id, f);
    }
    f.piece = p;
    const { x, z } = this.spot(p.square);
    f.homeX = x;
    f.homeZ = z;
    return f;
  }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.scenes.skip(true);
    this.face();
    this.truth = { after: pieces, past };
    for (const f of [...this.extras]) this.hide2(f);
    for (const f of [...this.cards.values()]) if (!pieces.some((p) => p.id === f.piece.id)) this.hide(f);
    for (const p of pieces) this.person(p).rest();
    Object.assign(this.book, { open: 1, up: 1, sky01: 1, sway: 6, swing: 0, light: 1, turn: this.hour(past.length) });
    this.book.pulled.w = this.book.pulled.b = 1;
    this.hand.on = false;
    // Traces belong to beats; keep those that are still true.
    this.traces = this.traces.filter((t) => {
      if (past.some((b) => b.ply === t.ply && b.capture)) return true;
      this.sweep(t);
      return false;
    });
    for (const b of past) if (b.capture) this.leave(b);
    for (const b of past) if (b.capture && this.torn(b)) this.bury(b);
    this.stage.view = this.stage.home();
    this.dirty = true;
  }
  private hide2(f: Figure) {
    this.extras.delete(f);
    f.remove();
  }
  private sweep(t: { slips: Slip[]; half?: Figure }) {
    t.slips.forEach((s) => s.remove());
    t.half?.remove();
  }
  private face() {
    if (this.host.flipped() === this.flipped) return;
    this.flipped = this.host.flipped();
    this.book.face(this.flipped);
    this.traces.forEach((t) => this.sweep(t));
    this.traces = [];
    for (const f of this.cards.values()) {
      Object.assign(f, { homeX: this.spot(f.piece.square).x, homeZ: this.spot(f.piece.square).z });
      f.rest();
    }
  }
  /** Sun and moon: one slow turn over a long game. */
  private hour(ply: number) { return -0.35 + ply * 0.05; }
  /** The lighter hands tear; the heavy and the small leave the clearing up to the stagehand. */
  private torn(b: Beat) { return b.piece === 'n' || b.piece === 'b' || b.piece === 'q'; }

  /** What stays on the page: a torn strip of the fallen, printed as they were, or the crease where they lay. */
  leave(b: Beat) {
    if (this.traces.some((t) => t.ply === b.ply)) return;
    const { type, square, id } = b.capture!;
    const r = rng(`${b.ply}${id}trace`);
    const role = this.cast[id[0] as 'w' | 'b'][type];
    const { x, z } = this.spot(square);
    const slips: Slip[] = [];
    const [sx, sz] = [r() < 0.5 ? -1 : 1, r() < 0.8 ? 1 : -1];
    const scrap = this.deck.deal(type === 'r' ? `${id[0]}rFace` : role.limbs.find((l) => l.name === (type === 'q' ? 'skirt' : 'body'))!.card);
    const at = role.height * (type === 'p' || type === 'q' ? 0.2 : 0.42);
    Object.assign(scrap, { lo: at - 0.13, hi: at + 0.14, angle: Math.PI / 2 + (r() - 0.5) * 0.5, seed: r() * 40, curl: 0.12 });
    scrap.m.copy(flat(x + sx * 0.2, 0.035 + b.ply * 0.0006, z + sz * 0.33, (r() - 0.5) * 1.3)).multiply(new Matrix4().makeTranslation(0, -at, 0)).scale(new Vector3(0.85, 0.85, 1));
    slips.push(scrap);
    if (!this.torn(b)) {
      const crease = this.prints.deal('crease');
      crease.m.copy(flat(x, 0.024, z, r() * 3));
      slips.push(crease);
    }
    this.traces.push({ ply: b.ply, slips });
  }
  private bury(b: Beat) {
    const t = this.traces.find((x) => x.ply === b.ply)!;
    if (t.half) return;
    const f = new Figure(this.deck, this.prints, this.cast[b.victim!.color][b.capture!.type], { id: b.capture!.id, color: b.victim!.color, type: b.capture!.type, square: b.to });
    const line = rip(b, f.role.height);
    f.tear(line.at, 99, line.angle, line.seed);
    layGrave(f, grave(b, this.flipped));
    t.half = f;
  }

  // ------------------------------------------------------------------------------------------- playing
  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.scenes.skip(true);
    const past = [...this.truth.past.filter((b) => b.ply < beat.ply), beat];
    this.truth = { after, past };
    const hero = this.cards.get(beat.id);
    if (pace === 'instant' || !hero) return this.show(after, past);
    // Dropped by hand: it goes on from where the finger let go.
    this.held = null;
    const calm = this.host.motion() === 'calm';
    const s = this.scenes.start();
    const to = this.spot(beat.to);
    const victim = beat.capture && this.cards.get(beat.capture.id);
    if (victim) {
      if (calm) posted(s, this, hero, victim, to, beat);
      else if (this.torn(beat)) tearing(s, this, hero, victim, to, beat, this.flipped);
      else cleared(s, this, hero, victim, to, beat);
      if (!calm && pace === 'full' && beat.facts.includes('firstBlood')) this.lookAt(s, to, 0.74, s.end);
    } else {
      (calm ? glide : WALK[beat.piece])(s, 0, hero, to, this);
      const rook = beat.castle && this.cards.get(beat.castle.rookId);
      if (rook) {
        const end = (calm ? glide : WALK.r)(s, 160, rook, this.spot(beat.castle!.to), this);
        // Round the front of the king, not through him.
        if (!calm) s.tween(160, end - 330, (v) => { if (v < 1) rook.z = rook.homeZ + 0.75 * v; else rook.z = rook.homeZ; }, thereAndBack);
      }
    }
    const turn = this.book.turn;
    s.tween(100, 700, (v) => { this.book.turn = mix(turn, this.hour(beat.ply), v); }, outBack(1.4));
    if (pace === 'full' && beat.capture && !beat.facts.includes('firstBlood')) s.speed = 1.15;
    if (pace === 'brisk') s.speed = Math.max(1, s.end / (beat.capture ? 640 : 290));
    s.call(s.end, () => this.settle());
  }
  /** The scene is over: everything stands where the rules say. */
  private settle() {
    const { after, past } = this.truth;
    for (const f of [...this.extras]) this.hide2(f);
    for (const f of [...this.cards.values()]) if (!after.some((p) => p.id === f.piece.id)) this.hide(f);
    for (const p of after) this.person(p).rest();
    this.hand.on = false;
    this.book.swing = 0;
    this.book.turn = this.hour(past.length);
    for (const b of past) if (b.capture) {
      this.leave(b);
      if (this.torn(b)) this.bury(b);
    }
    this.stage.view = this.stage.home();
  }
  /** Leans the reader's head towards a square and back. */
  private lookAt(s: Scene, to: Spot, zoom: number, until: number) {
    const home = this.stage.home();
    this.stage.view = home;
    const close: View = { ...home, target: home.target.clone().lerp(this.real(to), 0.6), distance: home.distance * zoom, pitch: home.pitch - 7 };
    s.tween(60, 620, (v) => { this.stage.view = mixView(home, close, v); }, inOut);
    s.tween(until - 420, 620, (v) => { this.stage.view = mixView(close, home, v); }, inOut);
  }
  private real({ x, z }: Spot) { return new Vector3(x, 0, z).multiplyScalar(this.flipped ? -1 : 1); }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    const calm = this.host.motion() === 'calm';
    if (pace === 'instant') return;
    const s = this.scenes.start();
    const { book, hand } = this;
    const all = [...this.cards.values()];
    if (calm) {
      s.tween(0, 1500, (v) => { book.light = 0.12 + 0.88 * v; }, inOut);
      for (const f of all) f.rise = 0;
      all.forEach((f) => s.tween(500 + (f.homeZ + 4) * 90, 900, (v) => { f.rise = v; }, inOut));
      s.call(s.end, () => this.settle());
      return;
    }
    for (const f of all) f.rise = 0;
    Object.assign(book, { open: 0, up: 0, sky01: 0 });
    book.pulled.w = book.pulled.b = 0;
    // A closed book. The reader leans in and opens it.
    const home = this.stage.home();
    this.stage.view = home;
    const back: View = { ...home, distance: home.distance * 1.16, pitch: home.pitch + 8 };
    s.tween(0, 2300, (v) => { this.stage.view = mixView(back, home, v); }, inOut);
    s.tween(0, 500, (v) => { book.light = 0.5 + 0.5 * v; }, outQuad);
    s.tween(360, 1250, (v) => { book.open = v; }, (u) => (u < 0.5 ? 2.6 * u * u : u < 0.86 ? 0.65 + (0.36 * (u - 0.5)) / 0.36 : 1.01 - (u - 0.86) * 0.0714));
    // The page lands: the lamp shivers, the unfolded castle sways back.
    s.tween(1500, 520, (v) => { book.swing = 0.5 * v; }, ring(2.5, 3));
    s.tween(1500, 900, (v) => { book.up = v; }, outBack(1.1));
    s.tween(1650, 1100, (v) => { book.sky01 = v; }, outBack(0.9));
    s.tween(1650, 1900, (v) => { book.sway = 6 * v; }, outQuad);
    // One strip for each house, pulled by the same patient glove; each row stands up as the strip passes it.
    const pull = (t: number, c: 'w' | 'b') => {
      const side = c === 'w' ? -1 : 1;
      const z = NEAR - 0.3;
      s.call(t, () => { hand.on = true; });
      let from: { x: number; y: number; z: number } | undefined;
      s.tween(t, 240, (v) => {
        from ??= c === 'w' ? { x: -3.4, y: 1.5, z: NEAR + 8 } : { x: hand.x, y: hand.y, z: hand.z };
        hand.x = mix(from.x, side * 2.05, v);
        hand.y = mix(from.y, 0.16, v) + Math.sin(Math.PI * v) * 0.4;
        hand.z = mix(from.z, z, v);
        hand.lean = 106;
        hand.roll = 180 + side * -9;
        hand.pinch = v > 0.9 ? 1 : 0;
      }, inOut);
      s.tween(t + 270, 460, (v) => { book.pulled[c] = v; hand.z = z + v * 0.8; }, (u) => outCubic(u));
      const own = all.filter((f) => f.color === c);
      for (const f of own) {
        const row = (4 - f.homeZ) / 8;
        const near = c === 'w' !== this.flipped ? row : 1 - row;
        const at = t + 290 + near * 620 + Math.abs(f.homeX) * 26;
        s.tween(at, 330, (v) => { f.rise = v; }, outBack(1.9));
        shake(s, at + 230, 380, f, 'bend', 0.2, ring(1.8, 3));
        s.tween(at + 200, 420, (v, u) => { f.joints.head = u >= 1 ? 0 : v * 16; f.joints.arm = u >= 1 ? 0 : v * -26; }, ring(1.8, 3));
      }
    };
    pull(1900, 'w');
    pull(2680, 'b');
    let out: { x: number; z: number } | undefined;
    s.tween(3440, 380, (v) => { out ??= { x: hand.x, z: hand.z }; hand.z = out.z + v * 8; hand.y = 0.16 + v * 1.4; }, inQuad);
    s.call(s.end, () => this.settle());
  }
  end() {}
  skip() { this.scenes.skip(true); this.dirty = true; }
  busy() { return this.scenes.busy(); }

  // --------------------------------------------------------------------------------------------- marks
  mark(marks: Marks) {
    this.marked = marks;
    this.marks.forEach((m) => m.remove());
    this.marks = [];
    this.face();
    const card = (name: string, square: Square, y: number, turn = 0, back = 0) => {
      const { x, z } = this.spot(square);
      const slip = this.deck.deal(name);
      slip.m.copy(flat(x, y, z + back, turn));
      this.marks.push(slip);
      return slip;
    };
    const print = (name: string, square: Square) => {
      const { x, z } = this.spot(square);
      const slip = this.prints.deal(name);
      slip.m.copy(flat(x, 0.027, z));
      this.marks.push(slip);
    };
    if (marks.last) {
      print('cutline', marks.last.from);
      print('cutline', marks.last.to);
    }
    if (marks.check) card('alarm', marks.check, 0.03);
    if (marks.selected) card('patch', marks.selected, 0.024);
    for (const t of marks.targets) {
      if (t.capture) for (let i = 0; i < 4; i++) card('corner', t.square, 0.04, (i * Math.PI) / 2);
      else card('dot', t.square, 0.04, 0, -0.2); // Towards the far edge, clear of the head in front.
    }
    if (marks.focus && marks.focus !== marks.selected) print('pencil', marks.focus);
    // The chosen one stands a little straighter.
    if (!this.busy()) for (const f of this.cards.values()) f.lean = f.piece.square === marks.selected ? -7 : 0;
    this.dirty = true;
  }
  drag(at: { from: Square; x: number; y: number } | null) {
    if (this.held && this.held !== at?.from) {
      this.on(this.held)?.rest();
      this.held = null;
    }
    this.dirty = true;
    if (!at) return;
    const f = this.on(at.from);
    if (!f) return;
    const p = this.stage.ground(at.x, at.y, 0.5);
    if (!p) return;
    this.held = at.from;
    const x = this.flipped ? -p.x : p.x;
    // It hangs from the finger by the middle of the card and trails behind.
    f.roll = clamp((x - f.x) * -60, -24, 24) * 0.5 + f.roll * 0.5;
    f.x = x;
    f.z = (this.flipped ? -p.z : p.z) - FOOTING;
    f.lift = 0.5;
  }
  private on(square: Square) {
    for (const f of this.cards.values()) if (f.piece.square === square) return f;
    return undefined;
  }

  squareAt(x: number, y: number): Square | null {
    const p = this.stage.ground(x, y);
    if (!p || Math.max(Math.abs(p.x), Math.abs(p.z)) > 4.35) return null;
    const square = squareFrom(clamp(p.x, -3.99, 3.99), clamp(p.z, -3.99, 3.99))!;
    if (this.on(square) || this.marked.targets.some((t) => t.square === square)) return square;
    // An empty square: perhaps the finger is on the head of the figure in front of it.
    const { origin, direction } = this.stage.cast(x, y).ray;
    const turn = new Matrix4().makeRotationY(this.flipped ? Math.PI : 0);
    const o = origin.clone().applyMatrix4(turn);
    const d = direction.clone().transformDirection(turn);
    for (const f of [...this.cards.values()].sort((a, b) => b.z - a.z)) if (f.hit(o, d)) return f.piece.square;
    return square;
  }
  project(square: Square) { return this.stage.project(square); }
  poke() { return false; }

  // ---------------------------------------------------------------------------------------------- time
  frame(dt: number) {
    if (!this.scenes.active()) {
      this.idle -= dt < 20 ? dt : 1000;
      if (this.idle <= 0) this.fidget();
    }
    const active = this.scenes.active();
    this.scenes.update(dt);
    if (active || this.dirty) {
      this.dirty = false;
      this.book.update();
      for (const f of this.cards.values()) f.update(this.book.page);
      for (const f of this.extras) f.update(this.book.page);
      for (const t of this.traces) t.half?.update(this.book.page);
      this.hand.update();
      const ready = this.book.open >= 1;
      for (const s of this.marks) s.on = ready;
      for (const t of this.traces) for (const s of t.slips) s.on = ready;
      this.squares.forEach((s, i) => {
        const [x, z] = [((i * 2) % 8) + ((i >> 2) % 2 ? 0 : 1) - 3.5, (i >> 2) - 3.5];
        s.m.copy(flat(x, 0.008, z)).premultiply(x < 0 ? this.book.page.left : this.book.page.right);
      });
      this.deck.flush();
      this.prints.flush();
      this.stage.render();
    }
    return this.scenes.active() ? 0 : 1000;
  }
  /** Now and then somebody cannot stand still. */
  private fidget() {
    this.idle = 5500 + this.rng() * 6000;
    if (this.host.motion() === 'calm' && this.rng() < 0.5) return;
    const list = [...this.cards.values()];
    const f = list[Math.floor(this.rng() * list.length)];
    if (!f || this.held) return;
    const s = this.scenes.start(true);
    if (f.type === 'r') return void s.tween(0, 700, (v) => { f.rise = 1 - 0.03 * v; }, thereAndBack);
    const k = this.rng() < 0.5 ? 'head' : 'arm';
    const size = k === 'head' ? 9 : 14;
    s.tween(0, 900, (v, u) => { f.joints[k] = u >= 1 ? 0 : v * size; }, (u) => Math.sin(Math.PI * u) * (1 + 0.4 * Math.sin(u * 14)));
    s.tween(200, 2200, (v, u) => { this.book.sway = 6 + (u >= 1 ? 0 : v * 0.8); }, thereAndBack);
  }
  resize(width: number, height: number, dpr: number) {
    this.face();
    // On wide screens the castle needs its own room above the board; tall ones have plenty.
    this.stage.framing.height = 0.75 + 4.2 * clamp((width / height - 0.8) / 0.5);
    this.stage.resize(width, height, dpr);
    this.dirty = true;
  }
  shot(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) {
    this.dirty = true;
    const home = this.stage.home();
    if (shot.kind === 'wide' || !shot.squares.length) return void (this.stage.view = home);
    const mid = shot.squares.reduce((v, q) => v.add(this.real(this.spot(q))), new Vector3()).divideScalar(shot.squares.length);
    mid.y = 0.4;
    this.stage.view = { ...home, target: mid, distance: home.distance * (shot.kind === 'close' ? 0.36 : 0.55), pitch: 40 };
  }
  async poster() {
    if (new URLSearchParams(location.search).has('atlas')) return this.deck.canvas;
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1500;
    this.stage.render();
    const from = this.stage.renderer.domElement;
    const s = Math.max(1200 / from.width, 1500 / from.height);
    c.getContext('2d')!.drawImage(from, (1200 - from.width * s) / 2, (1500 - from.height * s) / 2, from.width * s, from.height * s);
    return c;
  }
  dispose() {
    this.scenes.skip(true);
    this.stage.dispose();
  }
}
const FOOTING = 0.1;
