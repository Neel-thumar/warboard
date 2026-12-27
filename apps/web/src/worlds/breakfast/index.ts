import '@fontsource/grand-hotel/latin-400.css';
/** The Breakfast War. 05:40, a sleeping kitchen, and a disagreement about who serves breakfast. */
import { Color as Tint, type BufferGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { Beat, Color, Gesture, PieceState, Result, Square } from '@chess/core';
import { Stage3D, at, mixView, squareFrom } from '../kit/stage3d';
import { Scenes, inOut, linear, outCubic, type Scene } from '../kit/timeline';
import type { Host, Marks, Pace, World, WorldModule } from '../types';
import { Actor, FOOT, TALL, makeProps, tip, type Props } from './actors';
import { Acts, type Troupe } from './acts';
import { clearView, fit, type Post, type Shot } from './camera';
import { Cat, RISE } from './cat';
import { capture } from './fights';
import { finale } from './finale';
import { hatch } from './hatch';
import * as moments from './moments';
import { weld } from './geo';
import { Hud, Promotion } from './Hud';
import { Life, secrets } from './life';
import { MarkSet } from './marks';
import { Sound } from './sound';
import { still } from './poster';
import { loadModels } from './shapes';
import { Place } from './place';
import { WORD, caption, character, epilogue, narrate, opening } from './story';
import { makeSurfaces } from './surface';
import { drawBits, isTrace, settle as rest, traceOf, tracesOf, variantOf, type Bit, type Trace } from './traces';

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
  private readonly cat: Cat;
  private traces: Trace[] = [];
  /** The ending waits here until the last move has finished. */
  private pending: { result: Result; pace: Pace } | null = null;
  private over = false;
  private result: Result | null = null;
  private marked: Marks | null = null;
  private size = { width: 1, height: 1, dpr: 1 };
  private clock = 0;
  private past: Beat[] = [];
  private dirty = true;
  private beat = 0;
  private flipped = false;
  private slept = 0;
  private readonly life: Life;
  private readonly sound: Sound;
  private held: { from: Square; aim: Vector3; now: Vector3 } | null = null;

  constructor(private readonly host: Host) {
    this.stage = new Stage3D(host, { pitch: { wide: 42, tall: 56 }, fov: 30, half: 4.12, height: 1.25, scenery: { wide: 2.5, tall: 0 } });
    // On a phone the interface covers what is behind the table; the table moves down as far as it can, for the kitchen's sake.
    const home = this.stage.home.bind(this.stage);
    this.stage.home = () => {
      const view = home(), { width, height } = this.stage, { top, bottom } = host.insets(), sign = view.yaw ? -1 : 1;
      if (width >= height * 0.8 || top + bottom < 40) return view;
      this.stage.aim(view);
      const edge = new Vector3(0, 0, 4.75 * sign).project(this.stage.camera).y, low = 1 - ((height - bottom - 8) / height) * 2;
      const spare = Math.min(0.3, Math.max(0, edge - low));
      // Down in the picture = the camera looks further away.
      view.target.z -= (spare * Math.tan((view.fov * Math.PI) / 360) * view.distance * sign) / Math.sin((view.pitch * Math.PI) / 180);
      return view;
    };
    this.stage.renderer.toneMappingExposure = 1.05;
    this.stage.renderer.shadowMap.autoUpdate = false;
    this.stage.renderer.debug.checkShaderErrors = import.meta.env.DEV && location.search.includes('shaders');
    this.stage.scene.background = new Tint('#05070c');
    const surfaces = makeSurfaces();
    this.place = new Place(this.stage.renderer, this.stage.scene, surfaces, host.quality());
    const models = loadModels();
    this.props = makeProps(this.stage.scene, models, surfaces);
    this.cat = new Cat(this.place.set, models.forms, surfaces.fur);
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
      frame: (seen, not, shot) => this.view(seen, not, shot),
      front: (seen, pitch, fill, least) => { const h = this.stage.home(); return fit(this.stage, host.insets(), { ...h, pitch }, seen, fill, least); },
      cue: (name, strength, x) => this.sound?.cue(name, strength ?? 1, x ?? 0),
    };
    this.acts = new Acts(troupe);
    this.sound = new Sound(host);
    this.life = new Life(host, this.acts, this.cat);
    // Everything that may ever appear is compiled now, not in the middle of a scene.
    this.stage.renderer.compile(this.stage.scene, this.stage.camera);
  }

  show(pieces: PieceState[], past: readonly Beat[]) {
    this.filmed = 'wide';
    this.pending = null;
    this.scenes.skip(true);
    this.settle(pieces, past);
    this.stage.view = this.stage.home();
  }

  private settle(pieces: PieceState[], past: readonly Beat[]) {
    this.past = [...past];
    this.loose.length = 0;
    this.traces = tracesOf(past);
    this.over = false;
    this.result = null;
    const taken = new Map<string, number>();
    for (const b of past) if (b.capture) taken.set(b.id, (taken.get(b.id) ?? 0) + 1);
    const ids = new Set(pieces.map((p) => p.id));
    for (const id of [...this.actors.keys()]) if (!ids.has(id)) this.actors.delete(id);
    for (const p of pieces) {
      let a = this.actors.get(p.id);
      if (!a) this.actors.set(p.id, (a = new Actor(p)));
      if (a.type !== p.type) a.dress(p.type);
      a.rest(p.square);
      a.medal = (taken.get(p.id) ?? 0) >= 3 ? 1 : 0;
    }
    this.stage.kick.set(0, 0, 0);
    this.place.cloth.ruckHeight.value = 0;
    // The kitchen brightens as the board empties.
    this.place.light = 1;
    this.place.swing.set(0, 0);
    this.place.dawn = dawnAt(pieces.length);
    this.place.relight();
    this.cat.rest(pieces.length);
    this.life.settle(pieces.length, this.actors);
    this.held = null;
    this.dirty = true;
    if (this.marked) this.mark(this.marked);
  }

  /** The running move and when its deed is done. */
  private act: { s: Scene; until: number } | null = null;

  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.scenes.skip(true);
    this.act = null;
    const past = [...this.past, beat];
    const hero = this.actors.get(beat.id);
    if (!hero || pace === 'instant') { this.settle(after, past); return; }
    // Moved by hand: it is already nearly there and only has to be set down.
    const hand = this.held?.from === beat.from ? this.held.now.clone() : null;
    if (this.held) { this.on(this.held.from)?.rest(); this.held = null; }
    const s = this.scenes.start(), { acts } = this;
    const victim = beat.capture && this.actors.get(beat.capture.id);
    const full = pace === 'full' || pace === 'film';
    let trace: Trace | null = null;
    if (isTrace(beat)) {
      trace = traceOf(past, past.length - 1);
      for (const b of trace.bits) b.node.visible = false;
      this.traces.push(trace);
    }
    let end: number;
    const to = at(beat.to);
    acts.duel = null;
    if (victim) end = capture({ a: acts, s, beat, hero, victim, trace: trace!, variant: variantOf(past, past.length - 1) });
    else if (beat.castle && this.actors.has(beat.castle.rookId)) end = moments.castle(acts, s, 0, hero, this.actors.get(beat.castle.rookId)!, beat);
    else if (hand) {
      s.tween(0, 170, (v, u) => { hero.root.position.lerpVectors(hand, to, v); hero.root.position.y = hand.y * (1 - u * u); }, outCubic);
      acts.step(s, 165, hero, 0.8);
      acts.rattle(s, 165, to, hero.type === 'r' ? 0.9 : 0.3, [hero]);
      end = 200;
    } else end = acts.travel(s, 0, hero, at(beat.from), to) + 60;
    if (victim && pace === 'full' && !beat.promotion && this.host.motion() === 'full') {
      if (beat.facts.includes('firstQueenFall') && acts.duel) this.mourn(s, hero, victim, end);
      else this.approach(s, at(beat.capture!.square), at(beat.from), beat.piece === 'r', end);
    }
    if (pace === 'film' && this.filmed !== 'wide') this.film(s, beat, hero, victim || null, end);
    if (beat.promotion) end = hatch(acts, s, end, hero, beat, trace!, pace === 'full' || pace === 'film' ? pace : null);
    // What the table makes of it. Only one thing at a time, the largest.
    const foe = beat.color === 'w' ? 'b' : 'w', king = this.actors.get(foe === 'w' ? 'wke1' : 'bke8');
    if (full && !beat.end) {
      const place = at(beat.capture?.square ?? beat.to);
      if (beat.check && king) {
        const by = [to];
        // The other one is whoever has just been uncovered: it stands on the line the mover came from.
        if (beat.facts.includes('doubleCheck')) by.unshift(at(beat.from));
        end = moments.check(acts, s, end - 60, king, by);
        moments.lean(s, end - 860, hero, king.root.position);
      }
      if (beat.facts.includes('firstQueenFall')) end = moments.silence(acts, s, end, place, hero);
      else if (beat.capture && hero.medal === 0 && beat.hero.taken.length === 3) end = moments.medal(acts, s, end, hero);
      else if (beat.facts.includes('firstBlood')) end = moments.firstBlood(acts, s, end, place, hero);
      else if (beat.facts.includes('kingAlone') && king) end = moments.alone(acts, s, end, this.actors.get(after.filter((p) => p.color === 'w').length === 1 ? 'wke1' : 'bke8') ?? king);
      else if (beat.facts.includes('threshold') && !beat.capture) end = moments.stirring(acts, s, end, hero);
    }
    this.tidy(s, beat.capture || beat.promotion ? Math.max(600, end - 700) : end, past, pace !== 'brisk');
    if (beat.capture) {
      const d0 = this.place.dawn, d1 = dawnAt(after.length), t0 = Math.max(300, end - 600);
      if (d1 !== d0) s.tween(t0, 600, (v) => { this.place.dawn = d0 + (d1 - d0) * v; this.place.relight(); });
      this.cat.go(s, t0, 600, Cat.at(after.length));
    }
    const f = this.flipped ? -1 : 1;
    this.cat.watch(s, 60, 300, to.x * f, to.z * f);
    const total = Math.max(end, s.end);
    s.call(total + 1, () => this.settle(after, past));
    if (full) {
      const big = beat.promotion || ['firstBlood', 'firstQueenFall', 'veteran', 'kingAlone'].some((f) => beat.facts.includes(f as Beat['facts'][number]));
      const room = big ? 4900 : victim ? 2550 : beat.castle || beat.check ? 1500 : 880;
      s.speed = Math.min(beat.promotion && victim ? 1.5 : 1.35, Math.max(1, end / room));
    }
    if (pace === 'brisk') s.speed = Math.max(1, total / (beat.promotion ? 860 : victim ? 620 : 285));
    // What comes after the deed (wobbling, bowing, sweeping) nobody has to wait for; the next move may cut it short.
    this.act = { s, until: end };
    this.life.stir();
    this.sound.mood(beat.tension, this.place.dawn, !!beat.check, past.length);
    this.dirty = true;
  }

  private post(a: Actor, p = a.root.position, extra = 0): Post { return { at: p.clone().setY(0), tall: TALL[a.type] + extra, wide: a.type === 'r' ? 0.42 : a.type === 'q' || a.type === 'n' ? 0.4 : FOOT[a.type] }; }
  /** From where can all of `seen` be seen? Everybody else on the table may be in the way. */
  private view(seen: Post[], not: Actor[], shot?: Shot) {
    const others = [...this.actors.values()].filter((a) => a.visible && !not.includes(a)).map((a) => this.post(a));
    return clearView(this.stage, this.host.insets(), this.stage.home(), seen, others, shot);
  }
  /** A queen does not fall every day: come much nearer, to a side where nobody is in the way, and stay for the silence. */
  private mourn(s: Scene, hero: Actor, victim: Actor, end: number) {
    const { near, target } = this.acts.duel!, home = this.stage.home();
    const close = this.view([this.post(victim, target), this.post(hero, near, 0.12)], [hero, victim], { round: 54, pitch: 30, steep: 52 });
    const v0 = { ...this.stage.view, target: this.stage.view.target.clone() };
    s.tween(20, 560, (v) => { this.stage.view = mixView(v0, close, v); }, inOut);
    s.tween(end + 1250, 620, (v) => { this.stage.view = mixView(close, home, v); }, inOut);
  }
  /** In the film the camera is already there when it happens, and comes a hand's breadth closer. */
  private film(s: Scene, beat: Beat, hero: Actor, victim: Actor | null, end: number) {
    const from = at(beat.from), to = at(beat.to), not = [hero], seen: Post[] = [];
    if (victim && this.acts.duel) {
      seen.push(this.post(victim, this.acts.duel.target), this.post(hero, this.acts.duel.near, 0.12));
      not.push(victim);
    } else {
      seen.push(this.post(hero, to, 0.1));
      // Where it comes from belongs to the story when it is not too far away.
      if (from.distanceTo(to) < 3.2) seen.push(this.post(hero, from));
      const rook = beat.castle && this.actors.get(beat.castle.rookId);
      if (rook) { seen.push(this.post(rook, at(beat.castle!.to))); not.push(rook); }
    }
    const king = beat.check && this.actors.get(beat.color === 'w' ? 'bke8' : 'wke1');
    // Far round the table if need be: a cut may do what a moving camera may not.
    // Two in a fight want air for the pieces that fly; a mere move may fill the picture.
    const tall = this.stage.width < this.stage.height;
    const shot: Shot = { round: 110, steep: 55, ...(!victim && !tall && { fill: { w: 0.6, h: 0.82 } }) };
    let { hidden, ...near } = this.view(seen, not, shot);
    // Whoever is in check belongs in the picture too, unless he would stand in front of the rest.
    if (king && king.root.position.distanceTo(to) < 2.5) {
      const { hidden: h, ...wide } = this.view([...(victim ? seen : seen.slice(0, 1)), this.post(king)], [...not, king], shot);
      if (h < Math.max(0.12, hidden + 0.05)) near = wide;
    }
    this.stage.view = near;
    if (this.host.motion() === 'full') s.tween(0, Math.max(1200, end), (_, u) => { this.stage.view = { ...near, distance: near.distance * (1 - 0.05 * u) }; }, linear);
  }
  private filmed: 'wide' | 'close' | 'follow' | 'last' = 'wide';

  /** The camera leans in for a fight and is back before the next move can begin. */
  private approach(s: Scene, square: Vector3, from: Vector3, far: boolean, end: number) {
    const home = this.stage.home();
    // A toaster shoots across the table: both ends of that belong in the picture.
    const d = far ? square.distanceTo(from) : 0, where = far ? square.clone().lerp(from, 0.45) : square;
    const near = { ...home, target: home.target.clone().lerp(where, 0.62).setY(0.25), distance: home.distance * Math.min(0.95, 0.62 + 0.045 * Math.max(0, d - 1.5)), pitch: home.pitch - 9 };
    s.tween(40, 620, (v) => { this.stage.view = mixView(home, near, v); });
    s.tween(Math.max(700, end - 330), 520, (v) => { this.stage.view = mixView(near, this.stage.home(), v); });
  }

  /** Old remains are swept to the edge of the table while everybody looks at the new ones. */
  private tidy(s: Scene, t: number, past: readonly Beat[], brush: boolean) {
    const now = tracesOf(past);
    let first: Vector3 | null = null, last: Vector3 | null = null;
    for (const [i, trace] of this.traces.entries()) {
      if (trace.swept || !now[i]?.swept) continue;
      for (const b of trace.bits) {
        const p = b.node.position.clone(), away = b.away;
        if (away && !b.wet && away.key === b.key) {
          first ??= p.clone(); last = away.pos;
          s.tween(t + b.luck * 90, 460, (v) => { b.node.position.lerpVectors(p, away.pos, v); b.node.position.y = p.y + (away.pos.y - p.y) * v + 0.02 * Math.sin(v * 20); b.node.scale.lerpVectors(b.scale, away.scale, v); });
        } else if (!b.wet) s.tween(t + b.luck * 90, 260, (v) => b.node.scale.copy(b.scale).multiplyScalar(Math.max(0.001, 1 - v)));
        s.call(t + 600, () => rest(b, true));
      }
    }
    if (!first || !last || !brush) return;
    const tool = this.acts.bit('brush'), a = first, z = last;
    this.acts.cue(s, t, 'brush', 0.6, a.x);
    s.tween(t - 80, 640, (_, u) => {
      tool.node.visible = u > 0 && u < 1;
      tool.node.position.lerpVectors(a, z, Math.min(1, u * 1.12));
      tool.node.position.y = 0.04 + 0.5 * Math.max(0, u - 0.86) * 4;
      tool.node.position.x += Math.sin(u * 26) * 0.13;
      tool.node.rotation.set(0.2, 0.35 + Math.sin(u * 26) * 0.35, 0);
      tool.node.scale.setScalar(Math.min(1, u * 8, (1 - u) * 8));
    }, linear);
  }

  arrive(pace: Pace) {
    this.scenes.skip(true);
    if (pace === 'instant' || pace === 'brisk') return;
    const s = this.scenes.start();
    const home = new Map([...this.actors.values()].map((a) => [a, a.square] as const));
    this.acts.arrive(s, home);
    // Somebody has been watching the brawl from behind the table. When the lamp comes on, nobody has.
    const calm = this.host.motion() === 'calm', { cat } = this;
    Object.assign(cat.pose, { x: 1.55, y: 0.5, yaw: -0.12, nod: 0.12, tilt: 0.1, open: 0.86, pupil: 0.62, lookX: -0.12, lookY: -0.12, tail: 0 });
    cat.glow = 1;
    cat.update();
    cat.blink(s, 620, false);
    cat.go(s, calm ? 300 : 1450, calm ? 700 : 260, { y: RISE.away });
    s.call(s.end + 1, () => {
      cat.rest(home.size);
      for (const [a, square] of home) a.rest(square);
      this.stage.view = this.stage.home();
      this.place.swing.set(0, 0);
      this.place.light = 1;
      this.place.relight();
    });
  }
  end(result: Result, pace: Pace) {
    this.pending = { result, pace };
    // Resigning, agreeing or running out of time does not wait politely for whatever is still being played.
    if (this.act && ['resign', 'agreement', 'timeout'].includes(result.reason)) this.act.s.speed = Math.max(3, this.act.s.speed);
    this.host.wake();
    if (!this.acting()) this.finish();
  }
  private finish() {
    if (!this.pending) return;
    const { result, pace } = this.pending;
    this.pending = null;
    this.act = null;
    this.over = true;
    this.result = result;
    this.scenes.skip(true);
    this.dirty = true;
    const s = this.scenes.start();
    finale({ a: this.acts, s, cat: this.cat, past: this.past, close: pace === 'full' || pace === 'film', film: pace === 'film' }, result);
    if (pace === 'instant') this.scenes.skip(true);
    else s.speed = Math.max(1, s.end / (pace === 'brisk' ? 3900 : 8900));
  }
  skip() {
    this.scenes.skip(true);
    if (this.pending) { this.finish(); this.scenes.skip(true); this.stage.view = this.stage.home(); }
    this.dirty = true;
  }
  busy() { return !!this.pending || this.acting(); }
  private acting() {
    return this.scenes.busy() && !(this.act && !this.act.s.finished && this.act.s.time >= this.act.until);
  }

  mark(marks: Marks) {
    this.marked = marks;
    // On a square with remains the sugar would be one white lump among many: they are pushed aside, and it gets a dish.
    const messy = new Set(marks.targets.filter((t) => !t.capture && this.traces.some((o) => o.bits.some((b) => b.node.visible && this.lies(b, t.square)))).map((t) => t.square));
    this.aside = messy;
    this.marks.set(marks, messy);
    this.dirty = true;
  }
  private aside = new Set<Square>();
  private lies(b: Bit, square: Square) { const c = at(square); return Math.abs(b.node.position.x - c.x) < 0.56 && Math.abs(b.node.position.z - c.z) < 0.56; }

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
      // Whatever is still wobbling from the last move has to stand before somebody is picked up.
      if (this.scenes.busy() && !this.busy()) this.scenes.skip(true);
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

  poke(x: number, y: number) { return !this.busy() && !this.scenes.busy() && this.life.poke(x, y); }
  hover(x: number, y: number) { return this.squareAt(x, y) ? '' : this.life.under(x, y) ? 'pointer' : ''; }
  gesture(color: Color, gesture: Gesture) { if (!this.scenes.busy() && !this.over) this.life.gesture(color, gesture); }

  frame(dt: number) {
    // The app passes a short dt after a rest; the rest itself is ours to count.
    this.life.tick(dt + this.slept, !this.scenes.active() && !this.held);
    this.sound?.tick();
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
    if (this.pending && !this.acting()) this.finish();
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
      // In motion a shadow may be one frame late; that is half the work of the whole picture.
      this.beat = this.dirty ? 0 : this.beat + 1;
      this.stage.renderer.shadowMap.needsUpdate = this.beat % 2 === 0;
      this.dirty = false;
      this.clock += dt;
      this.cat.sway(this.clock);
      this.draw();
    }
    const resting = !(this.scenes.active() || moving || this.dirty);
    // Music is written a little ahead, so with sound on it may not sleep long.
    this.slept = resting ? Math.max(20, Math.min(this.life.next(), this.sound?.playing ? 200 : 60000)) : 0;
    return this.slept;
  }

  private draw() {
    const { props, stage } = this;
    props.begin();
    props.detail(stage.view.distance < stage.home().distance * 0.62);
    let hot = 0;
    // The jam belongs to the king, not to the square: when he is gone, so is the reason for it.
    const king = this.marked?.check && this.actors.get(this.marked.check === this.actors.get('wke1')?.square ? 'wke1' : 'bke8');
    this.marks.ring(!!king && king.visible && king.root.position.distanceTo(at(this.marked!.check!)) < 0.62);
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
    const { aside } = this;
    for (const t of this.traces) drawBits(aside.size ? t.bits.filter((b) => b.wet || ![...aside].some((q) => this.lies(b, q))) : t.bits, props);
    drawBits(this.loose, props);
    props.finish();
    this.place.cloth.update();
    stage.aim();
    this.place.backdrop(stage.camera, stage.view);
    stage.render();
  }

  resize(width: number, height: number, dpr: number) {
    // The interface may have changed the free area; a running shot simply continues from home.
    this.size = { width, height, dpr };
    this.stage.resize(width, height, dpr);
    this.place.resize(width, height);
    this.dirty = true;
  }
  shot(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }) {
    this.dirty = true;
    this.filmed = shot.kind;
    if (shot.kind === 'wide' || !shot.squares.length) { this.stage.view = this.stage.home(); return; }
    // `play` finds the exact place once it knows how the scene goes; this is for the moment before.
    const who = shot.squares.flatMap((q) => this.on(q) ?? []);
    const seen = shot.squares.map((q): Post => { const a = this.on(q); return a ? this.post(a) : { at: at(q), tall: 1, wide: 0.4 }; });
    const { hidden: _, ...view } = this.view(seen, who, { round: 110, steep: 55 });
    this.stage.view = view;
  }
  async poster() {
    this.skip();
    const { stage, place, props, cat } = this, { width, height, dpr } = this.size;
    const pieces: PieceState[] = [...this.actors.values()].map((a) => ({ id: a.id, type: a.type, color: a.side, square: a.square }));
    const medals = new Set([...this.actors.values()].filter((a) => a.medal).map((a) => a.id));
    const set = still(pieces, this.past, this.result, medals);
    const pose = { ...cat.pose }, paw = cat.paw.out, dawn = place.dawn, light = place.light, home = place.set.rotation.y;
    // A portrait is taken in good light, but at the hour at which it happened.
    place.flip(false);
    place.light = 1;
    place.dawn = this.result && !this.result.winner ? 1 : Math.max(0.42, dawn);
    place.relight();
    Object.assign(cat.pose, { x: 1.15, y: 0.95, yaw: -0.12, nod: 0.06, tilt: 0.07, open: 0.86, lookX: 0, lookY: 0, tail: 1 });
    cat.paw.out = 0;
    cat.update();
    this.marks.set({ selected: null, targets: [], last: null, check: null, focus: null });
    stage.resize(1200, 1500, 1);
    stage.renderer.setPixelRatio(1);
    stage.renderer.setSize(1200, 1500, false);
    place.resize(1200, 1500);
    stage.view = set.view;
    props.begin();
    props.detail(true);
    for (const w of this.wires) w.visible = false;
    for (const a of set.actors) a.draw(props);
    drawBits(set.bits, props);
    props.finish();
    stage.renderer.shadowMap.needsUpdate = true;
    stage.aim();
    place.backdrop(stage.camera, stage.view);
    stage.render();
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1500;
    const g = c.getContext('2d')!;
    g.drawImage(stage.renderer.domElement, 0, 0, 1200, 1500);
    const shade = g.createRadialGradient(600, 780, 520, 600, 780, 1050);
    shade.addColorStop(0, 'rgba(8,8,16,0)');
    shade.addColorStop(1, 'rgba(8,8,16,.6)');
    g.fillStyle = shade;
    g.fillRect(0, 0, 1200, 1500);
    // And the table is as it was, before anybody could see.
    Object.assign(cat.pose, pose);
    cat.paw.out = paw;
    cat.update();
    place.dawn = dawn;
    place.light = light;
    place.flip(home !== 0);
    if (this.marked) this.marks.set(this.marked);
    this.resize(width, height, dpr);
    this.beat = 0;
    this.draw();
    return c;
  }
  dispose() {
    this.sound.dispose();
    this.place.dispose();
    this.stage.dispose();
    this.shade.remove();
  }
}

/** The kitchen brightens as the board empties: night at 26 pieces, morning at 7. */
const dawnAt = (left: number) => Math.min(1, Math.max(0, (26 - left) / 19));
export default {
  id: 'breakfast',
  title: 'The Breakfast War',
  sides: { w: 'the China', b: 'the Iron' },
  character, narrate, opening, epilogue,
  caption,
  pieceWord: WORD,
  create: (host) => new Breakfast(host),
  Hud,
  Promotion,
  skin: 'world-breakfast',
  secrets,
} satisfies WorldModule;
