/**
 * How a game closes. Somebody has to paint the last stroke: the king who fell, the king who left, nobody, or time.
 * Then the board steps back, the range the old painter broke off is whole, and the seal is pressed once.
 */
import type { Color, Result } from '@chess/core';
import { inCubic, inOut, inQuad, linear, mix, outCubic, outQuad, ring } from '../kit/timeline';
import type { Pace } from '../types';
import { sealPlace } from './life';
import type { Path } from './painter';
import { range } from './scroll';
import type { Actor, InkWorld } from './world';

type Kind = 'mate' | 'draw' | 'resign' | 'time';
export class Close {
  /** How much of the range is painted; how far the board has stepped back; how pale the last stroke is. */
  level = 0;
  recede = 0;
  pale = 1;
  red?: { x: number; y: number; size: number; swell: number; tone: number };
  blind?: [number, number, number, number];
  constructor(readonly kind: Kind, readonly loser: Color | null, readonly ply: number, readonly id: string | undefined) {}

  king(w: InkWorld, color = this.loser) { return [...w.actors.values()].find((a) => a.type === 'k' && a.color === color); }

  /** Everything as it is when the scene is over. */
  finish(w: InkWorld) {
    this.level = 1;
    this.recede = this.kind === 'draw' ? 0.75 : 1;
    this.pale = { mate: 1, resign: 0.95, time: 0.75, draw: 0.55 }[this.kind];
    this.stamp(w, 1);
    this.place(w);
    this.settle(w);
    w.range.shape[3] = 1.25;
    w.range.tone = 0.62 * this.pale;
  }
  /** A mate and a resignation have a signature. A draw is pressed without ink. Nobody signs for a clock. */
  stamp(w: InkWorld, tone: number) {
    const [x, y, size] = sealPlace(w);
    if (this.kind === 'draw' || this.kind === 'time') this.blind = [x, y, size, tone];
    else this.red = { x, y, size, swell: 1, tone };
  }
  place(w: InkWorld) {
    const [x, y, size] = sealPlace(w);
    if (this.blind) this.blind = [x, y, size, this.blind[3]];
    if (this.red) Object.assign(this.red, { x, y, size });
  }
  /** The figures as they stay. Called whenever they are cast again. */
  settle(w: InkWorld) {
    if (this.level < 1) return;
    const k = this.king(w);
    if (this.kind === 'mate' && k) lie(w, k, 1);
    if (this.kind === 'resign' && k) Object.assign(k, { tone: 0.2, dry: 0.45 });
    if (this.kind === 'time' && k) Object.assign(k, { tone: 0.55, dry: 0.4 });
    if (this.kind === 'draw') for (const a of w.actors.values()) if (a.type === 'k') Object.assign(a, { lean: 0.26 * w.faceOf(a.id, 'k'), stretch: 0.92 });
  }
}
/** Down on his side, along the row. He falls towards the middle, where there is room. */
function lie(w: InkWorld, k: Actor, u: number) {
  const home = w.foot(k.square);
  const f = home.x < w.lay.x + w.s * 4 ? 1 : -1;
  k.turn = 1.42 * f * u;
  k.x = home.x + 0.4 * f * w.s * u;
  k.y = home.y - 0.13 * w.s * u;
}

const KIND = (r: Result): Kind => (!r.winner ? 'draw' : r.reason === 'resign' ? 'resign' : r.reason === 'timeout' ? 'time' : 'mate');
const begin = (w: InkWorld, r: Result) => new Close(KIND(r), r.winner && (r.winner === 'w' ? 'b' : 'w'), w.past.length, w.past.at(-1)?.id);

/** From where he stands to where the line was broken off, over everybody's heads. */
function toBreak(w: InkWorld, k: Actor): Path {
  const r = w.range;
  const [x, y] = [r.x + r.w * r.shape[1], r.y - r.h * 0.35];
  const [ax, ay] = [k.x, k.y - 0.35 * w.s];
  const side = x < ax ? 1 : -1;
  return [ax, ay, ax + side * w.s * 1.1, mix(ay, y, 0.35), x + side * w.s * 0.6, mix(ay, y, 0.8), x, y];
}

export const playEnd = {
  /** For a game that was over before anybody looked: nothing plays, everything is there. */
  closed(w: InkWorld, result: Result): Close {
    const c = begin(w, result);
    c.level = 1;
    c.recede = c.kind === 'draw' ? 0.75 : 1;
    c.pale = { mate: 1, resign: 0.95, time: 0.75, draw: 0.55 }[c.kind];
    c.stamp(w, 1);
    return c;
  },
  scene(w: InkWorld, result: Result, pace: Pace) {
    const c = (w.close = begin(w, result));
    // Seen again from the film, the game has not ended yet.
    w.cast(w.pieces);
    w.range = range(w.lay, 0);
    w.range.shape[3] += w.life.helped;
    w.quiet();
    const sc = w.scenes.start();
    const r = w.range;
    const k = c.king(w);
    const { s, calm } = w;
    /** The range is painted to its end: this is the stroke the whole scroll has waited for. */
    const complete = (at: number, dur: number) => {
      const from = r.shape[3];
      sc.tween(at, dur, (u) => { r.shape[3] = mix(from, 1.25, u); }, inOut);
      sc.tween(at, dur, (u) => { r.tone = 0.62 * mix(1, c.pale, u); }, linear);
      sc.effect(at, () => w.sound.brush(0.4, dur));
    };
    const recede = (at: number, dur: number, to: number) => sc.tween(at, dur, (u) => void (c.recede = to * u));
    const last = (at: number) => {
      if (c.kind === 'draw' || c.kind === 'time') {
        sc.tween(at, 700, (u) => c.stamp(w, u), outQuad);
        sc.effect(at, () => w.sound.knock(0.5));
      } else {
        sc.call(at, () => c.stamp(w, 0));
        sc.tween(at, 170, (u) => { if (c.red) { c.red.tone = u; c.red.swell = 1.35 - 0.35 * u; } }, inQuad);
        sc.effect(at + 150, () => w.sound.seal());
        if (!calm) sc.call(at + 160, () => void w.damp.push({ x: c.red!.x, y: c.red!.y, r: s, s: 0 }));
        if (!calm) sc.tween(at + 170, 800, (u, v) => { const d = w.damp.at(-1); if (d) { d.s = 0.8 * Math.sin(Math.PI * v); d.r = s * (0.8 + u); } }, outCubic);
      }
      sc.effect(at + 500, () => w.sound.phrase(0.3, true));
      sc.call(at + 1300, () => { c.finish(w); w.cast(w.pieces); });
    };
    /** He leaves his figure as one stroke and goes to where the line stops. */
    const leave = (a: Actor, at: number, stays: (u: number) => void) => {
      if (calm) { sc.tween(at, 900, stays, linear); return; }
      const ghost = w.actor({ ...w.pieces.find((p) => p.id === a.id)! });
      Object.assign(ghost, { x: a.x, y: a.y, tone: 0 });
      sc.call(at, () => void w.extras.push(ghost));
      w.stream(sc, ghost, toBreak(w, a), at, 0.17);
      sc.call(at + 1, () => { ghost.tone = 1; ghost.prog = 0.0001; ghost.gone = 1; });
      sc.tween(at, 700, stays, inOut);
      sc.effect(at, () => w.sound.brush(0.5, 650));
    };

    if (c.kind === 'mate' && k) {
      const at = { x: k.x, y: k.y - 0.4 * s };
      if (pace !== 'brisk') w.gaze(sc, 0, 1000, { ...at, z: pace === 'film' ? 2 : 1.75 });
      // From everyone who holds him, one thread.
      const from = w.past.at(-1)?.check?.from ?? [];
      from.forEach((q, i) => {
        const p = w.foot(q);
        const [dx, dy] = [(p.x - k.x) / s, -(p.y - k.y) / s];
        const l = Math.hypot(dx, dy) || 1;
        const [ex, ey] = [dx / l * 0.34, dy / l * 0.3 + 0.36];
        const o = w.overlay(sc, [
          { p: [dx, dy + 0.35, 0.007, (dx + ex) / 2 + 0.06, (dy + 0.35 + ey) / 2 + 0.05, 0.016, ex, ey, 0.004], tone: 2.6, dry: 0.16, dryEnd: 0.4, wet: 0.3, when: [0, 1] },
        ], k.x, k.y, 700 + i * 260, 420, inOut);
        sc.effect(700 + i * 260, () => w.sound.brush(0.03, 420));
        sc.tween(2050, 350, (u) => void (o.gone = u), linear);
        sc.call(2410, () => w.lift(o));
      });
      // He looks up once, and gives way.
      if (!calm) {
        sc.tween(1350, 420, (u) => { k.stretch = 1 + 0.08 * u; }, outQuad);
        sc.tween(2000, 260, (u) => { k.stretch = 1.08 - 0.1 * u; }, inOut);
        sc.tween(2150, 620, (u) => lie(w, k, u), inCubic);
        sc.tween(2770, 420, (v) => { k.turn += v * 0.06; k.stretch = 1; }, ring(1.5, 3));
        sc.effect(2760, () => w.sound.knock(0.8));
        w.stir(sc, k.square, 2780, 0.1, [k.id], 9);
      } else sc.tween(2000, 900, (u) => lie(w, k, u), inOut);
      w.gaze(sc, 3250, 1300, { ...at, z: 1 });
      recede(3300, 1600, 1);
      leave(k, 3950, (u) => { k.tone = 1 - 0.45 * u; });
      sc.tween(4900, 500, (u) => { k.tone = 0.55 + 0.45 * u; });
      complete(4450, 2100);
      sc.effect(3300, () => w.sound.bow(0, 5, 0.05));
      last(7000);
    } else if (c.kind === 'resign' && k) {
      const f = w.faceOf(k.id, 'k');
      sc.tween(0, 700, (u) => { k.lean = 0.3 * f * u; k.stretch = 1 - 0.1 * u; }, inOut);
      sc.tween(900, 350, (u) => { k.lean = 0.3 * f * (1 - u); k.stretch = 0.9 + 0.1 * u; }, inOut);
      leave(k, 1350, (u) => { k.tone = 1 - 0.8 * u; k.dry = 0.45 * u; });
      recede(1500, 1500, 1);
      complete(1850, 2000);
      last(4100);
    } else if (c.kind === 'time') {
      // Nobody lifts a brush. The ink simply dries.
      for (const a of w.actors.values()) {
        if (a === k) continue;
        sc.tween(a.seed * 60, 1300, (u) => void (a.dry = 0.32 * u));
        sc.tween(2600 + a.seed * 30, 900, (u) => void (a.dry = 0.32 * (1 - u)));
      }
      if (k) sc.tween(0, 1700, (u) => { k.dry = 0.4 * u; k.tone = 1 - 0.45 * u; });
      recede(700, 1800, 1);
      complete(1500, 2200);
      last(3900);
    } else {
      for (const a of w.actors.values()) if (a.type === 'k') {
        const f = w.faceOf(a.id, 'k');
        sc.tween(a.color === 'w' ? 0 : 350, 800, (u) => { a.lean = 0.26 * f * u; a.stretch = 1 - 0.08 * u; }, inOut);
      }
      recede(900, 2200, 0.75);
      complete(1300, 2600);
      sc.effect(900, () => w.sound.bow(3, 5, 0.035));
      last(4100);
    }
    if (pace === 'brisk') sc.speed = Math.max(1, sc.end / 3900);
    w.host.wake();
  },
};
