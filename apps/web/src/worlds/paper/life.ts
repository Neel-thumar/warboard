/**
 * The book between two moves: one small thing at a time, and everything answers a finger. Six details are
 * hidden; each costs no more than curiosity, one of them costs a minute of doing nothing.
 */
import { clamp, inOut, inQuad, linear, mix, outBack, outQuad, ring, rng, thereAndBack } from '../kit/timeline';
import { go, nod, shake } from './acting';
import type { Figure } from './figure';
import type { Thing } from './props';
import type { PaperWorld } from './world';

export const SECRETS: Record<string, string> = {
  string: 'The maker left the scissors on the table. They still work.',
  mouse: 'Somebody lives behind the pull strips. Ask more than once.',
  number: 'There is something written inside the crown.',
  sky: 'The sky is only a wheel. Wheels go round.',
  trees: 'Eight trees stand in the margins, and each has a note of its own.',
  cat: 'If nobody turns the page for a whole minute, somebody comes to lie on it.',
};

type Target = { name: 'crown' | 'wheel' | 'castle' | 'scissors' | 'cat' | 'stripW' | 'stripB' | `cloud${number}` | `tree${number}`; far: number };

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
    const { stage, book } = this.w;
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
    if (!what) return false;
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
    } else if (what === 'scissors') this.snip(s);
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
