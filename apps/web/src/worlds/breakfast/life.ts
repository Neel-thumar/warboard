/** What happens when nothing happens: small idle life, and everything that answers a finger. */
import { Color, Vector3 } from 'three';
import type { Color as Side, Gesture } from '@chess/core';
import { inOut, linear, mix, outBack, outCubic, ring, rng, type Scene } from '../kit/timeline';
import type { Host } from '../types';
import { TALL, tip, type Actor } from './actors';
import { way, type Acts } from './acts';
import { RISE, type Cat } from './cat';
import { PIVOT } from './measure';
import type { Bit } from './traces';

const PETAL = new Color('#c8452f'), CRUMB = new Color('#c98f4e');
/** The kitchen's touchable things: how large they are to a finger, in squares. */
const REACH: Record<string, number> = { kettle: 1.6, plant: 1.1, plates: 2.7, bowl: 1.3, window: 1.5, clock: 1.1, lamp: 1.6, pans: 2.2 };
const LIFT: Record<string, number> = { kettle: 0.8, plant: 1.1, plates: 0.9, bowl: 0.2 };

export class Life {
  private wait = 6000;
  /** Time without a touch or a move. The crockery notices when it thinks that nobody is there. */
  private alone = 0;
  private strolled = false;
  private readonly luck = rng('idle');
  private taps = new Map<string, number>();
  /** Petals and finger-crumbs: they stay until the table is laid again. */
  private readonly left: Bit[] = [];
  /** Resting heights, so that a second touch during the first does not lift anything for good. */
  private readonly base = new Map<string, number>();
  private rack: number[] | null = null;
  private last = '';
  private pieces = 32;

  constructor(private readonly host: Host, private readonly a: Acts, private readonly cat: Cat) {}

  stir() { this.alone = 0; }
  /** Called when the table has been put in order: what fingers left on it is put back. */
  settle(pieces: number, actors: Map<string, Actor>) {
    if (pieces === 32 && actors.size === 32 && this.pieces < 32) this.left.length = 0;
    this.pieces = pieces;
    this.a.t.loose.push(...this.left);
  }
  next() { return Math.min(this.wait, this.strolled ? Infinity : 70000 - this.alone); }
  tick(ms: number, quiet: boolean) {
    if (!quiet) return;
    this.wait -= ms;
    this.alone += ms;
    if (this.alone >= 70000 && !this.strolled) { this.strolled = true; this.wait = 9000; this.stroll(); return; }
    if (this.wait > 0) return;
    this.wait = 5000 + this.luck() * 7000;
    this.small();
  }

  private scene() { this.host.wake(); return this.a.t.scenes.start(true); }
  private all() { return [...this.a.t.actors.values()].filter((o) => o.visible); }
  private get side() { return this.host.flipped() ? -1 : 1; }

  // Idle ------------------------------------------------------------------------------------------------

  /** One small thing, never the same kind twice running. */
  private small() {
    const list = this.all();
    if (!list.length) return;
    const pick = list[Math.floor(this.luck() * list.length)]!;
    const { cat } = this;
    const options: Record<string, () => void> = {
      piece: () => this.answer(pick, 0.55),
      look: () => {
        // Two neighbours exchange a glance about a third.
        const b = list.find((o) => o !== pick && o.root.position.distanceTo(pick.root.position) < 1.6);
        if (!b) return this.answer(pick, 0.5);
        const s = this.scene(), w = way(pick.root.position, b.root.position);
        s.tween(0, 320, (v) => tip(pick.lean, w.dx, w.dz, 0.15 * v), inOut);
        s.tween(420, 300, (v) => tip(b.lean, -w.dx, -w.dz, 0.13 * v), inOut);
        s.tween(1300, 380, (v) => { tip(pick.lean, w.dx, w.dz, 0.15 * (1 - v)); tip(b.lean, -w.dx, -w.dz, 0.13 * (1 - v)); }, inOut);
      },
      cat: () => {
        const s = this.scene(), { pose } = cat, p = { ...pose };
        if (pose.y < RISE.eyes - 0.1) { cat.go(s, 0, 500, { y: pose.y + (pose.y < RISE.ears ? 1.05 : 0.5) }); cat.go(s, 1700, 500, { y: p.y }); return; }
        if (this.luck() < 0.5) return cat.blink(s, 0, this.luck() < 0.5);
        cat.watch(s, 0, 350, (this.luck() - 0.5) * 7, (this.luck() - 0.5) * 6);
        cat.go(s, 2100, 450, { yaw: p.yaw, nod: p.nod, lookX: p.lookX, lookY: p.lookY });
      },
      steam: () => {
        const pot = list.find((o) => o.type === 'q');
        if (!pot) return this.answer(pick, 0.5);
        const s = this.scene();
        for (let i = 0; i < 4; i++) this.a.puff(s, i * 260, pot.root.position.clone().add(new Vector3(0.45 * (pot.side === 'w' ? 1 : -1), 0.72, 0)), 0.2, 0.5, 0.22, 1, 1100);
      },
      lamp: () => this.sway(0.16),
      neighbour: () => { const { place } = this.a.t, s = this.scene(); if (place.dawn > 0.6) return; s.call(0, () => { place.neighbour = 0.15; }); s.call(900, () => { place.neighbour = 1; }); },
    };
    const names = Object.keys(options).filter((n) => n !== this.last && !(this.host.motion() === 'calm' && n === 'lamp'));
    // Pieces are the soul of it: they get half of all turns.
    const name = this.last !== 'piece' && this.luck() < 0.5 ? 'piece' : names[Math.floor(this.luck() * names.length)]!;
    this.last = name;
    options[name]!();
  }

  /** Nobody has touched anything for a long time. Two eggs from different houses meet, briefly. */
  private stroll() {
    const eggs = this.all().filter((o) => o.type === 'p');
    let best: [Actor, Actor] | null = null, near = 99;
    for (const w of eggs) for (const b of eggs) if (w.side === 'w' && b.side === 'b') { const d = w.root.position.distanceTo(b.root.position); if (d < near) { near = d; best = [w, b]; } }
    if (!best) return;
    const s = this.scene(), [w, b] = best, wa = w.root.position.clone(), ba = b.root.position.clone();
    const mid = wa.clone().lerp(ba, 0.5), u = way(wa, ba);
    const wm = mid.clone().add(new Vector3(-0.36 * u.dx, 0, -0.36 * u.dz)), bm = mid.clone().add(new Vector3(0.36 * u.dx, 0, 0.36 * u.dz));
    for (const o of [w, b]) s.tween(0, 900, (_, k) => tip(o.lean, Math.sin(k * Math.PI * 2), 0.2, 0.16 * Math.sin(Math.PI * k)), linear);
    const t = Math.max(this.a.travel(s, 1100, w, wa, wm), this.a.travel(s, 1350, b, ba, bm)) + 520;
    s.tween(t, 420, (v) => { tip(w.lean, u.dx, u.dz, 0.24 * v); tip(b.lean, -u.dx, -u.dz, 0.24 * v); }, inOut);
    this.a.cue(s, t + 400, 'tok', 0.2, mid.x);
    s.tween(t + 1900, 420, (v) => { tip(w.lean, u.dx, u.dz, 0.24 * (1 - v)); tip(b.lean, -u.dx, -u.dz, 0.24 * (1 - v)); }, inOut);
    const back = t + 2400;
    this.a.travel(s, back, w, wm, wa);
    this.a.travel(s, back + 160, b, bm, ba);
    s.call(s.end + 1, () => { w.rest(); b.rest(); });
    s.effect(t + 500, () => { this.host.found('alone'); this.host.say('When nobody is looking, the front line is much shorter than we have been told.'); });
  }

  // Touch -----------------------------------------------------------------------------------------------

  /** The thing of the kitchen under a point on the screen. */
  under(x: number, y: number): string | null {
    const { stage, place } = this.a.t, scale = stage.project('e4').size;
    if (this.cat.pose.y >= RISE.ears - 0.01) {
      const p = this.cat.group.localToWorld(new Vector3(0, 0.35, 0)), c = stage.screen(p);
      if (Math.hypot(c.x - x, c.y - y) < scale * 0.95) return 'cat';
    }
    let best: string | null = null, near = 1;
    for (const id of Object.keys(place.things)) {
      const p = place.spot(id);
      p.y += LIFT[id] ?? 0;
      const c = stage.screen(p), d = Math.hypot(c.x - x, c.y - y) / (scale * (REACH[id] ?? 1) * 0.62);
      if (d < near) { near = d; best = id; }
    }
    return best;
  }
  poke(x: number, y: number): boolean {
    this.stir();
    const { stage } = this.a.t, ray = stage.cast(x, y).ray, c = new Vector3();
    let best: Actor | null = null, near = 9e9;
    for (const a of this.all()) for (const h of [0.2, 0.6, 0.95]) {
      c.copy(a.root.position).setY(TALL[a.type] * h);
      if (ray.distanceToPoint(c) > (a.type === 'r' ? 0.38 : 0.26)) continue;
      const d = ray.origin.distanceTo(c);
      if (d < near) { near = d; best = a; }
    }
    if (best) { this.finger(best); return true; }
    const p = stage.ground(x, y), on = p && Math.abs(p.x) < 4.6 && Math.abs(p.z) < 4.6;
    if (on) { this.dent(p); return true; }
    const id = this.under(x, y);
    if (id) this.thing(id);
    else if (p && p.z * this.side > 4.5 && Math.abs(p.x) < 6.5 && y < stage.screen(new Vector3(0, -2.4, 4.75 * this.side)).y) this.hem(p);
    else this.wall(x, y);
    return true;
  }
  /** Where the ray meets the back of the kitchen, or the floor before that. */
  private far(x: number, y: number) {
    const ray = this.a.t.stage.cast(x, y).ray, k = (-7.6 * this.side - ray.origin.z) / ray.direction.z;
    const p = ray.origin.clone().addScaledVector(ray.direction, k > 0 ? k : 20);
    if (p.y > -9.5) return p;
    return ray.origin.clone().addScaledVector(ray.direction, (-9.5 - ray.origin.y) / ray.direction.y);
  }
  /** The wall, the sill, the shelf, the floor: dust, a sound, a cat's ears; and now and then an answer. */
  private wall(x: number, y: number) {
    const { cat } = this, s = this.scene(), p = this.far(x, y), f = this.side, floor = p.y < -5, n = this.count(floor ? 'floor' : 'wall');
    this.a.cue(s, 0, floor ? 'pad' : 'tok', 0.8, p.x);
    for (let i = 0; i < 3; i++) this.a.puff(s, i * 60, p.clone().add(new Vector3((i - 1) * 0.5, 0.1 * i, 0.4 * f)), 1.5, floor ? 0.5 : -0.6, 0.5, 0.9, 900);
    if (cat.pose.y > RISE.away + 0.1) {
      const was = { ...cat.pose };
      cat.watch(s, 60, 220, p.x * f, p.z * f);
      cat.go(s, 1300, 420, { yaw: was.yaw, nod: was.nod, lookX: was.lookX, lookY: was.lookY });
    }
    for (const o of this.all()) if (Math.abs(o.root.position.x - p.x) < 1.6 && o.root.position.z * f < (floor ? 9 : -1.5) && o.root.position.z * f > (floor ? 1.5 : -9)) {
      s.tween(90, 200, (v) => tip(o.lean, 0, floor ? f : -f, 0.12 * v), outCubic);
      s.tween(700, 320, (v) => tip(o.lean, 0, floor ? f : -f, 0.12 * (1 - v)), inOut);
    }
    if (!floor && n === 2) {
      this.a.cue(s, 900, 'tok', 0.35, p.x);
      this.a.cue(s, 1120, 'tok', 0.35, p.x);
      s.effect(1250, () => this.host.say('The wall was knocked on. After a while it knocked back.'));
    }
  }
  /** The part of the cloth that hangs: a tug at it goes through the whole table, and Sunday falls out of the seam. */
  private hem(p: Vector3) {
    const f = this.side, at = new Vector3(p.x, 0, 3.9 * f), n = this.count('hem'), { cloth } = this.a.t, s = this.scene(), r = rng(`hem${n}`);
    this.a.cue(s, 0, 'cloth', 0.6, p.x);
    s.tween(0, 620, (_, u) => { cloth.ruck.value.set(at.x, mix(4.2, 2.6, u) * f, 0, -f); cloth.ruckHeight.value = 0.13 * Math.sin(Math.PI * u); }, linear);
    s.call(621, () => { cloth.ruckHeight.value = 0; });
    for (const o of this.all()) {
      const w = way(o.root.position, at);
      if (w.dist < 2.6) s.tween(60 + w.dist * 90, 420, (_, u) => tip(o.lean, 0, f, ring(1.6, 2.4)(u) * 0.3 * (1 - w.dist / 3.4)), linear);
    }
    for (let i = 0; i < 7; i++) {
      const b = this.a.bit('crumb', CRUMB), x = p.x + (r() - 0.5) * 1.6, late = r() * 200, size = 0.07 + r() * 0.07;
      s.tween(120 + late, 700, (_, u) => { b.node.visible = u > 0 && u < 1; b.node.position.set(x, -0.1 - 7 * u * u, (4.95 + r() * 0.02 + 0.5 * u) * f); b.node.rotation.set(u * 9, x, u * 5); b.node.scale.setScalar(size); }, linear);
    }
    if (n === 2) s.effect(700, () => this.host.say('Somebody pulled at the edge of the world. It is being called weather.'));
  }
  private count(id: string) { const n = (this.taps.get(id) ?? 0) + 1; this.taps.set(id, n); return n; }

  private finger(o: Actor) {
    const n = this.count(o.id);
    if (o.type === 'p' && n % 4 === 0) {
      // Three knocks from outside. After a while, one from inside.
      const s = this.scene(), egg = o.parts.egg!;
      this.a.cue(s, 520, 'tok', 0.6, o.root.position.x);
      s.tween(520, 480, (_, u) => tip(egg, 1, 0.3, ring(2.4, 2)(u) * 0.4), linear);
      s.effect(900, () => { this.host.found('inside'); this.host.say('Something in there knocked back.'); });
      s.call(1001, () => o.rest());
      return;
    }
    this.answer(o, 1);
    if (o.type === 'q' && n === 3) this.host.say('She is not on the menu.');
  }

  /** One small thing in character. */
  answer(a: Actor, force: number) {
    const s = this.scene(), p = a.parts, x = a.root.position.x, loud = force > 0.7 ? 0.7 : 0.22;
    if (this.host.motion() === 'calm') force *= 0.6;
    if (a.type === 'p') { this.a.cue(s, 0, 'tok', loud, x); s.tween(0, 800, (_, u) => tip(p.egg!, Math.cos(u * 7), Math.sin(u * 7), ring(3, 2.2)(u) * 0.45 * force), linear); }
    else if (a.type === 'q') {
      this.a.cue(s, 0, 'lid', loud, x);
      s.tween(0, 700, (_, u) => { p.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 26)) * Math.sin(Math.PI * u) * 0.05 * force; }, linear);
      this.a.puff(s, 180, a.root.position.clone().setY(1.0), 0.3, 0.6, 0.26 * force, 1, 1000);
    } else if (a.type === 'k') { this.a.cue(s, 60, 'crank', loud, x); s.tween(0, 700, (v) => { p.crank!.rotation.y = v * Math.PI * 2; }, outBack(1.2)); }
    else if (a.type === 'r') { this.a.cue(s, 0, 'click', loud, x); s.tween(0, 460, (_, u) => { p.s1!.position.y = PIVOT.slice + Math.abs(Math.sin(u * 9)) * (1 - u) * 0.2 * force; p.s2!.position.y = PIVOT.slice - 0.02 + Math.abs(Math.sin(u * 9 + 0.8)) * (1 - u) * 0.14 * force; }, linear); }
    else if (a.type === 'n') { this.a.cue(s, 0, a.side === 'w' ? 'china' : 'iron', loud * 0.6, x); s.tween(0, 620, (_, u) => { a.spin.rotation.y = a.facing + ring(3, 2)(u) * 0.25 * force; tip(a.body, -1, 0, Math.sin(Math.PI * u) * 0.16 * force); }, linear); }
    else {
      s.tween(0, 620, (_, u) => tip(a.body, Math.cos(a.facing), 0.4, ring(2, 2.5)(u) * 0.24 * force), linear);
      this.a.cue(s, 0, 'shake', loud * 0.7, x);
      if (force > 0.5) { this.a.cue(s, 480, 'sneeze', loud * 0.35, x); this.a.puff(s, 500, a.root.position.clone().setY(1.15), 0.25, 0.25, 0.3, 0.3, 500); }
    }
    s.call(s.end + 1, () => a.rest());
  }

  /** A finger on the empty cloth: it gives a little, and everybody near looks what it was. */
  private dent(p: Vector3) {
    const { cloth } = this.a.t, s = this.scene();
    this.a.cue(s, 0, 'pad', 0.4, p.x);
    s.tween(0, 420, (_, u) => { cloth.ruck.value.set(p.x, p.z, 0, 1); cloth.ruckHeight.value = 0.07 * Math.sin(Math.PI * u); }, linear);
    s.call(421, () => { cloth.ruckHeight.value = 0; });
    for (const o of this.all()) {
      const w = way(o.root.position, p);
      if (w.dist > 1.9 || w.dist < 0.1) continue;
      const k = 0.2 * (1 - w.dist / 2.6);
      s.tween(60 + w.dist * 60, 200, (v) => tip(o.lean, w.dx, w.dz, k * v), outCubic);
      s.tween(620 + w.dist * 60, 320, (v) => tip(o.lean, w.dx, w.dz, k * (1 - v)), inOut);
    }
  }

  private sway(size: number, s: Scene = this.scene()) {
    const { place } = this.a.t;
    s.tween(0, 2600, (_, u) => { const k = (1 - u) ** 2 * size; place.swing.set(Math.sin(u * 13.5) * k, Math.sin(u * 13.5 + 0.5) * 0.3 * k); place.relight(); }, linear);
  }

  private thing(id: string) {
    const { place } = this.a.t, f = this.side, n = this.count(id), calm = this.host.motion() === 'calm';
    if (id === 'cat') {
      const s = this.scene(), { cat } = this, y = cat.pose.y;
      cat.go(s, 0, 260, { y: Math.max(y, RISE.eyes + 0.2) });
      cat.stare(s, 100, 300);
      this.a.cue(s, 200, 'purr', 0.9, cat.pose.x * f);
      cat.blink(s, 700, true);
      cat.go(s, 2300, 500, { y });
      if (n === 2) { this.host.found('cat'); this.host.say('The cat belongs to neither side. It has been offered a great deal by both.'); }
      return;
    }
    const s = this.scene(), g = place.things[id]!, y0 = this.base.get(id) ?? g.position.y;
    this.base.set(id, y0);
    const wobble = (dur: number, k: number, axis: 'x' | 'z' = 'z') => s.tween(0, dur, (_, u) => { g.rotation[axis] = ring(3, 2.4)(u) * k; place.touched(); }, linear);
    if (id === 'kettle') {
      // It has been about to boil since midnight: a finger is enough.
      wobble(800, 0.24);
      s.tween(0, 420, (_, u) => { g.position.y = y0 + 0.35 * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u); place.touched(); }, linear);
      this.a.cue(s, 0, 'iron', 0.6, 3 * f);
      const spout = place.spot('kettle').add(new Vector3(1.75 * f, 1.5, 0));
      if (n % 3) for (let i = 0; i < 6; i++) this.a.puff(s, i * 90, spout, 0.9 + i * 0.12, 1.5, 0.75, 1, 1100);
      // Also from under the lid: on a phone the spout is at the edge of the picture.
      const lid = place.spot('kettle').add(new Vector3(-0.2 * f, 1.7, 0));
      if (n % 3) for (let i = 0; i < 6; i++) this.a.puff(s, 40 + i * 90, lid, 1 + i * 0.14, 1.7, 0.95, 1, 1200);
      if (n % 3 === 0) {
        // Third time: it boils, and every teapot on the table answers.
        this.a.cue(s, 300, 'whistle', 0.7, 3 * f);
        for (const o of this.all()) if (o.type === 'q') s.tween(700, 900, (_, u) => { o.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 40)) * 0.07 * Math.sin(Math.PI * u); }, linear);
        const top = place.spot('kettle'); top.y += 1.5;
        for (let i = 0; i < 6; i++) this.a.puff(s, 300 + i * 160, top, 1.1, 1.6, 0.3, 1, 1100);
        s.effect(1500, () => { this.host.found('kettle'); this.host.say('The kettle is related to both queens and does not take calls.'); });
      }
    } else if (id === 'plant') {
      wobble(900, 0.26);
      this.a.cue(s, 0, 'leaf', 0.7, -f);
      // A petal comes loose, crosses the kitchen and stays on the cloth.
      if (this.left.length < 9) {
        const r = rng(`petal${n}`), b = this.a.bit('crumb', PETAL), from = place.spot('plant'); from.y += 1.8;
        const to = new Vector3((r() - 0.5) * 8.2, 0.02, (r() < 0.5 ? -1 : 1) * (4.15 + r() * 0.35));
        b.node.scale.set(0.12, 0.03, 0.09);
        this.left.push(b);
        s.tween(120, calm ? 10 : 2300, (_, u) => {
          b.node.visible = true;
          b.node.position.lerpVectors(from, to, u);
          b.node.position.y = mix(from.y, to.y, u * u * (3 - 2 * u)) ;
          b.node.position.x += Math.sin(u * 11) * 0.45 * (1 - u);
          b.node.rotation.set(Math.sin(u * 14) * (1 - u), u * 5, Math.cos(u * 11) * (1 - u));
        }, linear);
        if (n === 3) this.host.say('Three petals down. The geranium is not in this, and would like that written somewhere.');
      }
    } else if (id === 'plates') {
      const high = (this.rack ??= g.children.map((o) => o.position.y));
      // Each in its own time, as plates do; children are plate and rim by turns.
      g.children.forEach((o, i) => {
        const k = Math.floor(i / 2), to = (k - 1) * 1.4;
        s.tween(k * 90, 760, (_, u) => { const q = ring(5, 2.6)(u); o.position.x = to + q * 0.42; o.rotation.y = q * 0.4; o.position.y = high[i]! + Math.abs(q) * 0.38; place.touched(); }, linear);
      });
      for (let i = 0; i < 3; i++) this.a.puff(s, i * 80, place.spot('plates').add(new Vector3((i - 1) * 1.4 * f, 0.15, 0.6 * f)), 1.1, 0.4, 0.4, 0.9, 800);
      this.a.cue(s, 0, 'plate', 0.8, -4 * f);
      this.a.cue(s, 180, 'clink', 0.4, -4 * f);
    } else if (id === 'pans') {
      this.a.cue(s, 0, 'gong', 0.5, 6 * f);
      // Iron has relatives up there.
      for (const o of this.all()) if (o.side === 'b' && o.type !== 'r') s.tween(160 + this.luck() * 200, 420, (_, u) => tip(o.lean, f, -f * 0.5, 0.13 * Math.sin(Math.PI * u)), linear);
    } else if (id === 'bowl') {
      place.bowl = !place.bowl;
      this.a.cue(s, 0, place.bowl ? 'pour' : 'plate', 0.5, 3 * f);
      if (place.bowl) {
        const { cat } = this, y = cat.pose.y;
        cat.go(s, 700, 380, { y: Math.max(y, RISE.eyes + 0.1), pupil: 0.9 });
        cat.stare(s, 1100, 260);
        cat.blink(s, 1900, true);
        cat.go(s, 3300, 600, { y, pupil: 0.35 });
        s.effect(1300, () => { this.host.found('bowl'); this.host.say('Milk has been put down by an unknown power. The cat is now officially neutral.'); });
      }
    } else if (id === 'window') {
      place.neighbour = place.neighbour > 0.5 ? 0 : 1;
      this.a.cue(s, 0, 'lamp', 0.25, 2 * f);
      if (n === 2) this.host.say('Across the yard somebody else cannot sleep either.');
    } else if (id === 'clock') {
      for (let i = 0; i < 4; i++) this.a.cue(s, i * 500, 'tick', 0.7, -4 * f);
      if (n === 1) this.host.say('Twenty to six. It has been twenty to six for some time.');
    } else if (id === 'lamp') this.dark(s, n);
  }

  /** The cord. While it is dark they carry on; that is what the dark is for. */
  private dark(s: Scene, n: number) {
    const { place } = this.a.t, l = place.light;
    this.a.cue(s, 0, 'lamp', 1, -3);
    if (this.host.motion() === 'calm' || place.dawn > 0.55) { s.tween(0, 500, (v) => { place.light = l * (1 - 0.6 * Math.sin(Math.PI * v)); place.relight(); }, linear); return; }
    s.tween(0, 70, (v) => { place.light = l * (1 - v); place.relight(); }, linear);
    for (const o of this.all()) {
      const r = rng(o.id + n), dir = o.side === 'w' ? -1 : 1, d = 0.1 + r() * 0.2, sp = 14 + r() * 9;
      s.tween(240 + r() * 200, 1100, (_, u) => {
        const k = Math.sin(Math.PI * Math.min(1, u * 1.6)) ** 0.5 * (u < 0.62 ? 1 : (1 - u) / 0.38);
        o.root.position.y = Math.abs(Math.sin(u * sp)) * 0.14 * k * (o.type === 'r' ? 0.2 : 1);
        tip(o.lean, (r() - 0.5) * 0.4, dir, Math.sin(u * sp * 0.5) * d * k);
      }, linear);
      this.a.cue(s, 300 + r() * 900, o.side === 'w' ? 'china' : 'iron', 0.16, o.root.position.x);
    }
    this.a.cue(s, 1360, 'lamp', 1, -3);
    s.tween(1360, 80, (v) => { place.light = l * v; place.relight(); }, linear);
    s.tween(1360, 2200, (_, u) => { const k = (1 - u) ** 2; place.swing.set(Math.sin(u * 13.5) * k, Math.sin(u * 13.5 + 0.5) * 0.3 * k); place.relight(); }, linear);
    if (n === 1) s.effect(1900, () => { this.host.found('dark'); this.host.say('It went dark, and there was a noise. Now it is light, and there was no noise.'); });
  }

  // Signs from one player to the other -----------------------------------------------------------------------

  gesture(color: Side, gesture: Gesture) {
    const king = this.a.t.actors.get(color === 'w' ? 'wke1' : 'bke8');
    if (!king) return;
    this.stir();
    const s = this.scene(), dir = color === 'w' ? -1 : 1, mine = this.all().filter((o) => o.side === color && o !== king), x = king.root.position.x, calm = this.host.motion() === 'calm' ? 0.4 : 1;
    const crank = king.parts.crank!, c0 = crank.rotation.y;
    if (gesture === 'greet') {
      s.tween(0, 900, (_, u) => tip(king.body, 0, dir, 0.42 * Math.sin(Math.PI * u) ** 0.8), linear);
      this.a.cue(s, 420, 'crank', 0.6, x);
      s.tween(350, 420, (v) => { crank.rotation.y = c0 + v * Math.PI * 2; }, outBack(1.2));
    } else if (gesture === 'salute') {
      // The whole house stands to attention; the king turns the handle once, like a flag.
      this.a.cue(s, 190, color === 'w' ? 'china' : 'iron', 0.8, x);
      for (const o of [king, ...mine]) s.tween(0, 240, (_, u) => { o.root.position.y = 0.13 * calm * Math.sin(Math.PI * u) * (o.type === 'r' ? 0.3 : 1); }, linear);
      s.tween(260, 900, (v) => { crank.rotation.y = c0 + v * Math.PI * 4; }, inOut);
    } else if (gesture === 'laugh') {
      s.tween(0, 1100, (_, u) => { tip(king.body, 0, -dir, 0.18 * Math.sin(Math.PI * u) + 0.05 * Math.sin(u * 46) * (1 - u)); king.body.position.y = Math.abs(Math.sin(u * 23)) * 0.045 * (1 - u) * calm; crank.rotation.y = c0 + Math.sin(u * 23) * 0.35 * (1 - u); }, linear);
      for (let i = 0; i < 5; i++) this.a.cue(s, i * 150, 'lid', 0.6 - i * 0.08, x);
      for (const o of mine) if (o.type === 'q') s.tween(150, 900, (_, u) => { o.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 24)) * 0.06 * (1 - u); }, linear);
    } else {
      this.a.cue(s, 0, 'ah', 0.8, x);
      s.tween(0, 160, (v) => tip(king.body, 0, -dir, 0.36 * v), outBack(2));
      s.tween(620, 420, (v) => tip(king.body, 0, -dir, 0.36 * (1 - v)), inOut);
      for (const o of mine) { const w = way(king.root.position, o.root.position); if (w.dist < 3.5) { s.tween(90 + w.dist * 40, 160, (v) => tip(o.lean, 0, -dir, 0.17 * v), outCubic); s.tween(760, 380, (v) => tip(o.lean, 0, -dir, 0.17 * (1 - v)), inOut); } }
    }
    s.call(s.end + 1, () => { for (const o of [king, ...mine]) o.rest(); });
  }
}

export const secrets: Record<string, string> = {
  dark: 'There is a cord, and somebody has to pull it.',
  inside: 'Knock. Wait. Eggs are shy, not deaf.',
  kettle: 'Ask the red one three times.',
  bowl: 'Look under the table; somebody down there is hungry.',
  cat: 'Introduce yourself to whoever is behind the far edge. Twice.',
  alone: 'Do nothing at all, for a little over a minute.',
};
