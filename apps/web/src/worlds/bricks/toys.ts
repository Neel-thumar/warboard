/** What lies around the board and answers a touch. Nothing here knows anything about the game. */
import { Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Ray, Vector3, type Scene as Scene3 } from 'three';
import type { Color } from '@chess/core';
import type { Stage3D } from '../kit/stage3d';
import { inOut, linear, outCubic, rng, type Scene, type Scenes } from '../kit/timeline';
import type { Host } from '../types';
import { click } from './acts';
import { Booklet } from './booklet';
import type { Actor, Bit, Plastic } from './cast';
import { toss } from './flight';
import type { Remains } from './heap';
import { PLATE, type Part } from './parts';
import { U, brick } from './shapes';
import { FLOOR, TOYS, boxAt, boxed, loose, spilt, type Ground, type Lying } from './yard';

type Needs = { host: Host; stage: Stage3D; scene: Scene3; scenes: Scenes; actors: Map<string, Actor>; heaps(): Remains[]; touch(): void };
const P = (kind: Part['kind'], a: number, b: number, h: number, tone: Part['tone'], more: Partial<Part> = {}): Part => ({ kind, a, b, h, x: 0, y: 0, z: 0, tone, ...more });
const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0);
const spun = (y: number, x = 0) => new Quaternion().setFromAxisAngle(UP, y).multiply(new Quaternion().setFromAxisAngle(SIDE, x));
const place = (b: Bit, o: Lying) => { b.pos.copy(o.pos); b.quat.copy(o.quat); };
/** How long the snail waits, how long it walks, and how far (ms, squares). */
const REST = 14000, WALK = 5200, WAY = 1.5;

/** Bricks for stacking: the ones everybody knows, with knobs. */
const STACK: [Part, Color][] = [
  [P('box', 4, 2, 3, 0, { studs: true }), 'b'], [P('box', 4, 2, 3, 2, { studs: true }), 'w'], [P('box', 3, 2, 3, 1, { studs: true }), 'w'], [P('box', 4, 2, 3, 1, { studs: true }), 'b'],
  [P('box', 3, 2, 3, 2, { studs: true }), 'b'], [P('box', 4, 2, 3, 0, { studs: true }), 'w'], [P('box', 2, 2, 3, 2, { studs: true }), 'w'],
];
const FILL: [Part, Color][] = [
  ...STACK, [P('box', 2, 2, 3, 1, { studs: true }), 'b'], [P('box', 6, 2, 1, 1, { studs: true }), 'w'], [P('round', 2, 2, 3, 2), 'b'], [P('slope', 2, 2, 3, 0), 'w'], [P('box', 4, 2, 1, 2, { studs: true }), 'b'],
  [P('box', 2, 2, 3, 0, { studs: true }), 'w'], [P('round', 2, 2, 3, 1), 'w'], [P('slope', 2, 2, 3, 2), 'w'], [P('box', 3, 2, 3, 0, { studs: true }), 'b'], [P('box', 6, 2, 1, 0, { studs: true }), 'b'],
];
/** A snail, by somebody who had no plan and no more flat pieces. Offsets in studs. */
const SNAIL: [Part, Color, number, number, number][] = [
  [P('box', 4, 1, 1, 1), 'w', 0, 0, 0], [P('slope', 1, 1, 1, 1), 'w', 2.5, 0, 0], [P('round', 2.6, 2.6, 2.5, 2, { lean: 1 }), 'b', -0.5, 3.6, 0],
  [P('round', 1.7, 1.7, 3.4, 1, { lean: 1 }), 'b', -0.5, 3.6, 0], [P('round', 0.8, 0.8, 4.2, 2, { lean: 1 }), 'w', -0.5, 3.6, 0],
  [P('box', 0.9, 0.9, 2.2, 1), 'w', 1.9, 1, 0], [P('cone', 0.34, 0.2, 2.4, 1), 'w', 1.9, 3.1, 0.28], [P('cone', 0.34, 0.2, 2.4, 1), 'w', 1.9, 3.1, -0.28],
];
/** Where room.py has put the bear. */
const BEAR = new Vector3(10.8, 3.6, -13.6);

export class Toys {
  private readonly box = new Group();
  private readonly booklet: Booklet;
  private readonly fill: Bit[] = [];
  private rest: Lying[] = [];
  private beside: Lying[] = [];
  private ground: Ground | null = null;
  private spills = 0;
  private spilled = false;
  private readonly stack: Bit[] = [];
  private high = 3;
  private readonly spots: { box: Vector3; stack: Vector3; snail: Vector3; flip: number };
  private readonly snail = { x: 0, z: 0, yaw: 0, hide: 0, walk: 0, t: -1, from: 0, to: 0, yaw0: 0, yaw1: 0 };
  private quiet = 0;
  private readonly m = new Matrix4();
  private busy = false;
  private column = { w: 0, b: 0 };

  constructor(private readonly n: Needs) {
    this.spots = { box: new Vector3(), stack: new Vector3(), snail: new Vector3(), flip: 1 };
    // The box: five boards of the same plastic, rounded like everything else.
    const mat = new MeshStandardMaterial({ color: '#8fa39b', roughness: 0.42 });
    const wall = (a: number, b: number, h: number, x: number, y: number, z: number) => {
      const o = new Mesh(brick(P('box', a, b, h, 0)).clone(), mat);
      o.position.set(x * U, y * U, z * U); o.castShadow = o.receiveShadow = true;
      this.box.add(o);
    };
    wall(13, 9, 1.2, 0, 0.24, 0);
    wall(13, 0.7, 11, 0, 2.2, 4.3); wall(13, 0.7, 11, 0, 2.2, -4.3); wall(0.7, 8, 11, 6.2, 2.2, 0); wall(0.7, 8, 11, -6.2, 2.2, 0);
    wall(13.7, 1, 1, 0, 4.4, 4.4); wall(13.7, 1, 1, 0, 4.4, -4.4); wall(1, 9.6, 1, 6.4, 4.4, 0); wall(1, 9.6, 1, -6.4, 4.4, 0);
    this.box.matrixAutoUpdate = true;
    n.scene.add(this.box);
    for (const [part, color] of FILL) this.fill.push({ part, color, pos: new Vector3(), quat: new Quaternion(), scale: 1, visible: true });
    for (const [part, color] of STACK) this.stack.push({ part, color, pos: new Vector3(), quat: new Quaternion(), scale: 1, visible: true });
    this.booklet = new Booklet(n.scene);
  }

  settle(ground: Ground, flipped: boolean) {
    const k = flipped ? -1 : 1, s = this.spots, at = TOYS[ground];
    if (s.flip === k && this.ground === ground) return;
    s.flip = k;
    this.ground = ground;
    s.box.set(at.box[0] * k, 0, at.box[1] * k);
    s.stack.set(at.stack[0] * k, 0, at.stack[1] * k);
    s.snail.set(at.snail[0] * k, 0, at.snail[1] * k);
    this.booklet.place(at.booklet[0] * k, at.booklet[1] * k, (flipped ? Math.PI : 0) + 0.2);
    this.spilled = false;
    this.lean(0);
    this.rest = boxed(FILL.map(([q]) => q), ground, flipped);
    this.fill.forEach((b, i) => place(b, this.rest[i]!));
    this.high = 3;
    this.beside = loose(STACK.map(([q]) => q), ground, flipped, this.high, 'beside');
    this.stack.forEach((b, i) => (i < this.high ? place(b, { pos: this.seat(i), quat: this.turnOf() }) : place(b, this.beside[i]!)));
    Object.assign(this.snail, { x: s.snail.x, z: s.snail.z, yaw: flipped ? Math.PI : 0, hide: 0, t: -1 });
  }
  /** The box, standing (0), on its side (1) or between. */
  private lean(u: number) { boxAt(this.ground!, this.spots.flip < 0, u, this.m).decompose(this.box.position, this.box.quaternion, new Vector3()); }
  /** Where the i-th brick is on the tower. */
  private seat(i: number) {
    const s = this.spots.stack, h = 3 * PLATE * U;
    return new Vector3(s.x + (i % 2 ? U / 2 : 0), FLOOR + (i + 0.5) * h, s.z);
  }
  private turnOf() { return spun(0.35); }
  /** Where the bricks of a new queen come from. */
  stock(color: Color) {
    const own = this.n.heaps().filter((h) => h.taker !== color).flatMap((h) => h.bits.slice(1).map((b) => b.pos));
    return own.length > 5 ? own : [this.spots.box.clone().setY(0.6)];
  }

  // ----- touches -----
  private things(): { at: Vector3; r: number; run(): void }[] {
    const { stack } = this.spots, out = [
      { at: this.spots.box.clone().setY(0.25), r: 1.45, run: () => this.tip() },
      { at: stack.clone().setY(FLOOR + this.high * 0.12), r: 0.5 + this.high * 0.09, run: () => this.pile() },
      { at: this.booklet.at.clone(), r: 1.5, run: () => this.read() },
      { at: new Vector3(this.snail.x, 0, this.snail.z), r: 0.52, run: () => this.shy() },
      { at: BEAR, r: 3.6, run: () => this.bear() },
    ];
    this.stack.forEach((b, i) => { if (i >= this.high) out.push({ at: b.pos, r: 0.4, run: () => this.pile() }); });
    if (this.spilled) for (const b of this.fill) out.push({ at: b.pos, r: 0.35, run: () => this.tip() });
    for (const c of ['w', 'b'] as const) {
      const mine = this.n.heaps().filter((h) => h.taker === c);
      if (!mine.length) continue;
      const foot = mine[0]!.bits[0]!.pos;
      out.push({ at: foot.clone().setY(FLOOR + mine.length * 0.04), r: 0.5 + mine.length * 0.04, run: () => this.spin(c, mine) });
      out.push({ at: mine[0]!.bits[1]!.pos, r: 0.8, run: () => this.rattle(mine) });
    }
    return out;
  }
  private find(x: number, y: number) {
    const ray: Ray = this.n.stage.cast(x, y).ray;
    let best: { run(): void } | null = null, near = Infinity;
    const p = new Vector3();
    for (const t of this.things()) {
      const d = ray.distanceToPoint(t.at) / t.r, far = ray.closestPointToPoint(t.at, p).distanceTo(ray.origin);
      // Smaller things in front of larger ones win.
      if (d < 1 && far * 0.02 + d < near) { near = far * 0.02 + d; best = t; }
    }
    return best;
  }
  under(x: number, y: number) { return !!this.find(x, y); }
  poke(x: number, y: number) {
    if (this.busy) return true;
    const ray = this.n.stage.cast(x, y).ray, p = new Vector3();
    let who: Actor | null = null, near = 0.42;
    for (const a of this.n.actors.values()) { const d = ray.distanceToPoint(p.copy(a.pos).setY(0.5)); if (d < near) { near = d; who = a; } }
    if (who && !who.open) { click(this.n.scenes.start(true), 0, who, 2.4); return true; }
    const t = this.find(x, y);
    t?.run();
    return !!t;
  }
  private scene(): Scene {
    this.busy = true;
    this.quiet = 0;
    return this.n.scenes.start(true);
  }
  private done(s: Scene) { s.call(s.end + 1, () => { this.busy = false; this.n.touch(); }); }

  /** The box goes over, and everything it has goes across the floor. At the next touch it is tidied away. */
  private tip() {
    const s = this.scene(), r = rng(`tip${++this.spills}`);
    if (!this.spilled) {
      this.spilled = true;
      const over = (u: number) => (u < 0.8 ? (u / 0.8) ** 2 : 1 - 0.05 * Math.sin((Math.PI * (u - 0.8)) / 0.2)), last = 480, turned = this.spots.flip < 0;
      s.tween(0, last, (_, u) => this.lean(over(u)), linear);
      // Until it falls out, a brick goes along with the box.
      const back = boxAt(this.ground!, turned, 0).invert(), with_ = (t: number, own: Matrix4) => boxAt(this.ground!, turned, over(t / last)).multiply(own);
      const down = spilt(FILL.map(([q]) => q), this.ground!, this.spots.flip < 0, `spilt${this.spills}`);
      this.fill.forEach((b, i) => {
        const now = new Matrix4().compose(b.pos, b.quat, new Vector3(1, 1, 1)), own = back.clone().multiply(now), t0 = Math.round(255 + Math.floor(i / 5) * 35 + r() * 60);
        place(b, down[i]!);
        toss(s, t0, b, with_(t0, own), { luck: r(), drop: true, spin: 0 });
        s.tween(0, t0, (_, u) => { const m = with_(u * t0, own); b.pos.setFromMatrixPosition(m); b.quat.setFromRotationMatrix(m); }, linear);
        b.pos.setFromMatrixPosition(now); b.quat.setFromRotationMatrix(now);
      });
      this.n.host.say('Somewhere under the bed, one of them is now lost for good.');
    } else {
      this.spilled = false;
      const now = this.fill.map((b) => new Matrix4().compose(b.pos, b.quat, new Vector3(1, 1, 1)));
      s.tween(0, 420, (v) => this.lean(1 - v), inOut);
      this.fill.forEach((b, i) => {
        place(b, this.rest[i]!);
        toss(s, 330 + i * 42, b, now[i]!, { luck: r(), high: 1.5, spin: 1 });
        b.pos.setFromMatrixPosition(now[i]!); b.quat.setFromRotationMatrix(now[i]!);
      });
      this.n.host.found('tidy');
    }
    this.done(s);
  }
  /** One more on top. Six stand. Seven do not. */
  private pile() {
    const s = this.scene(), n = this.high, now = this.stack.map((b) => new Matrix4().compose(b.pos, b.quat, new Vector3(1, 1, 1)));
    if (n < this.stack.length) {
      const b = this.stack[n]!, from = b.pos.clone(), q0 = b.quat.clone();
      this.high++;
      const to = this.seat(n), q1 = this.turnOf();
      s.tween(0, 460, (_, u) => {
        const e = inOut(Math.min(1, u / 0.8));
        b.pos.lerpVectors(from, to, e);
        b.pos.y = u < 0.8 ? from.y + (to.y + 0.16 - from.y) * e + 0.5 * Math.sin(Math.PI * e) : to.y + 0.16 * (1 - ((u - 0.8) / 0.2) ** 2);
        b.quat.slerpQuaternions(q0, q1, e);
      }, linear);
      // The higher it is, the longer it thinks about falling.
      s.tween(460, 260 + n * 90, (_, u) => { for (let i = 1; i <= n; i++) { const p = this.seat(i), a = Math.sin(u * Math.PI * 4) * (1 - u) * 0.006 * n * i; this.stack[i]!.pos.set(p.x + a, p.y, p.z); } }, linear);
    } else {
      this.high = 0;
      const r = rng('fall'), down = loose(STACK.map(([q]) => q), this.ground!, this.spots.flip < 0, 0, 'fall');
      this.stack.forEach((b, i) => {
        place(b, down[i]!);
        toss(s, 60 + (this.stack.length - i) * 22, b, now[i]!, { luck: r(), high: 0.1, spin: 1 });
        b.pos.setFromMatrixPosition(now[i]!); b.quat.setFromRotationMatrix(now[i]!);
      });
      this.n.host.found('seven');
      this.n.host.say('Seven. It has never been seven.');
    }
    this.done(s);
  }
  private read() {
    const s = this.scene();
    if (this.booklet.turn(s) === this.booklet.last) { this.n.host.found('step'); this.n.host.say('Step seven. The page is there. The picture is not.'); }
    this.done(s);
  }
  private shy() {
    const s = this.scene();
    s.tween(0, 220, (v) => { this.snail.hide = v; }, outCubic);
    s.tween(1900, 700, (v) => { this.snail.hide = 1 - v; }, inOut);
    this.n.host.found('snail');
    this.n.host.say('It has gone in. It lives there, it is allowed to.');
    this.done(s);
  }
  private bear() {
    const s = this.scene();
    // It cannot move. The board can.
    for (const a of this.n.actors.values()) if (!a.open) click(s, (a.pos.x + 4) * 40, a, 1.6);
    this.n.host.found('bear');
    this.n.host.say('The bear has seen every game on this floor. It will not say who cheated.');
    this.done(s);
  }
  private spin(c: Color, mine: Remains[]) {
    const s = this.scene(), rows = mine.map((h) => h.bits[0]!), q = rows.map((b) => b.quat.clone()), p = rows.map((b) => b.pos.clone()), t = new Quaternion();
    s.tween(0, 900, (_, u) => rows.forEach((b, i) => {
      b.quat.copy(q[i]!).premultiply(t.setFromAxisAngle(UP, (i % 2 ? -1 : 1) * Math.PI * 2 * outCubic(u)));
      b.pos.copy(p[i]!); b.pos.x += Math.sin(u * Math.PI * 5 + i * 0.35) * (1 - u) * 0.016 * i; b.pos.y += Math.sin(Math.PI * u) * 0.03 * i;
    }), linear);
    if (++this.column[c] === 3) { this.n.host.found('column'); this.n.host.say('They count by stacking. It is the only sum either side can do.'); }
    this.done(s);
  }
  private rattle(mine: Remains[]) {
    const s = this.scene(), r = rng('rattle');
    for (const b of mine.flatMap((h) => h.bits.slice(1))) {
      const p = b.pos.clone(), q = b.quat.clone(), t0 = r() * 120, h = 0.12 + r() * 0.3, t = new Quaternion(), axis = new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      s.tween(t0, 260 + h * 700, (_, u) => { b.pos.y = p.y + h * 4 * u * (1 - u); b.quat.copy(q).premultiply(t.setFromAxisAngle(axis, Math.sin(Math.PI * u) * 0.8)); if (u >= 1) { b.pos.copy(p); b.quat.copy(q); } }, linear);
    }
    this.done(s);
  }

  /** After a while with nobody moving, the snail goes on. Returns true while something here moves by itself. */
  tick(dt: number, away: number, quiet: boolean) {
    const s = this.snail, calm = this.n.host.motion() === 'calm';
    // Disturbed, it stops where it is and thinks about it again.
    if (!quiet || this.busy || calm) { this.quiet = 0; s.t = -1; return false; }
    if (s.t < 0) {
      this.quiet += dt + away;
      if (this.quiet < REST) return false;
      const home = this.spots.snail.x, k = this.spots.flip, far = home + WAY * k, out = Math.abs(s.x - home) <= Math.abs(s.x - far);
      Object.assign(s, { t: 0, from: s.x, to: out ? far : home, yaw0: s.yaw, yaw1: (k < 0 ? Math.PI : 0) + (out ? 0 : Math.PI) });
      return true;
    }
    s.t += dt;
    const u = Math.min(1, s.t / WALK), before = s.x;
    // It turns round first, then it goes.
    s.yaw = s.yaw0 + (s.yaw1 - s.yaw0) * inOut(Math.min(1, u / 0.25));
    s.x = s.from + (s.to - s.from) * inOut(Math.max(0, (u - 0.2) / 0.8));
    s.walk += Math.abs(s.x - before) * 6;
    if (u >= 1) { s.t = -1; this.quiet = 0; }
    return true;
  }
  next() { return this.n.host.motion() === 'calm' ? Infinity : Math.max(50, REST - this.quiet); }
  draw(plastic: Plastic) {
    for (const b of this.fill) plastic.bit(b);
    for (const b of this.stack) plastic.bit(b);
    const s = this.snail, turn = new Quaternion().setFromAxisAngle(UP, s.yaw), p = new Vector3();
    for (const [i, [part, color, x, y, z]] of SNAIL.entries()) {
      const head = i === 1 || i >= 5, creep = Math.sin(s.walk * Math.PI) * 0.12 * (x > 0 ? 1 : 0);
      p.set((x - (head ? s.hide * 1.9 : 0) + creep) * U, (y * PLATE + (part.lean ? 0 : part.h * PLATE * 0.5) - (i >= 5 ? s.hide * 0.9 : 0)) * U, z * U).applyQuaternion(turn);
      p.x += s.x; p.y += FLOOR; p.z += s.z;
      const q = part.lean ? turn.clone().multiply(new Quaternion().setFromAxisAngle(SIDE, Math.PI / 2)) : turn;
      plastic.bit({ part, color, pos: p, quat: q, scale: i >= 6 ? 1 - s.hide : 1, visible: true });
    }
  }
  dispose() {}
}
