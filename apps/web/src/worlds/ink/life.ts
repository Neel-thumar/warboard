/** Small life: what happens when nothing happens, what answers a touch, and what is hidden. */
import type { Color, Gesture } from '@chess/core';
import { clamp, inOut, linear, mix, outCubic, outQuad, ring, rng, thereAndBack } from '../kit/timeline';
import type { Actor, InkWorld, Mark } from './world';
import type { Stroke } from './brush';
import type { Print } from './painter';

/** A drop somebody left, in squares from the corner of the board, so that it survives a new size. */
type Drop = { x: number; y: number; ms: number; reed: boolean };
const PATIENCE = 45_000;

export class Life {
  private drops: Drop[] = [];
  /** Birds that were startled, by the piece they come from: how far they flew, in shares of the picture. */
  private flown = new Map<string, [number, number]>();
  private phases = new Map<string, number>();
  private grown: Mark[] = [];
  /** How far a reader has helped the old painter's line along. */
  helped = 0;
  private wait = 5000;
  private chance = rng('idle');
  private turn = 0;
  private corner = 0;

  constructor(private readonly w: InkWorld) {}

  newGame() {
    this.drops = [];
    this.flown.clear();
    this.phases.clear();
    this.helped = 0;
  }
  forget() { this.grown = []; }
  /** A thing that grew: it stands where a touch has sent it. */
  remember(m: Mark) {
    const { lay } = this.w;
    const f = this.flown.get(m.key!);
    if (f && m.print) { m.print.x = f[0] * lay.w; m.print.y = f[1] * lay.h; }
    const p = this.phases.get(m.key!);
    if (p !== undefined && m.land) m.land.shape = [...m.land.shape.slice(0, 3), p] as [number, number, number, number];
    this.grown.push(m);
  }
  lasting(): Mark[] {
    return this.drops.flatMap((d, i) => [this.blot(d, i), ...(d.reed ? [this.sprout(d, i)] : [])]);
  }
  private at(d: Drop) { return { x: this.w.lay.x + d.x * this.w.s, y: this.w.lay.y + d.y * this.w.s }; }
  private blot(d: Drop, i: number): Mark {
    const s = this.w.s;
    return { ord: 1e6 + i * 2, bloom: { ...this.at(d), r: s * (0.2 + 0.12 * ((i * 0.618) % 1)), seed: 3 + i * 1.7, tone: 0.17, age: 1, dryness: 1, run: [1, 0, 0] } };
  }
  private sprout(d: Drop, i: number): Mark {
    const f = i % 2 ? 1 : -1;
    const p = this.at(d);
    return { ord: 1e6 + i * 2 + 1, ...this.w.print([
      { p: [0, 0, 0.012, 0.03 * f, 0.3, 0.02, 0.1 * f, 0.55, 0.013, 0.26 * f, 0.72, 0.003], tone: 1.5, dry: 0.08, dryEnd: 0.45, wet: 0.3 },
      { p: [0.03 * f, 0.27, 0.007, 0.16 * f, 0.36, 0.02, 0.34 * f, 0.28, 0.003], tone: 1.2, dry: 0.15, dryEnd: 0.5, wet: 0.3 },
    ], p.x, p.y, this.w.s, 7 + i) };
  }

  // ---- Touch -----------------------------------------------------------------------------------

  private near(x: number, y: number) {
    const { s } = this.w;
    return [...this.grown].reverse().find((m) => !m.air && (m.what === 'bird' && m.print ? Math.hypot(m.print.x - x, m.print.y - y) < Math.max(24, s * 0.65)
      : m.what === 'moon' && m.land ? Math.hypot(m.land.x + m.land.w / 2 - x, m.land.y - m.land.h / 2 - y) < s * 0.62 : false));
  }
  /** Where the line of the range stops now. */
  private tip() {
    const r = this.w.range;
    return { x: r.x + r.w * Math.min(1, r.shape[3]), y: r.y - r.h * 0.42 };
  }
  private atTip(x: number, y: number) {
    const t = this.tip();
    return !this.w.close && Math.abs(x - t.x) < Math.max(26, this.w.s * 0.7) && Math.abs(y - t.y) < this.w.range.h * 0.6;
  }
  private atCorner(x: number, y: number) {
    const [cx, cy, size] = sealPlace(this.w);
    return !this.w.close && Math.hypot(x - cx, y - cy) < Math.max(26, size * 0.7);
  }

  touch(x: number, y: number) {
    const { w } = this;
    const { s, calm } = w;
    const q = w.squareAt(x, y);
    const a = q && [...w.actors.values()].find((o) => o.square === q);
    const sc = () => w.scenes.start(true);
    w.host.wake();
    if (a) {
      const f = (x < a.x ? 1 : -1) * (calm ? 0.05 : 0.12);
      sc().tween(0, 620, (v) => void (a.lean = v * f), ring(1.6, 2.6));
      w.sound.brush(0.06, 120);
      return true;
    }
    const m = this.near(x, y);
    if (m?.what === 'bird' && m.print) {
      const p = m.print;
      const from = [p.x, p.y] as const;
      const side = p.x < w.lay.w / 2 ? 0.62 : 0.12;
      const to = [w.lay.w * (side + this.chance() * 0.26), Math.max(24, p.y * (0.7 + this.chance() * 0.5))] as const;
      this.flown.set(m.key!, [to[0] / w.lay.w, to[1] / w.lay.h]);
      m.air = true;
      w.again();
      const flap = sc();
      flap.tween(0, calm ? 900 : 1500, (u, v) => {
        p.x = mix(from[0], to[0], u);
        p.y = mix(from[1], to[1], u) - Math.sin(Math.PI * u) * s * 0.7;
        p.stretch = 1 + (calm ? 0 : 0.7 * Math.sin(v * 40) * (1 - v * 0.6));
        p.turn = 0.14 * Math.sin(Math.PI * u) * Math.sign(to[0] - from[0]);
      }, inOut);
      flap.call(calm ? 900 : 1500, () => {
        Object.assign(p, { x: to[0], y: to[1], stretch: 1, turn: 0 });
        m.air = false;
        w.again();
      });
      w.sound.brush(0.03, 500);
      w.host.found('bird');
      return true;
    }
    if (m?.what === 'moon' && m.land) {
      const land = m.land;
      const now = land.shape[3];
      const next = now >= 1 ? 0.62 : now > 0.5 ? 0.34 : 2;
      this.phases.set(m.key!, next);
      m.air = true;
      w.again();
      const [a0, a1] = [Math.min(1, now), Math.min(1, next)];
      const turn = sc();
      turn.tween(0, 1700, (u) => void (land.shape = [1, land.shape[1], land.shape[2], mix(a0, a1, u)]), inOut);
      turn.call(1700, () => { land.shape = [1, land.shape[1], land.shape[2], next]; m.air = false; w.again(); });
      w.sound.bow(5, 2.4, 0.025);
      w.host.found('moon');
      return true;
    }
    if (this.atTip(x, y) && this.helped < 0.05) {
      const from = w.range.shape[3];
      this.helped += 0.017;
      const r = w.range;
      sc().tween(0, 500, (u) => void (r.shape[3] = from + 0.017 * u), outCubic);
      w.sound.brush(0.12, 420);
      if (this.helped > 0.05) {
        w.host.found('line');
        w.host.say('He stopped here. The brush was full.');
      }
      return true;
    }
    if (this.atCorner(x, y)) {
      this.corner = 0;
      sc().tween(0, 2600, (v) => { this.corner = v; w.dirty = true; }, thereAndBack);
      w.sound.knock(0.2);
      w.host.found('seal');
      return true;
    }
    // A drop of water from the brush. It stays.
    if (this.drops.length >= 24 || (w.lay.across && (y < w.lay.sheet[1] || y > w.lay.sheet[3]))) return false;
    const d: Drop = { x: (x - w.lay.x) / s, y: (y - w.lay.y) / s, ms: 0, reed: false };
    this.drops.push(d);
    w.paintIn(sc(), this.blot(d, this.drops.length - 1), 0, 700, linear);
    w.sound.drop(0.35 + this.chance() * 0.3);
    return true;
  }
  /** The place of the seal, pressed without ink for a moment. */
  get hint(): [number, number, number, number] | null {
    if (this.corner <= 0.001) return null;
    const [x, y, size] = sealPlace(this.w);
    return [x, y, size, this.corner * 0.55];
  }
  hover(x: number, y: number) {
    return this.near(x, y) || this.atTip(x, y) ? 'pointer' : '';
  }

  // ---- Time --------------------------------------------------------------------------------------

  next() { return Math.max(0, this.wait); }
  pass(ms: number) {
    this.wait -= ms;
    // Patience: leave one drop alone, and the paper does the rest.
    for (const [i, d] of this.drops.entries()) {
      if (d.reed || this.drops.filter((o) => o.reed).length >= 4) continue;
      d.ms += Math.min(ms, 12_000);
      if (d.ms < PATIENCE) continue;
      d.reed = true;
      // One at a time, and never a thicket.
      for (const o of this.drops) o.ms = 0;
      this.w.paintIn(this.w.scenes.start(true), this.sprout(d, i), 0, this.w.calm ? 3200 : 2400, inOut, 1.4);
      if (this.drops.filter((o) => o.reed).length === 1) this.w.host.found('reed');
      break;
    }
    if (this.wait > 0) return;
    this.wait = 5000 + this.chance() * 7000;
    this.stirring();
  }
  private stirring() {
    const { w } = this;
    const all = [...w.actors.values()].filter((a) => !a.held && !a.turn);
    const sc = w.scenes.start(true);
    const what = this.turn++ % 4;
    const some = all[Math.floor(this.chance() * all.length)];
    const horses = all.filter((a) => a.type === 'n');
    if (what === 1 && horses.length && !w.calm) {
      // A horse tosses its head.
      const a = horses[Math.floor(this.chance() * horses.length)]!;
      sc.tween(0, 900, (v) => { a.lean = v * 0.1; a.stretch = 1 + Math.abs(v) * 0.07; }, ring(2, 2));
    } else if (what === 2 && !w.lay.across && w.lay.low - w.lay.y - w.s * 8 > w.s) {
      // Something under the water, down where the reeds are.
      const [x, y] = [w.lay.w * (0.25 + this.chance() * 0.6), w.lay.low - w.s * (0.2 + this.chance() * 0.3)];
      const ring1: Stroke[] = [0.2, 0.36].map((r, i) => {
        const p: number[] = [];
        for (let k = 0; k <= 14; k++) p.push(Math.cos(i + k * 0.43) * r, Math.sin(i + k * 0.43) * r * 0.26, 0.011);
        return { p, tone: 0.7 - i * 0.2, dry: 0.15, dryEnd: 0.5, wet: 0.6, when: [0, 1] as [number, number] };
      });
      const o = w.overlay(sc, ring1, x, y, 0, 700, outQuad, w.s * 0.7);
      sc.tween(0, 2300, (u) => { o.scale = w.s * (0.7 + 0.8 * u); }, outQuad);
      sc.tween(900, 1400, (u) => void (o.tone = 1 - u), linear);
      sc.call(2320, () => w.lift(o));
      w.sound.drop(0.15);
    } else if (some) {
      sc.tween(0, 2800, (_, v) => void (some.lean = Math.sin(Math.PI * v) * Math.sin(v * 9) * (w.calm ? 0.025 : 0.045)), linear);
    }
  }

  // ---- Signs of the players ------------------------------------------------------------------------

  gesture(color: Color, gesture: Gesture) {
    const { w } = this;
    const king = [...w.actors.values()].find((a) => a.type === 'k' && a.color === color);
    if (!king || king.way || w.close) return;
    const f = color === 'w' ? 1 : -1;
    const soft = w.calm ? 0.45 : 1;
    const sc = w.scenes.start(true);
    const over = (strokes: Stroke[], dx: number, dy: number, dur: number, stay: number): Print => {
      const y = Math.max(w.s * 0.35, king.y - w.s * dy);
      const o = w.overlay(sc, strokes, clamp(king.x + w.s * dx, w.s * 0.4, w.lay.w - w.s * 0.4), y, 60, dur, outQuad);
      sc.tween(60 + dur + stay, 420, (u) => void (o.tone = 1 - u), linear);
      sc.call(60 + dur + stay + 430, () => w.lift(o));
      return o;
    };
    const pose = (lean: number, stretch: number, a: Actor = king) => (v: number) => { a.lean = lean * f * soft * v; a.stretch = 1 + stretch * soft * v; };
    if (gesture === 'greet') {
      sc.tween(0, 1300, pose(0.34, -0.12), thereAndBack);
      w.sound.brush(0.1, 400);
    } else if (gesture === 'salute') {
      sc.tween(0, 1500, pose(-0.06, 0.16), thereAndBack);
      over([{ p: [-0.42, 0, 0.01, 0, 0.1, 0.035, 0.42, 0.02, 0.004], tone: 2.6, dry: 0.12, dryEnd: 0.5, wet: 0.4, when: [0, 1] }], 0, 1.08, 260, 700);
      w.sound.brush(0.2, 260);
    } else if (gesture === 'laugh') {
      sc.tween(0, 1300, (u, v) => { king.stretch = 1 + 0.16 * soft * Math.sin(v * 38) * (1 - v); king.lean = -0.12 * f * Math.sin(Math.PI * v) * soft; }, linear);
      over([-0.22, 0, 0.22].map((x, i): Stroke => ({ p: [x, 0.02, 0.006, x + 0.05 * (i - 1), 0.2, 0.024, x + 0.09 * (i - 1), 0.28, 0.004], tone: 2.6, dry: 0.1, dryEnd: 0.4, wet: 0.4, when: [i * 0.3, i * 0.3 + 0.35] })), 0.05, 1.0, 420, 600);
      [0, 0.13, 0.26].forEach((t) => w.sound.brush(0.03, 80, t));
    } else {
      sc.tween(0, 900, (v) => { king.stretch = 1 + 0.2 * soft * v; king.lean = -0.3 * f * soft * Math.max(0, v); }, ring(1.2, 2.2));
      over([{ p: [0, 0.34, 0.006, 0.01, 0.18, 0.032, 0.02, 0.1, 0.05], tone: 2.8, wet: 0.9, when: [0, 0.6] }, { p: [0.02, -0.08, 0.036, 0.03, -0.085, 0.04], tone: 2.8, wet: 0.9, when: [0.7, 1] }], 0.4 * f, 0.92, 220, 750);
      w.sound.drop(0.5);
    }
    w.host.wake();
  }
}

/** Where the seal belongs: beside the painting, never on it. */
export function sealPlace(w: InkWorld): [number, number, number] {
  const l = w.lay;
  const s = l.s;
  if (l.plain) return [l.w * 0.9, l.h * 0.9, l.w * 0.075];
  if (l.across) {
    const room = l.w - (l.x + 8 * s);
    const size = Math.min(s * 0.95, room * 0.4);
    return [l.x + 8 * s + Math.min(room / 2, s * 1.1), l.y + 7.3 * s, size];
  }
  const below = l.low - (l.y + 8 * s);
  return below > s * 1.1 ? [l.w - s * 0.8, l.y + 8 * s + s * 0.62, s * 0.9] : [l.w - s * 0.8, l.y - s * 0.7, s * 0.8];
}
