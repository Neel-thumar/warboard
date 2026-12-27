/**
 * The book between two moves: one small thing at a time, and everything answers a finger. Six details are
 * hidden; each costs no more than curiosity, one of them costs a minute of doing nothing.
 */
import { Matrix4 } from 'three';
import { clamp, inOut, inQuad, linear, mix, outBack, outQuad, ring, rng, thereAndBack } from '../kit/timeline';
import { go, nod, shake } from './acting';
import type { Figure } from './figure';
import type { Thing } from './props';
import { TABLE } from './set';
import { who } from './voice';
import type { PaperWorld } from './world';

export const SECRETS: Record<string, string> = {
  string: 'The maker left the scissors on the table. They still work.',
  mouse: 'Somebody lives behind the pull strips. Ask more than once.',
  number: 'There is something written inside the crown.',
  sky: 'The sky is only a wheel. Wheels go round.',
  trees: 'Eight trees stand in the margins, and each has a note of its own.',
  cat: 'If nobody turns the page for a whole minute, somebody comes to lie on it.',
};

type Target = { name: 'crown' | 'wheel' | 'castle' | 'scissors' | 'cat' | 'stripW' | 'stripB' | 'gate' | 'groveL' | 'groveR' | `flag${number}` | 'wordsL' | 'wordsR' | `cloud${number}` | `tree${number}` | `scrap${number}` | `bed${number}` | `sun${number}` | `moon${number}`; far: number };

/** The tops of the castle: three gold balls to the left, three flags to the right. */
const FLAGS = [[-3.25, 1.75], [-2.26, 2.35], [-1.34, 2.65], [1.42, 2.8], [2.34, 2.4], [3.32, 1.95]] as const;
const FLAT = new Matrix4().makeRotationX(-Math.PI / 2);

export class Life {
  private left = 6000;
  private slept = 0;
  private still = 0;
  private readonly r = rng('life');
  private readonly count: Record<string, number> = {};
  private readonly told = new Set<string>();
  private rung = new Set<number>();
  private cat?: Thing;
  private last = '';
  private open = false;
  private readonly stirred = new Set<object>();
  constructor(private readonly w: PaperWorld) {}

  /** The runner passes only about 16 ms after a sleep, so the sleep itself is counted here. */
  wait(dt: number, over: boolean) {
    const time = dt + this.slept;
    this.slept = 0;
    this.left -= time;
    this.still += time;
    if (this.left > 0) return;
    this.left = 5200 + this.r() * 6500;
    if (over || (this.w.host.motion() === 'calm' && this.r() < 0.5)) return;
    if (this.still > 60000 && !this.cat?.on) return this.catComes();
    this.fidget();
  }
  sleep(most: number) {
    this.slept = Math.max(16, Math.min(this.left, most));
    return this.slept;
  }
  /** Woken before the sleep was over: do not count it. */
  woken(touched = false) {
    this.slept = 0;
    if (touched) this.still = 0;
  }
  private find(secret: string, line: string) {
    if (!this.told.has(secret)) {
      this.told.add(secret);
      this.w.host.found(secret);
    }
    this.w.host.say(line);
  }
  private n(name: string) { return (this.count[name] = (this.count[name] ?? 0) + 1); }

  // ---------------------------------------------------------------------------------------------- idle
  private fidget() {
    const { w } = this;
    const list = [...w.figures()];
    const f = list[Math.floor(this.r() * list.length)];
    const s = w.ambient();
    const kinds = ['somebody', 'somebody', 'somebody', 'cloud', 'wind', 'crown', 'mouse', 'pair'].filter((k) => k !== this.last || k === 'somebody');
    const kind = kinds[Math.floor(this.r() * kinds.length)]!;
    this.last = kind;
    const { book } = w;
    if (kind === 'cloud') {
      const c = book.clouds[Math.floor(this.r() * 3)]!;
      if (!c.drop) s.tween(0, 2600, (v, u) => { c.push = u >= 1 ? 0 : v * 0.07; }, ring(1.5, 1.4));
    } else if (kind === 'wind') {
      const side = this.r() < 0.5 ? 0 : 1;
      book.flaps.forEach((t, i) => { if (i % 2 === side) s.tween((i >> 1) * 150, 1100, (v, u) => { t.wob = u >= 1 ? 0 : v * 0.16; }, ring(2, 2)); });
    } else if (kind === 'crown') {
      if (book.crowned) s.tween(0, 1800, (v, u) => { book.crownSwing = u >= 1 ? 0 : v * 0.14; }, ring(2, 1.8));
    } else if (kind === 'mouse' && this.r() < 0.4) this.mouse(s, 0);
    else if (kind === 'pair') {
      // Two who stand side by side exchange a glance; one of them has said something.
      const o = f && list.find((g) => g !== f && Math.abs(g.homeZ - f.homeZ) < 0.1 && Math.abs(g.homeX - f.homeX) < 1.1);
      if (!f || !o) return;
      const [a, b] = f.homeX < o.homeX ? [f, o] : [o, f];
      go(s, 0, 260, a, 'roll', -4);
      go(s, 120, 260, b, 'roll', 4);
      nod(s, 400, 700, a, 'head', 7, ring(2, 1.5));
      nod(s, 1100, 500, b, 'head', -9, ring(1.5, 1.5));
      go(s, 1700, 260, a, 'roll', 0);
      go(s, 1750, 260, b, 'roll', 0);
    } else if (f) this.small(s, f);
  }
  /** Everyone has a bad habit. */
  private small(s: ReturnType<PaperWorld['ambient']>, f: Figure) {
    const twice = (u: number) => Math.sin(Math.PI * u) * (1 + 0.4 * Math.sin(u * 14));
    if (f.head) return; // A frightened king keeps still.
    if (f.type === 'r') s.tween(0, 900, (v, u) => { f.rise = u >= 1 ? 1 : 1 - 0.05 * v; }, thereAndBack);
    else if (f.type === 'n') shake(s, 0, 1300, f, 'roll', 7, ring(2, 1.8));
    else if (f.type === 'q') { nod(s, 0, 900, f, 'arm', 22, ring(3, 1)); nod(s, 0, 900, f, 'head', 5, twice); }
    else if (f.type === 'b') { nod(s, 0, 1100, f, 'arm', -8, twice); nod(s, 200, 900, f, 'head', 8, twice); }
    else if (f.type === 'k') { nod(s, 0, 420, f, 'head', 7, thereAndBack); nod(s, 420, 500, f, 'arm', 16, thereAndBack); }
    else if (this.r() < 0.4) {
      // Standing is long when one is small: he sits down for a moment.
      go(s, 0, 320, f, 'rise', 0.72, outQuad);
      nod(s, 500, 600, f, 'head', 11, thereAndBack);
      go(s, 1700, 200, f, 'rise', 1, outBack(3));
    } else nod(s, 0, 900, f, this.r() < 0.5 ? 'head' : 'arm', 13, twice);
  }
  private mouse(s: ReturnType<PaperWorld['ambient']>, t: number) {
    let m: Thing;
    const from = 2.05;
    s.call(t, () => { m = this.w.put('mouse', { x: from, y: 0.02, z: 5.2, tilt: 40, turn: 180, size: 0.62 }); });
    s.tween(t, 1500, (_, u) => {
      // Runs, stops to listen, runs.
      const v = u < 0.35 ? outQuad(u / 0.35) * 0.4 : u < 0.6 ? 0.4 : 0.4 + inQuad((u - 0.6) / 0.4) * 0.6;
      m.x = mix(-from, from, v);
      m.y = 0.02 + (u > 0.35 && u < 0.6 ? 0 : Math.abs(Math.sin(u * 50)) * 0.05);
      m.turn = 0;
      if (u >= 1) m.on = false;
    }, linear);
    this.w.noise(s, t + 540, 'squeak', -1, 0.6);
  }
  private catComes() {
    const { w } = this;
    const s = w.ambient();
    this.cat?.remove();
    const cat = (this.cat = w.keepsake('cat', { x: 7.4, y: 0.03, z: 4.75, tilt: 40, size: 0.95 }));
    s.tween(0, 2600, (v, u) => {
      cat.x = mix(7.4, 4.95, v);
      cat.y = 0.03 + Math.abs(Math.sin(u * 22)) * 0.03;
      cat.roll = Math.sin(u * 22) * 2.5 * (1 - u);
    }, inOut);
    s.tween(2700, 500, (v) => { cat.tilt = 40 + 8 * v; }, inOut);
  }

  // --------------------------------------------------------------------------------------------- touch
  /** What a finger at this point would touch, if anything. */
  at(x: number, y: number): Target['name'] | null {
    const { w } = this;
    const { stage, book } = w;
    const unit = stage.project('e4').size;
    let best: Target | null = null;
    const test = (name: Target['name'], X: number, Y: number, Z: number, reach: number) => {
      const p = stage.screen(this.w.real({ x: X, z: Z }, Y));
      const far = Math.hypot(p.x - x, p.y - y) / Math.max(unit * reach, 24);
      if (far < 1 && (!best || far < best.far)) best = { name, far };
    };
    if (book.crowned) test('crown', 0, 2.3, -5.9, 0.45);
    test('wheel', 0, 3.0, -6.1, 1);
    for (const X of [-2.3, -1.2, 1.2, 2.3]) test('castle', X, 1, -5, 0.7);
    test('gate', 0, 0.35, -4.9, 0.6);
    // The spires carry the flags; the domes carry gold balls, which ring.
    FLAGS.forEach(([X, Y], i) => test(`flag${i}`, X, Y, -5.7, 0.45));
    for (const X of [2.4, 3.7, 4.9]) { test('groveL', -X, 0.75, -4.7, 0.6); test('groveR', X, 0.75, -4.7, 0.6); }
    for (const X of [1.1, 2.1, 3.1]) { test('wordsL', -X, 0, 4.8, 0.55); test('wordsR', X, 0, 4.8, 0.55); }
    for (let i = 0; i < 9; i++) { test(`sun${i}`, -4.44, 0, -3.5 + i * 0.88, 0.42); test(`moon${i}`, 4.46, 0, -3.5 + i * 0.88, 0.42); }
    book.scraps.forEach((o, i) => test(`scrap${i}`, o.x, TABLE, o.z, 0.6));
    w.memory.beds().forEach((b, i) => test(`bed${i}`, b.x, TABLE + 0.1, b.z - 0.3, 0.7));
    test('scissors', -7.4, -0.4, 6.6, 1.6);
    test('scissors', -6.3, -0.4, 5.6, 0.8); // On wide screens only the points look into the picture.
    if (this.cat?.on) test('cat', this.cat.x, 0.3, 4.6, 0.6);
    test('stripW', -2.05, 0, 5.95, 0.6);
    test('stripB', 2.05, 0, 5.95, 0.6);
    book.clouds.forEach((c, i) => test(`cloud${i}`, c.x + (c.drop ? (c.x < 0 ? -1.4 : 1.2) : 0), c.drop ? 0.1 : c.y, c.z, 0.75));
    book.flaps.forEach((f, i) => test(`tree${i}`, f.x, 0.6, f.z - 0.4, 0.55));
    return (best as Target | null)?.name ?? null;
  }
  poke(x: number, y: number): boolean {
    this.woken(true);
    const { w } = this;
    const { book, sound } = w;
    const what = this.at(x, y);
    const square = w.squareAt(x, y);
    if (square) {
      const f = w.on(square);
      if (!f || f.rise < 1) return false;
      // Not now, says the piece; its feet are glued to the page.
      const s = w.ambient();
      nod(s, 0, 380, f, 'head', 8, ring(2, 2));
      shake(s, 0, 240, f, 'lift', 0.06, thereAndBack);
      sound.play('tap', f.x, 0.4);
      return true;
    }
    if (!what) return this.elsewhere(x, y);
    const s = w.ambient();
    if (what === 'crown') {
      sound.play('pluck', 0, 0.7);
      s.tween(0, 1500, (v, u) => { book.crownSwing = u >= 1 ? 0 : v * 0.5; }, ring(3, 2));
      if (this.n('crown') === 2) this.find('number', 'Inside the crown, in pencil: 48 centimetres. Both kings have said that they are a 48.');
    } else if (what === 'wheel') {
      sound.play('slot', 0, 0.8);
      const from = book.spin;
      s.tween(0, 900, (v) => { book.spin = from + v * ((Math.PI * 2) / 3); }, outBack(1.2));
      if (this.n('wheel') % 3 === 0) {
        // Once round: for one breath it is the other time of day.
        const { late } = book;
        s.tween(300, 900, (v, u) => { book.late = u >= 1 ? late : mix(late, late > 0.5 ? 0 : 1, v); }, thereAndBack);
        this.find('sky', 'A whole day went by, just then. Nobody on the page got any older.');
      }
    } else if (what === 'castle') {
      sound.play('knock', x < w.stage.width / 2 ? -2 : 2, 0.8);
      s.tween(0, 500, (v, u) => { book.swing = u >= 1 ? 0 : v * 0.16; }, ring(2, 2));
      s.tween(0, 700, (v, u) => { book.crownSwing = u >= 1 ? 0 : v * 0.16; }, ring(2.5, 2));
      // Somebody goes from window to window with a candle, to see who it is.
      s.tween(260, 1700, (v, u) => { book.peek = u >= 1 ? 0 : clamp(v * 2.2); }, thereAndBack);
      if (this.n('castle') === 2) w.host.say('“Who is it?” they called from both halves of the castle at once. Then nobody would open.');
    } else if (what === 'gate') this.gate(s);
    else if (what.startsWith('flag')) {
      const [X, Y] = FLAGS[Number(what[4])]!;
      const flag = w.put('dash', { x: X, y: Y, z: -5.55, tilt: 24, size: 0.9 });
      if (X < 0) { sound.play('pin', X, 0.7); flag.on = false; }
      else sound.play('flutter', X, 0.6);
      s.tween(0, 1100, (v, u) => { flag.turn = v * 70; flag.roll = v * 16; if (u >= 1) w.strike(flag); }, ring(3, 1.6));
      s.tween(0, 800, (v, u) => { book.crownSwing = u >= 1 ? 0 : v * 0.1; }, ring(2, 2));
    } else if (what === 'groveL' || what === 'groveR') {
      const left = what === 'groveL';
      const X = this.w.stage.ground(x, y)?.x ?? 0;
      const at = clamp(Math.abs(X), 2.2, 4.6) * (left ? -1 : 1);
      sound.play('flutter', at, 0.7);
      s.tween(0, 1000, (v, u) => { book.rustle[left ? 'l' : 'r'] = u >= 1 ? 0 : v * 0.09; }, ring(3, 2));
      // Apples on Morning's side, a cone on Evening's: whatever falls is paper, and rolls.
      const it = w.put(left ? 'dot' : 'moonlet', { x: at, y: 0.8, z: -4.3, tilt: 40, size: 0.8 });
      s.tween(120, 420, (v) => { it.y = mix(0.85, 0.06, v); it.z = mix(-4.35, -4.15, v); }, inQuad);
      s.tween(540, 900, (v, u) => { it.x = at + (left ? 0.5 : -0.5) * v; it.roll = v * 300; it.tilt = 66; if (u >= 1) w.strike(it); }, outQuad);
      w.noise(s, 530, 'tap', at, 0.5);
      if (this.n('grove') === 3) w.host.say(left ? 'Nobody has ever eaten one of those apples. They taste of glue.' : 'There is an owl in there. She was cut out, too, and then she was mislaid.');
    } else if (what === 'wordsL' || what === 'wordsR') {
      const side = what === 'wordsL' ? -1 : 1;
      const line = w.prints.deal('under');
      const draw = (v: number) => { line.m.makeTranslation(side * 2.07 - 1.9 * (1 - v), 0.024, 5.02).multiply(FLAT).scale({ x: Math.max(0.01, v), y: 1, z: 1 } as never); };
      draw(0);
      s.tween(0, 620, draw, inOut);
      sound.play('slot', side * 2, 0.4);
      s.call(2600, () => line.remove());
      const n = this.n('words');
      if (n % 3 === 1) w.host.say(side < 0 ? '“Once there was one paper crown.” Yes. It still says that.' : '“And two who had measured for it.” One of them held the tape very tight.');
    } else if (what.startsWith('sun') || what.startsWith('moon')) {
      const sun = what.startsWith('sun');
      const i = Number(what.slice(sun ? 3 : 4));
      const Z = -3.5 + i * 0.88;
      const it = w.put(sun ? 'dot' : 'moonlet', { x: sun ? -4.44 : 4.46, y: 0.04, z: Z, tilt: 90, size: 0.7 });
      sound.note(sun ? 7 - (i % 8) : i % 8);
      s.tween(0, 520, (v, u) => { it.y = 0.04 + v * 0.75; it.tilt = 90 - v * 60; it.size = 0.7 + v * 0.7; if (u >= 1) w.strike(it); }, thereAndBack);
    } else if (what.startsWith('scrap')) {
      const o = book.scraps[Number(what[5])]!;
      sound.play('flutter', o.x, 0.4);
      s.tween(0, 620, (v, u) => { o.hop = u >= 1 ? 0 : v; }, thereAndBack);
      w.noise(s, 600, 'tap', o.x, 0.3);
      if (this.n('scrap') === 3) w.host.say('That one was going to be a hedgehog. There is still time.');
    } else if (what.startsWith('bed')) this.stir(s, Number(what.slice(3)));
    else if (what === 'scissors') this.snip(s);
    else if (what === 'cat') {
      sound.play('bell', 4, 0.4);
      const { cat } = this;
      s.tween(0, 900, (v) => { cat!.size = 0.95 + 0.05 * v; }, thereAndBack);
      this.find('cat', 'That is Margin. She sleeps where the story is thinnest.');
    } else if (what === 'stripW' || what === 'stripB') {
      const c = what === 'stripW' ? 'w' : 'b';
      sound.play('slot', c === 'w' ? -2 : 2, 0.9);
      s.tween(0, 620, (v, u) => { book.pulled[c] = u >= 1 ? 1 : 1 + 0.42 * v; }, thereAndBack);
      // The strip is still joined to its house: whoever stands is let down a little, and set up again.
      for (const f of w.figures()) if (f.color === c && !f.lift) s.tween(60 + Math.abs(f.homeZ - 4) * 45, 520, (v, u) => { f.rise = u >= 1 ? 1 : 1 - 0.3 * v; }, thereAndBack);
      if (this.n(what) % 3 === 0) {
        this.mouse(s, 500);
        this.find('mouse', 'The strips are pulled by a mouse, it turns out. It asks for nothing. A crumb.');
      }
    } else if (what.startsWith('cloud')) {
      const c = book.clouds[Number(what[5])]!;
      sound.play('flutter', c.x, 0.6);
      if (!c.drop) s.tween(0, 1900, (v, u) => { c.push = u >= 1 ? 0 : v * 0.34; }, ring(2.5, 2));
    } else {
      const i = Number(what.slice(4));
      const t = book.flaps[i]!;
      s.tween(0, 1100, (v, u) => { t.wob = u >= 1 ? 0 : v * 0.42; }, ring(3, 2.2));
      sound.note([0, 7, 1, 6, 2, 5, 3, 4][i]!);
      this.rung.add(i);
      if (this.rung.size === 8) {
        this.rung = new Set();
        book.flaps.forEach((f, k) => s.tween(700 + k * 90, 900, (v, u) => { f.wob = u >= 1 ? 0 : v * 0.3; }, ring(2, 2)));
        w.noise(s, 700, 'reveal', 0);
        this.find('trees', 'Eight trees, eight notes. It is the song she hummed while she cut them out.');
      }
    }
    return true;
  }
  /** Nothing in particular: a knock on the wood, a breath under the page. Even that is an answer. */
  private elsewhere(x: number, y: number) {
    const { w } = this;
    const { book, sound } = w;
    const p = w.stage.ground(x, y);
    if (!p) return false;
    const s = w.ambient();
    const X = w.facing ? -p.x : p.x;
    const Z = w.facing ? -p.z : p.z;
    if (Math.abs(X) < 6 && Z > -6.4 && Z < 5.6) {
      sound.play('fold', X, 0.35);
      s.tween(0, 420, (v, u) => { book.swing = u >= 1 ? 0 : v * 0.1; }, ring(2, 2));
      return true;
    }
    // Everything loose on the table jumps, the nearest first.
    sound.play('knock', X, 0.7);
    s.tween(0, 260, (v, u) => { book.shears.open = u >= 1 ? 0.12 : 0.12 + 0.1 * v; }, thereAndBack);
    for (const o of book.scraps) s.tween(Math.hypot(o.x - X, o.z - Z) * 26, 240, (v, u) => { o.hop = u >= 1 ? 0 : v * 0.22; }, thereAndBack);
    if (this.n('wood') === 4) w.host.say('Knock, knock. That is only the table. It was a tree once, and is good with children.');
    return true;
  }
  /** The door between the two halves comes down like a bridge, and what lives there has a look at you. */
  private gate(s: ReturnType<PaperWorld['ambient']>) {
    const { w } = this;
    if (this.open) return;
    this.open = true;
    const hollow = w.put('hollow', { x: 0, y: 0.02, z: -4.93, tilt: 24, size: 0.9 });
    const door = w.put('gate', { x: 0, y: 0.04, z: -4.86, tilt: 24, size: 0.9 });
    const duck = w.put('duck', { x: -0.04, y: 0.03, z: -5.7, tilt: 20, size: 0.01 });
    w.noise(s, 0, 'slot', 0, 0.8);
    s.tween(80, 420, (v) => { door.tilt = mix(24, -58, v); }, (u) => (u < 0.7 ? (u / 0.7) ** 2 : 1 - Math.sin(((u - 0.7) / 0.3) * Math.PI) * 0.08));
    w.noise(s, 380, 'slap', 0, 0.6);
    s.call(520, () => { duck.size = 0.62; });
    s.tween(520, 620, (v, u) => { duck.z = mix(-5.0, -4.42, v); duck.y = mix(0.06, 0.4, v); duck.roll = u >= 1 ? 0 : Math.sin(u * 20) * 9; }, outQuad);
    for (const t of [1300, 1620]) { s.tween(t, 220, (v, u) => { duck.roll = u >= 1 ? 0 : v * 16; duck.y = 0.4 + (u >= 1 ? 0 : v * 0.12); }, thereAndBack); w.noise(s, t, 'squeak', 0, 0.9); }
    s.tween(2300, 480, (v, u) => { duck.z = mix(-4.42, -5.05, v); duck.y = mix(0.4, 0.06, v); duck.roll = Math.sin(u * 20) * 9; }, inQuad);
    s.call(2790, () => { duck.on = false; });
    s.tween(2820, 380, (v) => { door.tilt = mix(-58, 24, v); }, inOut);
    w.noise(s, 3160, 'knock', 0, 0.8);
    s.call(3260, () => { w.strike(hollow, door, duck); this.open = false; });
    const n = this.n('gate');
    if (n === 1) w.host.say('That is the duck. She was in the castle first, and belongs to neither house.');
    else if (n === 4) w.host.say('The duck says that it is not her war. She would like it to be over by supper.');
  }
  /** Those who lie beside the book are only in bed. They are easily woken, and turn over again. */
  private stir(s: ReturnType<PaperWorld['ambient']>, i: number) {
    const { w } = this;
    const it = w.memory.beds()[i];
    if (!it || this.stirred.has(it)) return;
    this.stirred.add(it);
    w.sound.play('flutter', it.x, 0.35);
    const { roll, y0 } = { roll: it.roll, y0: 'lift' in it ? it.lift : it.y };
    const lean = 'lean' in it ? it.lean : 0;
    s.tween(0, 1500, (v, u) => {
      it.roll = u >= 1 ? roll : roll + Math.sin(u * 15) * 7 * v;
      if ('lean' in it) {
        it.lean = u >= 1 ? lean : lean - 34 * v;
        it.joints.arm = u >= 1 ? 0 : v * 60;
        it.joints.head = u >= 1 ? 0 : v * 14;
      } else it.y = u >= 1 ? y0 : y0 + v * 0.3;
    }, (u) => Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7);
    s.call(1510, () => { this.stirred.delete(it); });
    const n = this.n('bed');
    if (n === 1 && 'piece' in it) w.host.say(`“I am not asleep,” said ${who(it.piece.id, it.piece.type).name}. “I am only lying down with my eyes shut.”`);
    else if (n === 4) w.host.say('Let them sleep. There is another evening tomorrow, and they are all in it.');
  }
  /** Three cuts in the air, and one that counts. What is cut stays cut, as long as this book is on the table. */
  private snip(s: ReturnType<PaperWorld['ambient']>) {
    const { w } = this;
    const { book } = w;
    for (let i = 0; i < 3; i++) {
      s.tween(i * 190, 180, (v, u) => { book.shears.open = u >= 1 ? 0.12 : 0.12 + 0.3 * v; }, thereAndBack);
      w.noise(s, i * 190 + 110, 'snip', -4, 0.8);
    }
    const c = book.clouds.find((k) => !k.drop);
    if (!c) return;
    s.tween(620, 900, (v) => { c.drop = clamp(v, 0.001, 1); c.push = 0; }, (u) => (u < 0.72 ? (u / 0.72) ** 2 : 1 - Math.sin(((u - 0.72) / 0.28) * Math.PI) * 0.06));
    w.noise(s, 1260, 'slap', c.x, 0.7);
    const n = this.n('scissors');
    if (n === 1) this.find('string', 'Snip. One cloud fewer. It will have to be a finer day.');
    else if (n === 3) w.host.say('That was the last cloud. She will notice.');
  }
}
