/** The cellar by itself, and what answers when it is touched. */
import type { Beat, Color, Gesture, PieceState } from '@chess/core';
import type { Actor } from '../kit/flat';
import { inOut, linear, outBack, outCubic, ring as wobble, rng, thereAndBack } from '../kit/timeline';
import type { Pace } from '../types';
import { Cellar, JARS, KINDS } from './cellar';
import { CHALK, GRUMBLE, SIGIL, chalk, put, ring, star, type G, type Line } from './chalk';
import { forget, shaken } from './lore';
import { SIDE } from './pieces';
import { Sound } from './sound';
import { THING } from './things';

export abstract class Life extends Cellar {
  protected readonly sound = new Sound(this.host);
  private readonly chance = rng('idle');
  private wait = 6000;
  private lastWait = 16;
  /** ms in which nobody has done anything. */
  private quiet = 0;
  private visited = 0;
  private nudged = false;
  private counts = new Map<string, number>();
  private choir: number[] = [];

  private count(key: string) { const n = (this.counts.get(key) ?? 0) + 1; this.counts.set(key, n); return n; }
  protected begin() {
    forget();
    this.counts.clear(); this.choir = []; this.visited = this.quiet = 0;
    this.flame = [1, 1, 1, 1]; this.marked = this.written = -1; this.page = 0; this.chalkMarks = [];
  }
  play(beat: Beat, after: PieceState[], pace: Pace) {
    this.nudge();
    if (!this.busy()) this.scenes.skip(true);
    if (beat.capture && this.marked >= 0) {
      if (beat.capture.type !== 'q') { shaken(beat, JARS[this.marked]!); if (pace !== 'instant') this.host.found('jar'); }
      this.marked = -1;
    }
    super.play(beat, after, pace);
  }
  arrive(pace: Pace) { this.begin(); super.arrive(pace); }
  private nudge() { this.quiet = 0; this.nudged = true; }

  // ------------------------------------------------------------------ by itself
  protected life(dt: number): number {
    // The runner sleeps through the wait it was given and then says 16; somebody who wakes it earlier has nudged.
    const passed = dt === 16 && !this.nudged ? Math.max(16, this.lastWait) : dt;
    this.nudged = false;
    if (this.busy()) { this.lastWait = 16; this.quiet = 0; return Infinity; }
    this.quiet += passed; this.wait -= passed;
    if (this.wait <= 0) { this.wait = 5200 + this.chance() * 6000; this.idle(); return (this.lastWait = 0); }
    return (this.lastWait = Math.max(20, this.wait));
  }
  private idle() {
    const { folk } = this, one = <T>(l: T[]) => l[Math.floor(this.chance() * l.length)], s = this.scenes.start(true), calm = this.calm;
    if (!this.result && this.quiet > 62_000 && this.visited < (calm ? 1 : 2)) { this.quiet = 0; return this.visited++ ? this.mouse(s) : this.broom(s); }
    const what = this.chance(), f = one(folk);
    if (f && what < 0.4) {
      const p = this.pose(f.ply);
      s.tween(0, 220, (v) => { p.shut = v; }, thereAndBack);
      if (!calm) { s.tween(500, 260, (v) => { p.dx = -v; }); s.tween(1300, 420, (v) => { p.dx = -1 + v * 2; }); s.tween(2300, 260, (v) => { p.dx = 1 - v; }); }
      return;
    }
    if (what < 0.6 || calm) {
      const a = one([...this.actors.values()].filter((o) => o.type === 'p' || o.type === 'n'));
      if (a) { a.own.wink = 1; s.call(150, () => { delete a.own.wink; }); }
      return;
    }
    const b = this.bird;
    if (what < 0.82) {
      if (this.chance() < 0.5) { s.tween(0, 260, (v) => { b.shutL = b.shutR = v; }, thereAndBack); return; }
      s.call(0, () => { b.own = true; });
      const dx = b.dx, dy = b.dy, to = this.chance() < 0.5 ? -1 : 1;
      s.tween(0, 320, (v) => { b.dx = dx + (to - dx) * v; b.dy = dy * (1 - v); });
      s.tween(1500, 320, (v) => { b.dx = to + (dx - to) * v; b.dy = dy * v; });
      s.call(1830, () => { b.own = false; });
      return;
    }
    const i = Math.floor(this.chance() * 4);
    s.tween(0, 900, (_, u) => { this.draught[i] = u >= 1 ? 0 : wobble(2, 2.4)(u) * 1.6; }, linear);
  }
  private broom(s: ReturnType<Cellar['scenes']['start']>) {
    const calm = this.calm;
    this.sweep = { x: calm ? 0.5 : 0, bend: 0, alpha: calm ? 0 : 1 };
    this.host.found('broom'); this.host.say('Nobody told the broom to do that. It has started anyway.');
    // With less motion it only stands there, where it did not stand before.
    if (calm) { s.tween(0, 900, (v) => { if (this.sweep) this.sweep.alpha = v; }, linear); s.tween(5300, 900, (v) => { if (this.sweep) this.sweep.alpha = 1 - v; }, linear); }
    else s.tween(0, 6200, (_, u) => { if (this.sweep) { this.sweep.x = -0.06 + u * 0.98 + Math.sin(u * 44) * 0.02; this.sweep.bend = Math.sin(u * 44); } }, linear);
    if (!calm) for (let t = 200; t < 6000; t += 440) s.effect(t, () => this.sound.leaf());
    s.call(6250, () => { this.sweep = null; });
  }
  private mouse(s: ReturnType<Cellar['scenes']['start']>) {
    this.guest = { x: 0, step: 0 };
    s.tween(0, 900, (_, u) => { if (this.guest) this.guest = { x: u * 0.42, step: Math.sin(u * 60) }; }, linear);
    s.tween(1900, 1000, (_, u) => { if (this.guest) this.guest = { x: 0.42 + u * 0.58, step: Math.sin(u * 66) }; }, linear);
    s.call(2920, () => { this.guest = null; });
  }

  // ------------------------------------------------------------------ pieces
  protected touchPiece(a: Actor): boolean {
    this.nudge();
    if (this.scenes.active()) this.scenes.skip(true);
    const s = this.scenes.start(true), n = this.count(a.id), { cell } = this.place;
    if (this.calm) { a.own.wink = 1; s.call(300, () => { delete a.own.wink; }); this.sound.tap(0.3, 0.15); return true; }
    const shake = (by: number, dur = 420) => s.tween(0, dur, (_, u) => { a.lean = u >= 1 ? 0 : by * wobble(3, 3)(u); }, linear);
    if (n % 3 === 0 && a.type !== 'q') {
      // A hiccup: for a moment something sticks out that does not belong to it.
      const kind = Math.floor(this.chance() * (KINDS.length - 1));
      s.call(0, () => { a.own.kind = kind; a.own.turn = 0; a.own.first = 0; });
      s.tween(1, 170, (v) => { a.own.first = v; }, outBack(2.4));
      s.tween(1, 300, (_, u) => { a.lift = 0.3 * Math.sin(Math.PI * u); }, linear);
      s.tween(980, 150, (v) => { a.own.first = 1 - v; }, inOut);
      s.call(1140, () => { delete a.own.kind; delete a.own.first; delete a.own.turn; });
      s.effect(0, () => this.sound.hiccup()); s.effect(980, () => this.sound.pop(0));
      return true;
    }
    if (a.type === 'p') { s.tween(0, 300, (_, u) => { a.lift = 0.26 * Math.sin(Math.PI * u); a.own.wink = u > 0.1 && u < 0.7 ? 1 : 0; }, linear); s.tween(300, 200, (v) => { a.sy = 1 - 0.1 * v; a.sx = 1 + 0.08 * v; }, thereAndBack); s.effect(0, () => this.sound.hop()); }
    if (a.type === 'n') { s.tween(0, 520, (_, u) => { a.sx = u >= 1 ? 1 : Math.max(0.06, Math.abs(Math.cos(u * Math.PI * 2))); }, linear); this.over(s, a, star(0, 0, 0.62, 5, 2), 700); s.effect(0, () => this.sound.star()); }
    if (a.type === 'b') { s.tween(0, 620, (v) => { a.lean = 0.2 * v; }, thereAndBack); this.over(s, a, ring(0, 0, 0.55, 0.62, 0.76), 720); s.effect(0, () => this.sound.chalk(0.24)); }
    if (a.type === 'r') { shake(0.07, 360); s.effect(0, () => this.sound.slab(0.12)); for (const o of this.near(a.square)) { const t = 60; s.tween(t, 200, (v) => { o.lift = 0.06 * v; }, thereAndBack); } }
    if (a.type === 'k') { shake(0.1, 700); const c = this.at(a); this.fx(s, 0, 1100, (g, u) => chalk(g, put(GRUMBLE, c.x + cell * 0.1, c.y - cell * (0.62 + u * 0.1), cell * 0.8), cell * 0.05, u * 2.4, Math.min(1, (1 - u) * 4)), true); s.effect(0, () => this.sound.mutter()); }
    if (a.type === 'q') {
      const c = this.at(a);
      for (let i = 0; i < 3; i++) this.fx(s, i * 70, 1200, (g, u) => {
        const w = u * Math.PI * 2 + i * 2.1, r = Math.sin(u * Math.PI) * cell * (0.62 + i * 0.12);
        this.stand(g, c.x + Math.cos(w) * r, c.y + Math.sin(w) * r * 0.8, cell * 0.24, () => THING.moth.paint(g, SIDE[a.color], { jump: Math.abs(Math.sin(u * 40 + i)) }));
      }, true);
      s.effect(0, () => this.sound.wings(0.9));
    }
    return true;
  }
  /** A small sign over somebody's head. */
  private over(s: ReturnType<Cellar['scenes']['start']>, a: Actor, sign: Line, dur: number) {
    const c = this.at(a), { cell } = this.place;
    this.fx(s, 0, dur, (g: G, u) => chalk(g, put([sign], c.x + cell * 0.38, c.y - cell * 0.38, cell * 0.3), cell * 0.045, u * 2.6, Math.min(1, (1 - u) * 4)), true);
  }

  // ------------------------------------------------------------------ the master's things
  private hit(x: number, y: number) {
    const room = this.arrange(), all: { far: number; what: string; n: number }[] = [];
    const in_ = (cx: number, foot: number, k: number, w: number, h: number) => { const hw = Math.max(20, k * w), hh = Math.max(40, k * h); return Math.abs(x - cx) < hw && y < foot + 8 && y > foot - hh; };
    for (const f of this.folk) { const s = room.seat(f.color, f.seat); if (in_(s.x, s.y, s.k * 0.94, 0.34, 0.6)) all.push({ far: Math.abs(x - s.x) / s.k, what: 'folk', n: f.ply }); }
    for (const s of room.spots) if (in_(s.x, s.y, s.k, s.what === 'book' ? 0.46 : 0.36, s.what === 'book' ? 0.55 : 0.85)) all.push({ far: Math.abs(x - s.x) / s.k, what: s.what, n: s.n });
    // They sit close together: the nearest one is meant.
    return all.sort((a, b) => a.far - b.far)[0];
  }
  protected overScenery(x: number, y: number) { return !!this.hit(x, y); }
  hover(px: number, py: number) { this.nudged = true; return super.hover(px, py); }

  protected touchScenery(x: number, y: number): boolean {
    this.nudge();
    const h = this.hit(x, y), s = this.scenes.start(true), calm = this.calm;
    if (!h) {
      if (this.chalkMarks.length > 13) this.chalkMarks.shift();
      this.chalkMarks.push({ x, y, r: this.place.cell * (0.12 + this.chance() * 0.1), seed: this.chance() });
      this.sound.chalk(0.12, 0.08); this.dirty = true;
      return true;
    }
    const n = this.count(`${h.what}${h.n}`);
    if (h.what !== 'folk') this.choir = [];
    if (h.what === 'folk') this.touchFolk(h.n, n);
    if (h.what === 'candle') {
      const i = h.n, on = this.flame[i]! > 0.5;
      if (on) {
        if (!calm) s.tween(0, 150, (v) => { this.draught[i] = v * 2.4; });
        s.tween(calm ? 0 : 110, calm ? 500 : 90, (v) => { this.flame[i] = 1 - v; }, linear);
        s.call(210, () => { this.draught[i] = 0; });
        if (!calm) s.tween(210, 1300, (_, u) => { this.smoke[i] = u; }, linear);
        s.effect(0, () => this.sound.puff());
        s.call(260, () => { if (this.flame.every((f) => f < 0.5)) { this.host.found('dark'); this.host.say('Dark. The owl sees better now than anybody else down here.'); } });
      } else { s.tween(0, calm ? 500 : 260, (v) => { this.flame[i] = v; }, calm ? linear : outBack(2.2)); s.call(262, () => { this.flame[i] = 1; }); s.effect(0, () => this.sound.match()); }
    }
    if (h.what === 'jar') {
      const i = h.n, before = this.marked;
      this.marked = i;
      if (calm) this.dirty = true; else s.tween(0, 620, (_, u) => { this.stir[i] = u >= 1 ? 0 : (1 - u) ** 1.4; }, linear);
      s.effect(0, () => this.sound.jar());
      if (before !== i && !this.result) this.host.say(['Something in this jar has woken up. The next spell will hear of it.', 'It smells of rain and old roots. The next spell will smell of it too.', 'The label is a question. The next spell will be the answer.'][i]!);
    }
    if (h.what === 'book') {
      if (this.leaf > 0) return true;
      const next = this.page + 1;
      s.tween(0, calm ? 1 : 480, (v, u) => { this.leaf = u >= 1 ? 0 : v; if (v > 0.5) this.page = next; }, inOut);
      s.effect(0, () => this.sound.leaf());
      if (next % 5 === 4) s.call(500, () => { this.host.found('page'); this.host.say('A frog with a crown. In the margin somebody has written: never again.'); });
    }
    if (h.what === 'wand') {
      if (this.writing < 1) return true;
      const next = (this.written + 1) % 3;
      this.writing = 0; this.written = next;
      const o = this.spot('wand'), w = this.wandAt;
      s.tween(0, calm ? 1 : 1150, (_, u) => {
        this.writing = u;
        w.x = (Math.sin(u * 19) * 0.24) * o.k; w.y = (-0.3 + Math.cos(u * 23) * 0.12) * o.k; w.turn = Math.sin(u * 26) * 0.12;
        if (u >= 1) w.x = w.y = w.turn = 0;
      }, linear);
      for (const t of [0, 260, 540, 820]) s.effect(t, () => this.sound.chalk(0.2, 0.09));
      if (next === 2) s.call(1160, () => { this.host.found('wand'); this.host.say('It writes: “not me”. Nobody had asked.'); });
    }
    if (h.what === 'owl') {
      const b = this.bird;
      if (calm) { s.tween(0, 500, (v) => { b.shutL = v; }, thereAndBack); this.sound.hoot(); return true; }
      if (n % 3 === 2) { s.tween(0, 1500, (_, u) => { b.shutL = u < 0.12 ? u / 0.12 : u > 0.9 ? (1 - u) / 0.1 : 1; }, linear); s.effect(0, () => this.sound.hoot(60)); if (n === 2) this.host.say('The owl closes one eye. It is the one that saw everything.'); }
      else { s.tween(0, 1100, (v, u) => { b.turn = u >= 1 ? 0 : v; }, inOut); s.tween(0, 300, (v) => { b.up = v; }, thereAndBack); s.effect(0, () => this.sound.hoot()); }
    }
    return true;
  }
  private touchFolk(ply: number, n: number) {
    const f = this.folk.find((o) => o.ply === ply)!, s = this.scenes.start(true), p = this.pose(ply), size = f.type === 'r' || f.type === 'k' ? 0.8 : f.type === 'p' ? 0.2 : 0.5;
    if (f.kind === 'swan') {
      s.tween(0, 700, (v) => { p.shut = v; p.hop = this.calm ? 0 : v * 0.05; }, thereAndBack);
      s.effect(0, () => this.sound.wings(0.3));
      if (n === 3) this.host.say('She allows it. Once.');
      return;
    }
    if (n % 7 === 0) {
      // Seven times: for a moment it remembers what it was.
      if (this.calm) { s.tween(0, 300, (v) => { p.alpha = 1 - v; }); s.call(301, () => { p.back = 1; }); s.tween(302, 300, (v) => { p.alpha = v; }); s.tween(2100, 300, (v) => { p.alpha = 1 - v; }); s.call(2401, () => { p.back = 0; }); s.tween(2402, 300, (v) => { p.alpha = v; }); }
      else { s.tween(0, 420, (v) => { p.back = v; }); s.tween(2100, 420, (v) => { p.back = 1 - v; }); }
      s.effect(0, () => this.sound.star()); s.effect(2100, () => this.sound.pop(1)); s.effect(2600, () => this.sound.croak(size));
      this.host.found('again'); this.host.say('For a moment it was itself again. Then it thought better of it.');
      return;
    }
    this.croak(s, f.ply, 0, size);
    if (!this.choir.includes(ply)) this.choir.push(ply);
    const frogs = this.folk.filter((o) => o.kind === 'frog');
    if (this.choir.length >= 3) {
      this.choir = [];
      this.host.found('chorus'); this.host.say('Now all of them. It is the only thing the two armies have ever done together.');
      frogs.forEach((o, i) => { for (let k = 0; k < 2; k++) this.croak(s, o.ply, 500 + i * 130 + k * (frogs.length * 130 + 260), o.type === 'r' ? 0.8 : o.type === 'p' ? 0.15 + (i % 4) * 0.12 : 0.5); });
    }
  }
  protected croak(s: ReturnType<Cellar['scenes']['start']>, ply: number, t: number, size: number) {
    const p = this.pose(ply);
    s.tween(t, 420, (v) => { p.mouth = v; }, thereAndBack);
    if (!this.calm) s.tween(t + 60, 300, (_, u) => { p.hop = u >= 1 ? 0 : 0.3 * Math.sin(Math.PI * u); p.jump = u > 0.15 && u < 0.8 ? 1 : 0; }, linear);
    s.effect(t, () => this.sound.croak(size));
  }

  // ------------------------------------------------------------------ signs from the players
  gesture(color: Color, gesture: Gesture) {
    const k = this.king(color);
    if (!k || this.result || this.busy()) return;
    this.nudge();
    const s = this.scenes.start(true), c = this.at(k), { cell } = this.place, calm = this.calm;
    const SIGN: Record<Gesture, Line[]> = {
      greet: [ring(0, 0, 0.5, 0.8, 0.4), ring(0, 0, 0.85, 0.82, 0.36)], salute: SIGIL.n,
      laugh: [[-0.8, 0.5, -0.5, -0.5], [-0.15, 0.5, 0.15, -0.5], [0.5, 0.5, 0.8, -0.5]], gasp: [[0, -0.9, 0, 0.25], [0, 0.65, 0.02, 0.7]],
    };
    const up = c.y - cell * 0.85 < 4 ? cell * 0.75 : -cell * 0.75;
    this.fx(s, 0, 1700, (g, u) => { const lines = put(SIGN[gesture], c.x, c.y + up, cell * 0.26); chalk(g, lines, cell * 0.12, u * 3, 0.7 * Math.min(1, (1 - u) * 4), '#1f2927'); chalk(g, lines, cell * 0.065, u * 3, Math.min(1, (1 - u) * 4), CHALK); }, true);
    s.effect(0, () => this.sound.chalk(0.3));
    if (calm) return;
    if (gesture === 'greet') s.tween(0, 800, (v) => { k.lean = 0.24 * v; }, thereAndBack);
    if (gesture === 'salute') s.tween(0, 700, (v) => { k.lift = 0.35 * v; }, thereAndBack);
    if (gesture === 'laugh') s.tween(0, 900, (_, u) => { k.lift = 0.14 * Math.abs(Math.sin(u * Math.PI * 4)) * (1 - u); k.lean = u >= 1 ? 0 : 0.06 * Math.sin(u * 25); }, linear);
    if (gesture === 'gasp') { s.tween(0, 130, (v) => { k.lift = 0.45 * v; k.sy = 1 + 0.12 * v; }, outCubic); s.tween(420, 200, (v) => { k.lift = 0.45 * (1 - v); k.sy = 1.12 - 0.12 * v; }); }
  }
  dispose() { this.sound.dispose(); super.dispose(); }
}
