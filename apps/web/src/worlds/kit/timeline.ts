/** Time for actors: scenes made of tweens and calls that can be sped up or skipped at any moment. */

export type Ease = (u: number) => number;
export const linear: Ease = (u) => u;
export const inQuad: Ease = (u) => u * u;
export const outQuad: Ease = (u) => 1 - (1 - u) ** 2;
export const inOut: Ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
export const inCubic: Ease = (u) => u ** 3;
export const outCubic: Ease = (u) => 1 - (1 - u) ** 3;
export const outQuint: Ease = (u) => 1 - (1 - u) ** 5;
export const outBack = (s = 1.7): Ease => (u) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
export const inBack = (s = 1.7): Ease => (u) => (s + 1) * u ** 3 - s * u ** 2;
/** Goes out and comes back to 0. */
export const thereAndBack: Ease = (u) => Math.sin(Math.PI * u);
/** A decaying wobble around 0, for squash, sway and settling. */
export const ring = (cycles = 3, decay = 4): Ease => (u) => Math.sin(u * cycles * Math.PI * 2) * Math.exp(-decay * u) * (1 - u);
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;

type Item = { at: number; dur: number; ease: Ease; run: (value: number, u: number) => void; started: boolean; done: boolean; effect: boolean };

export class Scene {
  time = 0;
  speed = 1;
  private items: Item[] = [];
  private _end = 0;
  /** `ambient` scenes (idle life) do not make the world busy. */
  constructor(readonly ambient = false) {}

  get end() { return this._end; }
  get finished() { return this.items.every((i) => i.done); }

  /** Calls run(ease(u)) from `at` for `dur` ms. Always gets a final call with u = 1, also when skipped. */
  tween(at: number, dur: number, run: Item['run'], ease: Ease = inOut): this {
    this.items.push({ at, dur, ease, run, started: false, done: false, effect: false });
    this._end = Math.max(this._end, at + dur);
    return this;
  }
  /** Runs once, also when skipped: for state that must be true afterwards. */
  call(at: number, run: () => void): this {
    return this.tween(at, 0, run, linear);
  }
  /** Runs once, but NOT when skipped: sounds, particles, camera kicks. */
  effect(at: number, run: () => void): this {
    this.items.push({ at, dur: 0, ease: linear, run, started: false, done: false, effect: true });
    this._end = Math.max(this._end, at);
    return this;
  }

  /** Advances by dt; items run in order of their start. */
  update(dt: number) {
    this.time += dt * this.speed;
    this.items.sort((a, b) => a.at - b.at);
    for (const i of this.items) {
      if (i.done || i.at > this.time) continue;
      const u = i.dur ? clamp((this.time - i.at) / i.dur) : 1;
      i.started = true;
      if (u >= 1) i.done = true;
      i.run(i.ease(u), u);
    }
  }
  skip() {
    // Ordered by when they end, so the last writer of a value wins, as in normal play.
    for (const i of [...this.items].sort((a, b) => a.at + a.dur - (b.at + b.dur))) {
      if (i.done) continue;
      i.done = true;
      if (!i.effect) i.run(i.ease(1), 1);
    }
    this.time = this._end;
  }
}

/** All running scenes of a world. */
export class Scenes {
  private list: Scene[] = [];
  start(ambient = false): Scene {
    const scene = new Scene(ambient);
    this.list.push(scene);
    return scene;
  }
  busy() { return this.list.some((s) => !s.ambient && !s.finished); }
  active() { return this.list.length > 0; }
  update(dt: number) {
    for (const s of [...this.list]) s.update(dt);
    this.list = this.list.filter((s) => !s.finished);
  }
  /** Finishes everything; scenes started by a finishing scene are finished too. */
  skip(ambient = false) {
    for (let guard = 0; guard < 20; guard++) {
      const now = this.list.filter((s) => ambient || !s.ambient);
      if (!now.length) return;
      this.list = this.list.filter((s) => !now.includes(s));
      for (const s of now) s.skip();
    }
  }
}

/** Repeatable randomness: the same game always leaves the same traces. */
export function rng(seed: string | number) {
  let a = 2166136261;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
