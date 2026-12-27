/** The Paper Crown on stage: keeps every figure in step with the game and decides which scene is played. */
import type { Beat, Color, Gesture, PieceState, Result, Square } from '@chess/core';
import {
  BufferGeometry, Color as Color3, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshLambertMaterial, NeutralToneMapping, PlaneGeometry, Scene as Scene3, SpotLight, Texture, Vector3,
} from 'three';
import { mixView, Stage3D, squareFrom, type View } from '../kit/stage3d';
import { clamp, inOut, inQuad, mix, outBack, outCubic, outQuad, rng, ring, Scenes, thereAndBack, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { glide, Hand, shake, WALK, type Spot } from './acting';
import { CAPTURES, manner, posted } from './captures';
import { Deck, type Slip } from './cards';
import { cutCast } from './cast';
import { Figure } from './figure';
import { Life } from './life';
import { flat, Memory } from './memory';
import { paintPoster } from './poster';
import { Thing } from './props';
import { alone, castling, check, ending, honour, mending, mourning, sign, unfolding, type Rites } from './rites';
import { Book, cutScenery, FAR, NEAR, W } from './set';
import { Sound, type Noise } from './sound';

const NONE: Marks = { selected: null, targets: [], last: null, check: null, focus: null };
const FOOTING = 0.1;

export class PaperWorld implements World, Rites {
  readonly stage: Stage3D;
  private readonly scenes = new Scenes();
  readonly deck = new Deck(800);
  readonly prints = new Deck(240, true);
  readonly cast;
  private readonly cards = new Map<string, Figure>();
  private readonly extras = new Set<Figure>();
  private readonly things = new Set<Thing>();
  private readonly kept = new Set<Thing>();
  readonly memory: Memory;
  private readonly squares: Slip[] = [];
  private marks: Slip[] = [];
  private marked: Marks = NONE;
  private truth: { after: PieceState[]; past: readonly Beat[] } = { after: [], past: [] };
  private pending: { result: Result; pace: Pace } | null = null;
  private over: '' | 'won' | 'drawn' = '';
  private held: Square | null = null;
  private dirty = true;
  facing = false;
  private filmed: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] } | null = null;
  readonly sound: Sound;
  private readonly life: Life;
  readonly book: Book;
  readonly hand: Hand;

  constructor(readonly host: Host) {
    this.stage = new Stage3D(host, { pitch: { wide: 54, tall: 64 }, fov: 24, half: 4.16, height: 0.75, scenery: { wide: 6, tall: 2.9 } });
    const { renderer, scene } = this.stage;
    renderer.toneMapping = NeutralToneMapping;
    scene.background = new Color3('#0d0b0d');
    this.warm();
    this.cast = cutCast(this.deck);
    cutScenery(this.deck, this.prints);
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.deck.finish(2048, sharp);
    this.prints.finish(1024, sharp);
    this.book = new Book(scene, this.deck);
    this.book.root.add(this.deck.mesh, this.prints.mesh);
    for (let i = 0; i < 32; i++) this.squares.push(this.deck.deal(`square${(i * 7) % 4}`));
    this.hand = new Hand(this.deck);
    this.sound = new Sound(host);
    this.memory = new Memory({ deck: this.deck, prints: this.prints, cast: this.cast, flipped: () => this.facing, spot: (q) => this.spot(q) });
    this.life = new Life(this);
    this.book.face(false);
  }

  /** Orders the four programs first: the driver builds them while the scissors are busy. Saves most of the first frame. */
  private warm() {
    const { renderer, camera } = this.stage;
    const scene = new Scene3();
    const lamp = new SpotLight();
    lamp.castShadow = true;
    const plain = new Mesh(new PlaneGeometry(1, 1), new MeshLambertMaterial());
    const printed = new Mesh(plain.geometry, new MeshLambertMaterial({ map: new Texture() }));
    plain.receiveShadow = printed.receiveShadow = true;
    scene.add(new HemisphereLight(), lamp, this.deck.sample(), this.prints.sample(), plain, printed);
    const bare = new BufferGeometry().setAttribute('position', plain.geometry.attributes.position!);
    scene.add(new LineSegments(bare, new LineBasicMaterial({ transparent: true })));
    renderer.compile(scene, camera);
  }

  // ----------------------------------------------------------------------------------- places and people
  spot(square: Square): Spot {
    const x = 'abcdefgh'.indexOf(square[0]!) - 3.5;
    const z = 4.5 - Number(square[1]);
    return this.facing ? { x: -x, z: -z } : { x, z };
  }
  figures() { return this.cards.values(); }
  king(color: Color) {
    for (const f of this.cards.values()) if (f.type === 'k' && f.color === color) return f;
    return undefined;
  }
  on(square: Square) {
    for (const f of this.cards.values()) if (f.piece.square === square) return f;
    return undefined;
  }
  copy(f: Figure) {
    const c = this.make(f.piece, f);
    for (const k of ['homeX', 'homeZ', 'x', 'z', 'lift', 'lean', 'turn', 'yaw', 'roll', 'rise', 'bend', 'curl', 'head', 'creased'] as const) c[k] = f[k];
    c.joints = { ...f.joints };
    return c;
  }
  make(piece: PieceState, like?: Figure) {
    const c = new Figure(this.deck, this.prints, like?.role ?? this.cast[piece.color][piece.type], piece);
    this.extras.add(c);
    return c;
  }
  hide(f: Figure) {
    this.cards.delete(f.piece.id);
    this.extras.delete(f);
    f.remove();
  }
  put(card: string, at: ConstructorParameters<typeof Thing>[2]) {
    const t = new Thing(this.deck, card, at);
    this.things.add(t);
    return t;
  }
  /** Takes it off the stage again. */
  strike(...list: Thing[]) {
    for (const t of list) {
      t.remove();
      this.things.delete(t);
    }
  }
  /** A thing that stays after the scene, until the book is put away. */
  keepsake(card: string, at: ConstructorParameters<typeof Thing>[2]) {
    const t = new Thing(this.deck, card, at);
    this.kept.add(t);
    return t;
  }
  leave() { this.memory.squares(this.truth.past); }
  bed(beat: Beat) { return this.memory.bed(beat, this.truth.past); }
  noise(s: Scene, t: number, name: Noise, x = 0, level = 1) { s.effect(Math.max(0, t), () => this.sound.play(name, x, level)); }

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
  /** The truth, and nothing but: used by show() and at the end of every scene. */
  private stand() {
    const { after, past } = this.truth;
    for (const f of this.extras) f.remove();
    this.extras.clear();
    for (const t of this.things) t.remove();
    this.things.clear();
    for (const f of [...this.cards.values()]) if (!after.some((p) => p.id === f.piece.id)) this.hide(f);
    const taken = new Map<string, number>();
    for (const b of past) taken.set(b.id, b.hero.taken.length);
    for (const p of after) {
      const f = this.person(p);
      f.rest();
      f.creased = p.type !== 'p' && p.id[1] === 'p' ? 1 : 0;
      f.decorate(medals(taken.get(p.id) ?? 0));
      if (p.square === this.marked.selected) f.lean = -7;
    }
    const last = past.at(-1);
    if (last?.check && !last.end) {
      const k = this.king(last.color === 'w' ? 'b' : 'w');
      if (k) k.head = 180;
    }
    this.hand.on = false;
    Object.assign(this.book, {
      open: 1, up: 1, sky01: 1, sway: 6, swing: 0, light: 1, crowned: true, crownSwing: 0, spin: 0, shut: false,
      turn: this.hour(past.length), late: night(past.length), wear: this.worn(past), lonely: [...'wb'].some((c) => after.filter((p) => p.color === c).length === 1) && after.length > 0 ? 1 : 0,
    });
    this.book.pulled.w = this.book.pulled.b = 1;
    this.memory.all(past);
    this.stage.view = this.rest();
    this.over = '';
    this.dirty = true;
  }
  /** Sun and moon: one slow turn over a long game. */
  private hour(ply: number) { return -0.35 + ply * 0.05; }
  private worn(past: readonly Beat[]) { return past.filter((b) => b.capture).length / 30; }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.pending = null;
    this.filmed = null;
    this.scenes.skip(true);
    this.face();
    this.truth = { after: pieces, past };
    this.stand();
  }
  private face() {
    if (this.host.flipped() === this.facing) return;
    this.facing = this.host.flipped();
    this.book.face(this.facing);
    this.memory.clear();
    for (const f of this.cards.values()) Object.assign(f, { homeX: this.spot(f.piece.square).x, homeZ: this.spot(f.piece.square).z });
    if (this.truth.after.length) this.stand();
  }

  // ------------------------------------------------------------------------------------------- playing
  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.pending = null;
    this.scenes.skip(true);
    const past = [...this.truth.past.filter((b) => b.ply < beat.ply), beat];
    this.truth = { after, past };
    const hero = this.cards.get(beat.id);
    if (pace === 'instant' || !hero) return this.show(after, past);
    // Dropped by hand: it goes on from where the finger let go.
    this.held = null;
    const calm = this.host.motion() === 'calm';
    const slow = !calm && (pace === 'full' || pace === 'film');
    const s = this.scenes.start();
    const { book } = this;
    const to = this.spot(beat.to);
    // Whoever was in check is not any more, or the move would not have been possible.
    const own = this.king(beat.color);
    if (own?.head) s.tween(calm ? 300 : 200, 200, (v) => { own.head = 180 * (1 - v); }, inOut);
    const big = beat.facts.includes('firstBlood') || beat.facts.includes('firstQueenFall') || !!beat.promotion;
    const victim = beat.capture && this.cards.get(beat.capture.id);
    if (victim) {
      hero.head = 0;
      (calm ? posted : CAPTURES[manner(beat, past)])(s, this, hero, victim, to, beat);
      if (slow && big) this.look(s, 60, 620, to, beat.victim?.type === 'q' ? 0.52 : 0.7);
      else if (pace === 'full') s.speed = 1.12;
    } else if (beat.castle && this.cards.get(beat.castle.rookId) && !calm) {
      castling(s, this, hero, this.cards.get(beat.castle.rookId)!, to, this.spot(beat.castle.to));
    } else {
      (calm ? glide : WALK[beat.piece])(s, 0, hero, to, this);
      if (calm) this.noise(s, 60, 'slot', to.x, 0.5);
      const rook = beat.castle && this.cards.get(beat.castle.rookId);
      if (rook) glide(s, 160, rook, this.spot(beat.castle!.to), this);
    }
    const base = s.end;
    if (beat.promotion && !calm) {
      if (slow) this.look(s, Math.max(60, base - 200), 700, to, 0.46, true);
      unfolding(s, base + 60, this, hero, after.find((p) => p.id === beat.id)!, to);
    } else if (beat.promotion) this.quietly(s, base, hero, after.find((p) => p.id === beat.id)!);
    if (beat.check && !beat.end) {
      if (calm) {
        const k = this.king(beat.color === 'w' ? 'b' : 'w');
        if (k) s.tween(s.end - 100, 300, (v) => { k.head = 180 * v; }, inOut);
      } else check(s, beat.capture || beat.promotion ? s.end : Math.max(120, s.end - 430), this, beat);
    }
    if (slow && !beat.end) {
      if (beat.facts.includes('firstBlood') && beat.victim?.type !== 'q' && !beat.promotion && !beat.check) mending(s, s.end, this, to);
      if (beat.victim?.type === 'q') mourning(s, s.end, this);
      const now = medals(beat.hero.taken.length);
      if (beat.capture && now > medals(beat.hero.taken.length - 1) && !beat.promotion) honour(s, s.end, this, hero, now);
      if (beat.facts.includes('kingAlone')) {
        const k = this.king(beat.color === 'w' ? 'b' : 'w');
        if (k) alone(s, s.end, this, k);
      }
    }
    if (slow && (beat.promotion || (victim && big))) this.look(s, s.end - 380, 640, null);
    const from = { turn: book.turn, wear: book.wear, late: book.late };
    s.tween(100, 700, (v) => { book.turn = mix(from.turn, this.hour(beat.ply), v); }, outBack(1.4));
    s.tween(100, 700, (v) => { book.late = mix(from.late, night(beat.ply), v); }, inOut);
    if (beat.capture) s.tween(base * 0.5, 400, (v) => { book.wear = mix(from.wear, this.worn(past), v); }, inOut);
    if (pace === 'full') s.speed = Math.max(1, s.end / (big || beat.check ? 4900 : beat.capture ? 2580 : beat.castle ? 1300 : 880));
    if (pace === 'brisk') s.speed = Math.max(1, s.end / (big || beat.check ? 860 : beat.capture ? 620 : 285));
    s.call(s.end, () => this.stand());
  }
  /** Calm promotion: one print fades into the other. */
  private quietly(s: Scene, t: number, pawn: Figure, piece: PieceState) {
    let grown: Figure;
    s.tween(t, 420, (v) => { pawn.fade = v; }, inOut);
    s.call(t + 420, () => {
      grown = this.make(piece);
      Object.assign(grown, { homeX: pawn.homeX, homeZ: pawn.homeZ, creased: 1 });
      Object.assign(grown, { x: pawn.x, z: pawn.z, fade: 1 });
      this.hide(pawn);
    });
    this.noise(s, t + 420, 'reveal', pawn.homeX, 0.6);
    s.tween(t + 430, 700, (v) => { grown.fade = 1 - v; }, inOut);
  }
  /** Where the reader's eyes come to rest. After the end, on a tall screen, the page is pushed up from under the ending card. */
  private rest(): View {
    if (this.filmed) return this.framed(this.filmed);
    const { stage } = this;
    const home = stage.home();
    if (!this.over || stage.width >= stage.height || this.host.motion() === 'calm') return home;
    stage.aim(home);
    const near = stage.project(this.facing ? 'e8' : 'e1');
    const tilt = Math.sin((home.pitch * Math.PI) / 180);
    const lift = clamp(near.y + near.size * 0.5 * tilt - stage.height * 0.575, 0, stage.height * 0.11);
    home.target.z += ((this.facing ? -1 : 1) * lift) / (near.size * tilt);
    return home;
  }
  /** The closed book, whole and as large as it goes, in whatever part of the screen the interface leaves free. */
  private front(): View {
    const { stage } = this;
    const inset = this.host.insets();
    const w = Math.max(80, stage.width - inset.left - inset.right);
    const h = Math.max(80, stage.height - inset.top - inset.bottom);
    const view = stage.home();
    // The lower the free space, the more the reader leans back, and the wider a tall cover looks.
    view.pitch = clamp(34 + 20 * (h / w), 46, 70);
    // Lying a little askew, as a book does. In a low space it makes room for the way back in the corner.
    const low = h / w < 0.9;
    view.roll = low ? -4 : -2;
    const want = { x: inset.left + w * (low ? 0.625 : 0.5), y: inset.top + h * 0.5 };
    const room = { x: w * 0.8, y: h * (low ? 0.9 : 0.84) };
    const flip = this.facing ? -1 : 1;
    const tan = Math.tan((view.fov * Math.PI) / 360);
    for (let i = 0; i < 16; i++) {
      stage.aim(view);
      let [l, r, t, b] = [1e9, -1e9, 1e9, -1e9];
      for (const x of COVER.x) for (const z of COVER.z) for (const y of COVER.y) {
        const p = this.real({ x, z }, y).project(stage.camera);
        const [px, py] = [((p.x + 1) / 2) * stage.width, ((1 - p.y) / 2) * stage.height];
        [l, r, t, b] = [Math.min(l, px), Math.max(r, px), Math.min(t, py), Math.max(b, py)];
      }
      const unit = (2 * tan * view.distance) / stage.height;
      view.target.x += ((l + r) / 2 - want.x) * unit * flip;
      view.target.z += (((t + b) / 2 - want.y) * unit * flip) / Math.sin((view.pitch * Math.PI) / 180);
      view.distance *= clamp(Math.max((r - l) / room.x, (b - t) / room.y), 0.6, 1.6);
    }
    return view;
  }
  /** Leans the reader's head towards a square, or back. */
  look(s: Scene, t: number, dur: number, to: Spot | null, zoom = 0.7, down = false) {
    if (this.host.motion() === 'calm') return;
    const home = this.stage.home();
    let from: View | undefined;
    const base = this.rest();
    const goal: View = to ? { ...home, target: home.target.clone().lerp(this.real(to), clamp(1.15 - zoom * 0.7)), distance: Math.min(home.distance * zoom, base.distance), pitch: down ? 72 : home.pitch - 9 } : base;
    s.tween(t, dur, (v) => { from ??= this.stage.view; this.stage.view = mixView(from, goal, v); }, inOut);
  }
  real({ x, z }: Spot, y = 0) { return new Vector3(this.facing ? -x : x, y, this.facing ? -z : z); }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    const calm = this.host.motion() === 'calm';
    if (pace === 'instant') return;
    const s = this.scenes.start();
    const { book, hand } = this;
    const all = [...this.cards.values()];
    for (const f of all) f.rise = 0;
    Object.assign(book, { open: 0, up: 0, sky01: 0 });
    book.pulled.w = book.pulled.b = 0;
    // A closed book: the app shows this first moment, standing still, for as long as somebody is choosing.
    const home = this.stage.home();
    const front = this.front();
    this.stage.view = front;
    if (calm) {
      // Nobody is carried anywhere: the lamp goes down over the cover, and comes up over the page as it turns.
      s.tween(350, 420, (v) => { book.light = 1 - 0.97 * v; }, inOut);
      s.call(780, () => { this.stage.view = home; book.pulled.w = book.pulled.b = 1; });
      s.tween(800, 900, (v) => { book.light = 0.03 + 0.97 * v; }, inOut);
      this.noise(s, 900, 'page', 0, 0.7);
      s.tween(800, 1900, (v) => { book.open = v; }, inOut);
      s.tween(2300, 1000, (v) => { book.up = v; }, inOut);
      s.tween(2300, 1000, (v) => { book.sky01 = v; }, inOut);
      all.forEach((f) => s.tween(2500 + (f.homeZ + 4) * 60, 800, (v) => { f.rise = v; }, inOut));
      s.call(s.end, () => this.stand());
      return;
    }
    // The reader leans in and opens it.
    this.noise(s, 360, 'page', 0);
    this.noise(s, 1500, 'thud', 0, 1);
    this.noise(s, 1650, 'fold', 0, 0.9);
    this.noise(s, 2250, 'slot', -2, 0.9);
    this.noise(s, 3030, 'slot', 2, 0.9);
    for (let i = 0; i < 6; i++) { this.noise(s, 2420 + i * 110, 'tap', i - 3, 0.35); this.noise(s, 3200 + i * 110, 'tap', 3 - i, 0.35); }
    s.tween(200, 2100, (v) => { this.stage.view = mixView(front, home, v); }, inOut);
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
        const near = c === 'w' !== this.facing ? row : 1 - row;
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
    s.call(s.end, () => this.stand());
  }
  end(result: Result, pace: Pace) {
    this.pending = { result, pace };
    if (!this.scenes.busy()) this.finish();
  }
  private finish() {
    const { result, pace } = this.pending!;
    this.pending = null;
    this.over = result.winner ? 'won' : 'drawn';
    this.scenes.skip(true);
    const s = this.scenes.start();
    ending(s, this, result, this.host.motion() === 'calm', pace === 'film');
    if (!this.filmed && (!result.winner || result.reason === 'timeout')) this.look(s, Math.max(0, s.end - 1000), 1000, null);
    if (pace === 'full') s.speed = Math.max(1, s.end / 8800);
    if (pace === 'brisk') s.speed = Math.max(1, s.end / 3700);
    if (pace === 'instant') this.scenes.skip();
    this.dirty = true;
  }
  skip() {
    this.scenes.skip(true);
    if (this.pending) {
      this.finish();
      this.scenes.skip(true);
    }
    this.dirty = true;
  }
  busy() { return !!this.pending || this.scenes.busy(); }
  gesture(color: Color, gesture: Gesture) {
    const k = this.king(color);
    if (k && !this.busy() && k.rise > 0.9) sign(this.scenes.start(true), this, k, gesture, this.host.motion() === 'calm' ? 0.6 : 1);
    this.dirty = true;
  }
  /** For small things that nobody has to wait for. */
  ambient() {
    this.dirty = true;
    return this.scenes.start(true);
  }

  // --------------------------------------------------------------------------------------------- marks
  mark(marks: Marks) {
    this.life.woken(true);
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
    if (!this.busy() && !this.over) for (const f of this.cards.values()) f.lean = f.piece.square === marks.selected ? -7 : 0;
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
    const x = this.facing ? -p.x : p.x;
    // It hangs from the finger by the middle of the card and trails behind.
    f.roll = clamp((x - f.x) * -60, -24, 24) * 0.5 + f.roll * 0.5;
    f.x = x;
    f.z = (this.facing ? -p.z : p.z) - FOOTING;
    f.lift = 0.5;
  }
  squareAt(x: number, y: number): Square | null {
    const p = this.stage.ground(x, y);
    if (!p || Math.max(Math.abs(p.x), Math.abs(p.z)) > 4.35) return null;
    const square = squareFrom(clamp(p.x, -3.99, 3.99), clamp(p.z, -3.99, 3.99))!;
    if (this.on(square) || this.marked.targets.some((t) => t.square === square)) return square;
    // An empty square: perhaps the finger is on the head of the figure in front of it.
    const { origin, direction } = this.stage.cast(x, y).ray;
    const turn = new Matrix4().makeRotationY(this.facing ? Math.PI : 0);
    const o = origin.clone().applyMatrix4(turn);
    const d = direction.clone().transformDirection(turn);
    for (const f of [...this.cards.values()].sort((a, b) => b.z - a.z)) if (f.hit(o, d)) return f.piece.square;
    return square;
  }
  project(square: Square) { return this.stage.project(square); }
  poke(x: number, y: number) { return !this.busy() && this.life.poke(x, y); }
  hover(x: number, y: number) {
    this.life.woken();
    if (this.busy()) return '';
    return this.squareAt(x, y) ? '' : this.life.at(x, y) ? 'pointer' : '';
  }

  // ---------------------------------------------------------------------------------------------- time
  frame(dt: number) {
    if (!this.scenes.active() && !this.held) this.life.wait(dt, this.over !== '');
    const active = this.scenes.active();
    this.scenes.update(dt);
    if (this.pending && !this.scenes.busy()) this.finish();
    this.sound.tick(this.truth.past.at(-1)?.tension ?? 0, this.over);
    if (active || this.dirty) {
      this.dirty = false;
      this.pose();
      this.stage.render();
    }
    if (this.scenes.active()) return 0;
    return this.life.sleep(this.host.audio() ? 900 : 4000);
  }
  /** Copies every value into matrices. */
  pose() {
    const { book } = this;
    book.update();
    for (const f of this.cards.values()) f.update(book.page);
    for (const f of this.extras) f.update(book.page);
    for (const f of this.memory.figures()) f.update(book.page);
    for (const t of this.things) t.update();
    for (const t of this.kept) t.update();
    for (const t of this.memory.things()) t.update();
    this.hand.update();
    const ready = book.open >= 1;
    for (const s of this.marks) s.on = ready && !this.over;
    this.memory.visible(ready, this.stage.width < this.stage.height * 0.8);
    this.squares.forEach((s, i) => {
      const [x, z] = [((i * 2) % 8) + ((i >> 2) % 2 ? 0 : 1) - 3.5, (i >> 2) - 3.5];
      s.m.copy(flat(x, 0.008, z)).premultiply(x < 0 ? book.page.left : book.page.right);
    });
    this.deck.flush();
    this.prints.flush();
  }
  resize(width: number, height: number, dpr: number) {
    this.face();
    this.stage.resize(width, height, dpr);
    this.dirty = true;
  }
  shot(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) {
    this.dirty = true;
    this.filmed = shot;
    this.stage.view = this.framed(shot);
  }
  private framed(shot: NonNullable<PaperWorld['filmed']>): View {
    const home = this.stage.home();
    if (shot.kind === 'wide' || !shot.squares.length || this.host.motion() === 'calm') return home;
    const mid = shot.squares.reduce((v, q) => v.add(this.real(this.spot(q))), new Vector3()).divideScalar(shot.squares.length);
    const far = Math.max(0, ...shot.squares.map((q) => this.real(this.spot(q)).distanceTo(mid)));
    mid.y = 0.35;
    if (shot.kind === 'last') return { ...home, target: home.target.clone().lerp(mid, 0.55), distance: home.distance * 0.7 };
    return { ...home, target: home.target.clone().lerp(mid, 0.94), distance: Math.min(home.distance * 0.85, this.span((shot.kind === 'close' ? 5 : 6) + far * 1.6)), pitch: 44 };
  }
  /** The distance from which this many squares fill the shorter side of the screen. */
  private span(squares: number) { return squares / (2 * Math.tan((12 * Math.PI) / 180)) / Math.min(1, this.stage.width / this.stage.height); }
  async poster() {
    if (new URLSearchParams(location.search).has('atlas')) return this.deck.canvas;
    this.skip();
    const { after, past } = this.truth;
    // In review the ending has been taken down again; put it up for the picture.
    const last = past.at(-1)?.end;
    const again = !this.over && last && last.kind !== 'playing';
    if (again) this.end(last.kind === 'checkmate' ? { winner: last.winner, reason: 'checkmate' } : { winner: null, reason: last.reason }, 'instant');
    const picture = paintPoster(this, this.truth);
    if (again) this.show(after, past);
    return picture;
  }
  dispose() {
    this.scenes.skip(true);
    this.sound.dispose();
    this.stage.dispose();
  }
}
/** The outside of the closed book, in the reader's space. */
const COVER = { x: [-W / 2 - 0.02, W / 2 + 0.16], y: [-0.49, 0.5], z: [FAR - 0.18, NEAR + 0.18] };
const medals = (taken: number) => (taken >= 6 ? 2 : taken >= 3 ? 1 : 0);
/** Evening's windows are lit from about the tenth move on. */
const night = (ply: number) => clamp((ply - 18) / 60);
