/** The Breakfast War. 05:40, a sleeping kitchen, and a disagreement about who serves breakfast. */
import { Color, type BufferGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { Beat, PieceState, Result, Square } from '@chess/core';
import { Stage3D, at, squareFrom } from '../kit/stage3d';
import { Scenes, outBack, ring, rng, linear, outCubic } from '../kit/timeline';
import type { Host, Marks, Pace, World, WorldModule } from '../types';
import { Actor, TALL, makeProps, tip, type Props } from './actors';
import { Acts, type Troupe } from './acts';
import { weld } from './geo';
import { MarkSet } from './marks';
import { PIVOT, makeModels } from './models';
import { Place } from './place';
import { character, epilogue, narrate, opening } from './story';
import { makeSurfaces } from './surface';
import { drawBits, traceOf, type Bit, type Trace } from './traces';

class Breakfast implements World {
  private readonly stage: Stage3D;
  private readonly place: Place;
  private readonly props: Props;
  private readonly marks: MarkSet;
  private readonly scenes = new Scenes();
  private readonly actors = new Map<string, Actor>();
  private readonly acts: Acts;
  private readonly loose: Bit[] = [];
  private readonly shade: HTMLElement;
  private readonly wires: Mesh<BufferGeometry, MeshBasicMaterial>[] = [];
  private traces: Trace[] = [];
  private past: Beat[] = [];
  private dirty = true;
  private flipped = false;
  private waiting = false;
  private idle = 6000;
  private luck = rng('idle');
  private held: { from: Square; aim: Vector3; now: Vector3 } | null = null;

  constructor(private readonly host: Host) {
    this.stage = new Stage3D(host, { pitch: { wide: 45, tall: 56 }, fov: 30, half: 4.12, height: 1.25 });
    this.stage.renderer.toneMappingExposure = 1.05;
    this.stage.scene.background = new Color('#05070c');
    const surfaces = makeSurfaces();
    this.place = new Place(this.stage.renderer, this.stage.scene, surfaces, host.quality());
    this.props = makeProps(this.stage.scene, makeModels(), surfaces);
    this.marks = new MarkSet(this.stage.scene, surfaces);
    for (let i = 0; i < 4; i++) {
      // Two slots seen from above, full of red wire.
      const slots = weld(...[-1, 1].map((k) => new PlaneGeometry(0.285, 0.1).rotateX(-Math.PI / 2).translate(k * 0.182, 0.685, 0)));
      const w = new Mesh(slots, new MeshBasicMaterial({ color: '#000', toneMapped: false }));
      w.visible = false;
      this.wires.push(w);
      this.stage.scene.add(w);
    }
    // The eye settles in the pool of light; the corners of the kitchen stay asleep.
    this.shade = document.createElement('div');
    this.shade.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 75% at 50% 48%,transparent 55%,rgba(3,5,12,.62) 100%)';
    host.root.append(this.shade);
    const troupe: Troupe = {
      stage: this.stage, place: this.place, cloth: this.place.cloth, actors: this.actors, loose: this.loose, scenes: this.scenes,
      calm: () => host.motion() === 'calm',
    };
    this.acts = new Acts(troupe);
  }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.scenes.skip(true);
    this.settle(pieces, past);
    this.stage.view = this.stage.home();
  }

  private settle(pieces: PieceState[], past: readonly Beat[]) {
    this.past = [...past];
    this.loose.length = 0;
    this.traces = past.filter((b) => b.capture).map(traceOf);
    const ids = new Set(pieces.map((p) => p.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) this.actors.delete(id);
    for (const p of pieces) {
      let a = this.actors.get(p.id);
      if (!a) this.actors.set(p.id, (a = new Actor(p)));
      if (a.type !== p.type) a.dress(p.type);
      a.rest(p.square);
    }
    this.stage.kick.set(0, 0, 0);
    this.place.cloth.ruckHeight.value = 0;
    // The kitchen brightens as the board empties.
    this.place.light = 1;
    this.place.swing.set(0, 0);
    this.place.dawn = Math.min(1, Math.max(0, (26 - pieces.length) / 18));
    this.place.relight();
    this.held = null;
    this.dirty = true;
  }

  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.scenes.skip(true);
    const past = [...this.past, beat];
    const hero = this.actors.get(beat.id);
    if (!hero || pace === 'instant') { this.settle(after, past); return; }
    // Moved by hand: it is already nearly there and only has to be set down.
    const hand = this.held?.from === beat.from ? this.held.now.clone() : null;
    if (this.held) { this.on(this.held.from)?.rest(); this.held = null; }
    const s = this.scenes.start();
    const victim = beat.capture && this.actors.get(beat.capture.id);
    let end: number;
    if (victim) {
      const trace = traceOf(beat);
      for (const b of trace.bits) b.node.visible = false;
      this.traces.push(trace);
      end = this.acts.capture(s, beat, hero, victim, trace);
    } else if (hand) {
      const to = at(beat.to);
      s.tween(0, 170, (v, u) => { hero.root.position.lerpVectors(hand, to, v); hero.root.position.y = hand.y * (1 - u * u); }, outCubic);
      this.acts.rattle(s, 165, to, hero.type === 'r' ? 0.9 : 0.3, [hero]);
      end = 200;
    } else end = this.acts.travel(s, 0, hero, at(beat.from), at(beat.to)) + 60;
    if (beat.castle) {
      const rook = this.actors.get(beat.castle.rookId);
      if (rook) end = Math.max(end, this.acts.travel(s, 160, rook, at(beat.castle.from), at(beat.castle.to)));
    }
    if (beat.promotion) {
      s.tween(end, 180, (v) => hero.body.scale.setScalar(1 - 0.9 * v));
      s.call(end + 180, () => { const { position, rotation } = hero.root; hero.dress(beat.promotion!); hero.restParts(); hero.root.position.copy(position); hero.root.rotation.copy(rotation); });
      s.tween(end + 180, 380, (v) => hero.body.scale.setScalar(0.1 + 0.9 * v), outBack(2));
      end += 580;
    }
    const total = Math.max(end, s.end);
    s.call(total + 1, () => this.settle(after, past));
    if (pace === 'brisk') s.speed = Math.max(1, total / (victim ? 620 : beat.promotion ? 800 : 300));
    this.dirty = true;
  }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    if (pace === 'instant' || pace === 'brisk') return;
    const s = this.scenes.start();
    const home = new Map([...this.actors.values()].map((a) => [a, a.square] as const));
    this.acts.arrive(s, home);
    s.call(s.end + 1, () => {
      for (const [a, square] of home) a.rest(square);
      this.stage.view = this.stage.home();
      this.place.swing.set(0, 0);
      this.place.light = 1;
      this.place.relight();
    });
  }
  end(_result: Result, _pace: Pace) { this.dirty = true; }
  skip() { this.scenes.skip(true); this.dirty = true; }
  busy() { return this.scenes.busy(); }

  mark(marks: Marks) { this.marks.set(marks); this.dirty = true; }

  drag(to: { from: Square; x: number; y: number } | null) {
    this.dirty = true;
    const old = this.held;
    if (!to) {
      const a = old && this.on(old.from);
      if (a) {
        // Put back: it drops the last bit by itself.
        const p = a.root.position.clone(), h = at(a.square), s = this.scenes.start(true);
        s.tween(0, 190, (v, u) => { a.root.position.lerpVectors(p, h, v); a.root.position.y = p.y * (1 - u * u); }, outCubic);
        s.call(191, () => a.rest());
      }
      this.held = null;
      return;
    }
    const p = this.stage.ground(to.x, to.y, 0.25);
    if (!p) return;
    if (old?.from === to.from) old.aim.copy(p);
    else {
      if (old) this.on(old.from)?.rest();
      const a = this.on(to.from);
      if (a) this.held = { from: to.from, aim: p, now: a.root.position.clone() };
    }
  }

  private on(square: Square) { return [...this.actors.values()].find((a) => a.square === square && a.visible); }

  squareAt(x: number, y: number): Square | null {
    const p = this.stage.ground(x, y);
    if (!p) return null;
    const keep = (v: number) => (Math.abs(v) < 4.3 ? Math.max(-3.999, Math.min(3.999, v)) : v);
    return squareFrom(keep(p.x), keep(p.z));
  }
  project(square: Square) { return this.stage.project(square); }

  poke(x: number, y: number) {
    const ray = this.stage.cast(x, y).ray;
    let best: Actor | null = null, near = 9e9;
    const c = new Vector3();
    for (const a of this.actors.values()) for (const h of [0.2, 0.6, 0.95]) {
      c.copy(a.root.position).setY(TALL[a.type] * h);
      if (ray.distanceToPoint(c) > (a.type === 'r' ? 0.38 : 0.26)) continue;
      const d = ray.origin.distanceTo(c);
      if (d < near) { near = d; best = a; }
    }
    if (!best) return false;
    this.fidget(best, 1);
    return true;
  }

  /** One small thing in character. */
  private fidget(a: Actor, force: number) {
    if (this.scenes.busy()) return;
    const s = this.scenes.start(true), p = a.parts;
    if (a.type === 'p') s.tween(0, 800, (_, u) => tip(p.egg!, Math.cos(u * 7), Math.sin(u * 7), ring(3, 2.2)(u) * 0.45 * force), linear);
    else if (a.type === 'q') s.tween(0, 700, (_, u) => { p.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 26)) * Math.sin(Math.PI * u) * 0.05 * force; }, linear);
    else if (a.type === 'k') s.tween(0, 700, (v) => { p.crank!.rotation.y = v * Math.PI * 2; }, outBack(1.2));
    else if (a.type === 'r') s.tween(0, 420, (_, u) => { p.s1!.position.y = PIVOT.slice + Math.abs(Math.sin(u * 9)) * (1 - u) * 0.14 * force; }, linear);
    else if (a.type === 'n') s.tween(0, 620, (_, u) => { a.spin.rotation.y = a.facing + ring(3, 2)(u) * 0.25 * force; tip(a.body, -1, 0, Math.sin(Math.PI * u) * 0.12 * force); }, linear);
    else s.tween(0, 620, (_, u) => tip(a.body, Math.cos(a.facing), 0.4, ring(2, 2.5)(u) * 0.24 * force), linear);
    s.call(s.end + 1, () => a.rest());
    this.host.wake();
  }

  frame(dt: number) {
    // While asleep the app looks in four times a second (its first dt after a rest is exactly 16).
    this.idle -= this.waiting && dt === 16 ? 250 : dt;
    if (this.idle <= 0) {
      this.idle = 5000 + this.luck() * 7000;
      const all = [...this.actors.values()];
      if (!this.scenes.active() && !this.held && all.length) this.fidget(all[Math.floor(this.luck() * all.length)]!, 0.55);
    }
    if (this.flipped !== this.host.flipped()) {
      this.flipped = this.host.flipped();
      this.place.flip(this.flipped);
      Actor.flipped = this.flipped;
      if (!this.scenes.busy()) for (const a of this.actors.values()) a.rest();
      this.stage.view = this.stage.home();
      this.dirty = true;
    }
    const active = this.scenes.active();
    this.scenes.update(dt);
    let moving = false;
    if (this.held) {
      const a = this.on(this.held.from), { aim, now } = this.held;
      if (a) {
        const k = 1 - Math.exp(-dt / 38);
        const vx = aim.x - now.x, vz = aim.z - now.z;
        now.x += vx * k; now.z += vz * k; now.y += (0.32 - now.y) * k;
        a.root.position.copy(now);
        const v = Math.hypot(vx, vz);
        tip(a.lean, -vx, -vz, Math.min(0.5, v * 0.8));
        moving = v > 0.003 || Math.abs(now.y - 0.32) > 0.003;
      }
    }
    if (active || moving || this.dirty) {
      this.dirty = false;
      this.draw();
    }
    this.waiting = !(this.scenes.active() || moving);
    return this.waiting ? 250 : 0;
  }

  private draw() {
    const { props, stage } = this;
    props.begin();
    let hot = 0;
    for (const w of this.wires) w.visible = false;
    for (const a of this.actors.values()) {
      a.draw(props);
      if (a.heat > 0.01 && a.visible && hot < this.wires.length) {
        const w = this.wires[hot++]!;
        w.visible = true;
        w.position.copy(a.root.position).add(a.body.position);
        w.quaternion.copy(a.body.quaternion).multiply(a.spin.quaternion);
        w.material.color.setRGB(3.2 * a.heat, 0.75 * a.heat ** 1.5, 0.12 * a.heat ** 2);
      }
    }
    for (const t of this.traces) drawBits(t.bits, props);
    drawBits(this.loose, props);
    props.finish();
    stage.aim();
    this.place.backdrop(stage.camera, stage.view);
    stage.render();
  }

  resize(width: number, height: number, dpr: number) {
    // The interface may have changed the free area; a running shot simply continues from home.
    this.stage.resize(width, height, dpr);
    this.place.resize(width, height);
    this.dirty = true;
  }
  shot(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) {
    const home = this.stage.home();
    this.dirty = true;
    if (shot.kind === 'wide' || !shot.squares.length) { this.stage.view = home; return; }
    const c = new Vector3();
    for (const q of shot.squares) c.add(at(q));
    c.divideScalar(shot.squares.length).setY(0.45);
    this.stage.view = { ...home, target: c, distance: home.distance * { close: 0.24, follow: 0.42, last: 0.5 }[shot.kind], pitch: shot.kind === 'close' ? 26 : 34 };
  }
  async poster() {
    this.draw();
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1500;
    const src = this.stage.renderer.domElement, k = Math.max(1200 / src.width, 1500 / src.height);
    c.getContext('2d')!.drawImage(src, (1200 - src.width * k) / 2, (1500 - src.height * k) / 2, src.width * k, src.height * k);
    return c;
  }
  dispose() {
    this.place.dispose();
    this.stage.dispose();
    this.shade.remove();
  }
}

const nothing = () => null;
export default {
  id: 'breakfast',
  title: 'The Breakfast War',
  sides: { w: 'the China', b: 'the Iron' },
  character, narrate, opening, epilogue,
  caption: () => '',
  pieceWord: { p: 'egg', n: 'creamer', b: 'shaker', r: 'toaster', q: 'teapot', k: 'pepper mill' },
  create: (host) => new Breakfast(host),
  Hud: nothing,
  Promotion: nothing,
  skin: 'world-breakfast',
  secrets: {},
} satisfies WorldModule;
