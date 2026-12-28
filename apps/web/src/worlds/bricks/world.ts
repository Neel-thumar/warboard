/** The Brick Rebellion. Somebody has been called to dinner; on the bedroom floor two armies of the same bricks go on without them. */
import { Color as Tint, Vector3 } from 'three';
import type { Beat, Color, Gesture, PieceState, Result, Square } from '@chess/core';
import { Stage3D, at, mixView, squareFrom, type View } from '../kit/stage3d';
import { Scenes, clamp, inOut, outCubic, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace, World } from '../types';
import { alarm, arrive, capture, castle, click, loosen, promote, shock, sign, travel, type Troupe } from './acts';
import { Actor, Plastic, type Bit } from './cast';
import { remains, type Remains } from './heap';
import type { Ground } from './yard';
import { MarkSet } from './marks';
import { Place } from './place';
import type { RoomFiles } from './room';
import { Toys } from './toys';
import { U } from './shapes';

export class BrickWorld implements World {
  private readonly stage: Stage3D;
  private readonly place: Place;
  private readonly plastic: Plastic;
  private readonly marks: MarkSet;
  private readonly toys: Toys;
  private readonly scenes = new Scenes();
  private readonly actors = new Map<string, Actor>();
  private readonly loose: Bit[] = [];
  private readonly troupe: Troupe;
  private heaps: Remains[] = [];
  private past: Beat[] = [];
  private marked: Marks | null = null;
  private held: { from: Square; aim: Vector3; now: Vector3 } | null = null;
  private act: { s: Scene; until: number } | null = null;
  private dirty = true;
  private odd = 0;
  private slept = 0;
  private since = 0;
  private flipped: boolean;
  private size = { width: 1, height: 1, dpr: 1 };
  /** Where the player has turned the camera, against the playing view. */
  private readonly look = { yaw: 0, pitch: 0, zoom: 1 };
  private readonly want = { yaw: 0, pitch: 0, zoom: 1 };

  constructor(private readonly host: Host, room: RoomFiles | null) {
    this.flipped = host.flipped();
    Actor.flipped = this.flipped;
    this.stage = new Stage3D(host, { pitch: { wide: 57, tall: 69 }, fov: 27, half: 4.46, broad: 5.3, height: 1.7, shift: true });
    const { renderer, scene } = this.stage;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.autoUpdate = false;
    scene.background = new Tint('#2a1c12');
    this.place = new Place(renderer, scene, room, host.quality());
    this.plastic = new Plastic(scene, host.quality() ? 0.8 : 0.6);
    this.marks = new MarkSet(scene, this.place);
    this.troupe = {
      actors: this.actors, loose: this.loose, calm: () => host.motion() === 'calm',
      kick: (x, y, z) => this.stage.kick.set(x, y, z),
    };
    this.toys = new Toys({ host, stage: this.stage, scene, scenes: this.scenes, actors: this.actors, heaps: () => this.heaps, touch: () => { this.dirty = true; } });
    renderer.compile(scene, this.stage.camera);
    void document.fonts?.load('600 40px "Rubik Variable"').then(() => { this.place.reprint(); this.dirty = true; host.wake(); }, () => {});
  }

  private get ground(): Ground { return this.size.width >= this.size.height * 0.95 ? 'wide' : 'tall'; }
  private heap() { return remains(this.past, this.ground, this.flipped); }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.scenes.skip(true);
    this.act = null;
    this.settle(pieces, past);
    this.stage.view = this.home();
  }
  private settle(pieces: PieceState[], past: readonly Beat[]) {
    this.past = [...past];
    this.loose.length = 0;
    this.heaps = this.heap();
    const ids = new Set(pieces.map((p) => p.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) this.actors.delete(id);
    for (const p of pieces) {
      let a = this.actors.get(p.id);
      if (!a) this.actors.set(p.id, (a = new Actor(p)));
      if (a.type !== p.type) a.dress(p.type);
      a.rest(p.square);
    }
    this.stage.kick.set(0, 0, 0);
    this.held = null;
    this.toys.settle(this.ground, this.flipped);
    this.dirty = true;
    if (this.marked) this.mark(this.marked);
  }

  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.scenes.skip(true);
    this.act = null;
    const past = [...this.past, beat], hero = this.actors.get(beat.id);
    if (!hero || pace === 'instant') { this.settle(after, past); return; }
    const hand = this.held?.from === beat.from ? this.held.now.clone() : null;
    if (this.held) { this.on(this.held.from)?.rest(); this.held = null; }
    for (const a of this.actors.values()) if (a.open) a.close();
    const s = this.scenes.start(), full = pace === 'full' || pace === 'film', calm = this.troupe.calm(), to = at(beat.to);
    const victim = beat.capture && this.actors.get(beat.capture.id);
    let end: number;
    if (victim) {
      this.past = past;
      const heap = this.heap().at(-1)!;
      this.heaps.push(heap);
      for (const b of heap.bits) b.visible = false;
      end = capture({ s, hero, victim, bits: heap.bits, beat, stage: this.troupe });
      if (full && !calm && !beat.promotion) this.approach(s, at(beat.capture!.square), end, beat.facts.includes('firstQueenFall'));
      if (beat.facts.includes('firstQueenFall')) {
        // For a moment the whole board notices.
        shock(s, end - 120, this.actors.values(), at(beat.capture!.square), [hero, victim], 1.5);
        end += 420;
      }
    } else if (beat.castle && this.actors.has(beat.castle.rookId)) end = castle(s, hero, this.actors.get(beat.castle.rookId)!, beat);
    else if (hand) {
      s.tween(0, 170, (v, u) => { hero.pos.lerpVectors(hand, to, v); hero.pos.y = hand.y * (1 - u * u); hero.lean.x *= 1 - u; hero.lean.z *= 1 - u; }, outCubic);
      end = travelEnd(s, hero);
    } else end = travel(s, 0, hero, at(beat.from), to);
    if (beat.promotion) {
      const own = this.toys.stock(hero.color);
      end = promote(s, end + 60, hero, beat.promotion, own, calm, this.troupe);
    }
    if (beat.check) {
      const king = this.actors.get(beat.color === 'w' ? 'bke8' : 'wke1');
      if (king) end = alarm(s, end - 60, king, beat.facts.includes('doubleCheck') ? at(beat.from) : to);
    }
    const total = Math.max(end, s.end);
    s.call(total + 1, () => this.settle(after, past));
    if (full) s.speed = Math.min(1.4, Math.max(1, end / (beat.promotion ? 4700 : victim ? 2300 : beat.castle || beat.check ? 1500 : 880)));
    if (pace === 'brisk') s.speed = Math.max(1, total / (beat.promotion ? 860 : victim ? 620 : 285));
    this.act = { s, until: end };
    this.dirty = true;
  }

  private approach(s: Scene, square: Vector3, end: number, long: boolean) {
    if (this.astray) return;
    const home = this.home(), near: View = { ...home, target: home.target.clone().lerp(square, 0.5).setY(0.2), distance: home.distance * (long ? 0.6 : 0.74), pitch: home.pitch - (long ? 16 : 9) };
    s.tween(30, 620, (v) => { this.stage.view = mixView(home, near, v); }, inOut);
    s.tween(Math.max(700, end - 250), 640, (v) => { this.stage.view = mixView(near, this.home(), v); }, inOut);
  }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    if (pace === 'instant' || pace === 'brisk') return;
    const s = this.scenes.start(), calm = this.troupe.calm(), actors = [...this.actors.values()];
    arrive(s, actors, calm);
    this.dirty = true;
    if (!calm) {
      const home = this.home(), low: View = { ...home, target: home.target.clone().setY(0.6), pitch: 24, yaw: home.yaw - 34, distance: home.distance * 0.9 };
      this.stage.view = this.safe(low);
      const from = this.stage.view;
      s.tween(0, 2300, (v) => { this.stage.view = mixView(from, this.home(), v); }, inOut);
    }
    s.call(s.end + 1, () => { for (const a of actors) a.rest(); this.stage.view = this.home(); this.dirty = true; });
  }
  /** The app plays no endings; for the contract the winners hop once. */
  end(result: Result, pace: Pace) {
    if (pace === 'instant') return;
    const s = this.scenes.start();
    const side = [...this.actors.values()].filter((a) => a.color === result.winner);
    if (side.length) shock(s, 0, side, new Vector3(), [], 1.4);
  }
  skip() { this.scenes.skip(true); this.stage.kick.set(0, 0, 0); this.stage.view = this.home(); this.dirty = true; }
  busy() { return this.scenes.busy() && !(this.act && !this.act.s.finished && this.act.s.time >= this.act.until); }

  mark(marks: Marks) {
    this.marked = marks;
    this.marks.set(marks);
    if (!this.scenes.busy()) {
      for (const a of this.actors.values()) {
        const alarmed = a.type === 'k' && a.square === marks.check;
        if (alarmed) loosen(a); else if (a.open && a.type === 'k') a.close();
      }
    }
    this.dirty = true;
  }

  drag(to: { from: Square; x: number; y: number } | null) {
    this.dirty = true;
    const old = this.held;
    if (!to) {
      const a = old && this.on(old.from);
      if (a) {
        const p = a.pos.clone(), h = at(a.square), s = this.scenes.start(true);
        s.tween(0, 190, (v, u) => { a.pos.lerpVectors(p, h, v); a.pos.y = p.y * (1 - u * u); }, outCubic);
        s.call(191, () => { a.rest(); if (this.marked) this.mark(this.marked); });
      }
      this.held = null;
      return;
    }
    const p = this.stage.ground(to.x, to.y, 0.25);
    if (!p) return;
    if (old?.from === to.from) { old.aim.copy(p); return; }
    if (this.scenes.busy() && !this.busy()) this.scenes.skip(true);
    if (old) this.on(old.from)?.rest();
    const a = this.on(to.from);
    if (a) this.held = { from: to.from, aim: p, now: a.pos.clone() };
  }
  private on(square: Square) { return [...this.actors.values()].find((a) => a.square === square && a.visible); }

  squareAt(x: number, y: number): Square | null {
    const p = this.stage.ground(x, y);
    if (!p) return null;
    const keep = (v: number) => (Math.abs(v) < 4.2 ? Math.max(-3.999, Math.min(3.999, v)) : v);
    return squareFrom(keep(p.x), keep(p.z));
  }
  project(square: Square) { return this.stage.project(square); }
  poke(x: number, y: number) { return !this.busy() && this.toys.poke(x, y); }
  hover(x: number, y: number) { return this.squareAt(x, y) ? '' : this.toys.under(x, y) ? 'pointer' : 'grab'; }
  gesture(color: Color, gesture: Gesture) {
    const king = this.actors.get(color === 'w' ? 'wke1' : 'bke8');
    if (!king || this.scenes.busy() || this.marked?.check === king.square) return;
    sign(this.scenes.start(true), king, gesture, color === 'w' ? 'b' : 'w');
  }

  // ----- looking around -----
  get astray() { const w = this.want; return Math.abs(w.yaw) > 0.5 || Math.abs(w.pitch) > 0.5 || Math.abs(w.zoom - 1) > 0.01; }
  /** `dx`, `dy` in CSS pixels; `zoom` multiplies the distance. */
  orbit(dx: number, dy: number, zoom = 1) {
    const w = this.want, h = this.stage.home();
    w.yaw -= dx * 0.28;
    w.pitch = clamp(w.pitch + dy * 0.2, 14 - h.pitch, 88 - h.pitch);
    w.zoom = clamp(w.zoom * zoom, 0.34, 1.5);
    this.dirty = true;
  }
  level() { Object.assign(this.want, { yaw: Math.round(this.want.yaw / 360) * 360, pitch: 0, zoom: 1 }); this.look.yaw -= this.want.yaw; this.want.yaw = 0; this.dirty = true; }
  private home(): View {
    const h = this.stage.home(), l = this.look;
    if (!l.yaw && !l.pitch && l.zoom === 1) return h;
    // On a narrow screen the corners need more room than the sides.
    const a = (l.yaw * Math.PI) / 180, corner = this.ground === 'tall' ? Math.abs(Math.sin(a)) + Math.abs(Math.cos(a)) : 1;
    return this.safe({ ...h, yaw: h.yaw + l.yaw, pitch: h.pitch + l.pitch, distance: h.distance * l.zoom * corner, target: h.target.clone().multiplyScalar(Math.max(0, 1 - Math.abs(l.yaw) / 60)) });
  }
  /** The eye stays in the free part of the room: not in the bed, not behind a wall. */
  private safe(v: View): View {
    const yaw = (v.yaw * Math.PI) / 180, p = (v.pitch * Math.PI) / 180, dx = Math.sin(yaw) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(yaw) * Math.cos(p);
    let d = v.distance;
    const free = (k: number) => {
      const x = v.target.x + dx * k, y = v.target.y + dy * k, z = v.target.z + dz * k;
      return x > -30 && x < 34 && z > -26 && z < 40 && y < 54 && !(x > 10.4 && z < 5.5 && y < 17) && !(z < -21 && x < 0 && y < 27) && !(z > 21 && x < 5 && y < 32);
    };
    for (let k = 4; k < d; k += 0.5) if (!free(k)) { d = k - 0.5; break; }
    return d === v.distance ? v : { ...v, distance: d };
  }

  frame(dt: number) {
    if (this.flipped !== this.host.flipped()) {
      this.flipped = this.host.flipped();
      Actor.flipped = this.flipped;
      if (!this.scenes.busy()) { for (const a of this.actors.values()) a.rest(); this.heaps = this.heap(); this.toys.settle(this.ground, this.flipped); }
      this.stage.view = this.home();
      if (this.marked) this.mark(this.marked);
      this.dirty = true;
    }
    const active = this.scenes.active();
    this.scenes.update(dt);
    const { kick } = this.stage;
    if (kick.lengthSq() > 1e-7) kick.multiplyScalar(-Math.exp(-dt / 55)); else kick.set(0, 0, 0);
    let moving = false;
    const l = this.look, w = this.want, k = 1 - Math.exp(-dt / 70);
    if (Math.abs(w.yaw - l.yaw) + Math.abs(w.pitch - l.pitch) + Math.abs(w.zoom - l.zoom) * 40 > 0.05) {
      l.yaw += (w.yaw - l.yaw) * k; l.pitch += (w.pitch - l.pitch) * k; l.zoom += (w.zoom - l.zoom) * k;
      moving = true;
      this.stage.view = this.home();
    } else if (l.yaw !== w.yaw || l.pitch !== w.pitch || l.zoom !== w.zoom) { Object.assign(l, w); this.stage.view = this.home(); this.dirty = true; }
    if (this.held) {
      const a = this.on(this.held.from), { aim, now } = this.held;
      if (a) {
        const e = 1 - Math.exp(-dt / 38), vx = aim.x - now.x, vz = aim.z - now.z;
        now.x += vx * e; now.z += vz * e; now.y += (0.34 - now.y) * e;
        a.pos.copy(now);
        a.lean.x = clamp(-vx * 0.8, -0.5, 0.5); a.lean.z = clamp(-vz * 0.8, -0.5, 0.5);
        moving ||= Math.hypot(vx, vz) > 0.003 || Math.abs(now.y - 0.34) > 0.003;
      }
    }
    // Something else may have woken it early (a mouse is enough): only the time that really went by counts.
    const away = Math.min(this.slept, performance.now() - this.since), strolls = this.toys.tick(dt, away, !this.scenes.active() && !this.held);
    if (strolls) this.dirty = true;
    if (active || moving || this.dirty) {
      this.odd = this.dirty ? 0 : this.odd + 1;
      this.stage.renderer.shadowMap.needsUpdate = this.odd % 2 === 0;
      this.dirty = false;
      this.draw();
    }
    this.slept = this.scenes.active() || moving || strolls || this.dirty || kick.lengthSq() > 0 ? 0 : this.toys.next();
    this.since = performance.now();
    return this.slept;
  }
  private draw() {
    const { plastic } = this, feet: { x: number; z: number; r: number; near: number }[] = [];
    plastic.begin();
    for (const a of this.actors.values()) {
      a.draw(plastic);
      if (!a.visible) continue;
      const on = a.open ? a.joints.filter((j) => j.on).length / a.joints.length : 1;
      feet.push({ x: a.pos.x, z: a.pos.z, r: (a.parts[0]!.a / 2) * U, near: on * Math.max(0, 1 - a.pos.y * 1.6) });
    }
    for (const h of this.heaps) for (const b of h.bits) plastic.bit(b);
    for (const b of this.loose) plastic.bit(b);
    this.toys.draw(plastic);
    plastic.finish();
    this.place.touch(feet);
    this.stage.render();
  }
  resize(width: number, height: number, dpr: number) {
    const before = this.ground;
    this.size = { width, height, dpr };
    this.place.ease(this.host.quality());
    // On a large screen a weak device draws a little coarser rather than slower.
    const weak = this.host.quality() === 0 && width * height > 1.4e6;
    this.stage.resize(width, height, dpr);
    if (weak) { this.stage.renderer.setPixelRatio(0.8); this.stage.renderer.setSize(width, height, false); }
    this.stage.view = this.home();
    if (before !== this.ground || !this.dirty) { this.heaps = this.heap(); this.toys.settle(this.ground, this.flipped); }
    this.dirty = true;
  }
  async poster() {
    this.skip();
    const { stage } = this, { width, height, dpr } = this.size, view = stage.view;
    stage.framing.shift = false;
    stage.camera.clearViewOffset();
    stage.resize(1200, 1500, 1);
    stage.renderer.setPixelRatio(1);
    stage.renderer.setSize(1200, 1500, false);
    stage.view = { ...view, target: new Vector3(0, 0.4, 0), yaw: 24, pitch: 36, distance: 25, fov: 27, roll: 0 };
    stage.renderer.shadowMap.needsUpdate = true;
    this.draw();
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 1500;
    c.getContext('2d')!.drawImage(stage.renderer.domElement, 0, 0, 1200, 1500);
    stage.framing.shift = true;
    this.resize(width, height, dpr);
    return c;
  }
  dispose() { this.toys.dispose(); this.place.dispose(); this.stage.dispose(); }
}
/** Set down by hand: only the click is left. */
const travelEnd = (s: Scene, a: Actor) => { s.call(171, () => { a.lean.x = a.lean.z = 0; a.pos.y = 0; }); return click(s, 172, a, 1); };
