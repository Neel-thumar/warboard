/**
 * How each of them takes. An act has two halves: `marks` is what stays on the paper for ever (the same beat always
 * gives the same marks), `play` is how it came to be there. Every figure has two acts and takes them in turn.
 */
import type { Beat, PieceSymbol } from '@chess/core';
import { pieceValue } from '@chess/core';
import { inCubic, inOut, inQuad, linear, outBack, outCubic, outQuad, ring, rng, type Scene } from '../kit/timeline';
import type { Stroke } from './brush';
import { figure } from './figures';
import type { Path } from './painter';
import type { Actor, InkWorld, Mark } from './world';

export type Ctx = {
  w: InkWorld; beat: Beat; s: number;
  /** Middle of the square where the victim stands, in CSS pixels, y down. */
  x: number; y: number;
  /** Direction of the blow, screen coordinates. */
  dx: number; dy: number;
  dark: boolean; value: number; seed: number; path: Path;
  /** Extra time in the held beat: the first blood of the game waits longer. */
  held: number;
};
type Live = { hero: Actor; victim: Actor };
/** When the hero stands again, and when the water has carried the fallen to the landscape. */
type Times = { stands: number; grows: number };
export type Act = { marks(c: Ctx): Mark[]; play(sc: Scene, c: Ctx, m: Mark[], l: Live): Times };

const HOLD = 120;
/** Gathers speed, but leaves at once. */
const charge = (u: number) => 0.45 * u + 0.55 * u * u;

const stain = (c: Ctx, o: { size?: number; tone?: number; run?: [number, number, number]; dx?: number; dy?: number } = {}): Mark => ({
  bloom: {
    x: c.x + (o.dx ?? 0) * c.s, y: c.y + (0.1 + (o.dy ?? 0)) * c.s, r: c.s * (0.86 + c.value * 0.045) * (o.size ?? 1), seed: c.seed,
    tone: (c.dark ? 0.44 : 0.28) * (o.tone ?? 1), age: 1, dryness: 1, run: o.run ?? [1, 0, 0],
  },
  fades: 'stain', cx: c.x, cy: c.y,
});
const ink = (c: Ctx, strokes: Stroke[], o: { x?: number; y?: number } = {}): Mark => ({
  ...c.w.print(strokes, o.x ?? c.x, o.y ?? c.y, c.s, c.seed), fades: 'stain', cx: c.x, cy: c.y,
});
/** Drops thrown by a blow, in the direction it came from. */
function drops(c: Ctx, n: number, wide = 1.9, far = 1.25): Mark {
  const r = rng(`${c.beat.ply}${c.beat.id}`);
  const a0 = Math.atan2(-c.dy, c.dx);
  const tone = c.dark ? 1.2 : 0.6;
  const out: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (r() - 0.5) * (r() < 0.25 ? 5 : wide);
    const d = 0.42 + r() ** 1.6 * far;
    const w = 0.012 + 0.034 * r() ** 2.5 * (1.7 - d * 0.6);
    const tail = 0.02 + r() * 0.09 * d;
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d - 0.15];
    out.push({ p: [x, y, w * 0.45, x + Math.cos(a) * tail, y + Math.sin(a) * tail, w], tone: tone * (0.5 + r() * 0.8), wet: 0.5, step: Math.floor(d * 4), seed: i + 1 });
  }
  return ink(c, out);
}
const arcOf = (rx: number, ry: number, a0: number, a1: number, w: number, n = 14, cx = 0, cy = 0) => {
  const p: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    p.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, w * (0.35 + 0.75 * Math.sin((Math.PI * (i + 0.5)) / (n + 1))));
  }
  return p;
};
/** A straight cubic between two points on the screen. */
const line = (x0: number, y0: number, x1: number, y1: number): Path => [x0, y0, x0 + (x1 - x0) / 3, y0 + (y1 - y0) / 3, x0 + ((x1 - x0) * 2) / 3, y0 + ((y1 - y0) * 2) / 3, x1, y1];

/** The victim goes into the water. */
function dissolve(sc: Scene, v: Actor, at: number, dur: number) {
  sc.tween(at, dur, (u) => void (v.melt = u), outQuad);
}
/** The victim sees it coming and stands a little taller. */
function brace(sc: Scene, c: Ctx, v: Actor, contact: number) {
  const f = Math.sign(c.dx) || 1;
  sc.tween(Math.max(0, contact - 230), 200, (u) => { v.stretch = 1 + 0.06 * u; v.lean = 0.05 * f * u; }, outQuad);
}

// ---- The walker ------------------------------------------------------------------------------------

/** It has carried one drop of water all this way, and sets it down on the other's head. */
const drop: Act = {
  marks: (c) => [
    stain(c, { size: 0.86, run: [0, 1, 0.8] }),
    ink(c, [
      { p: [-0.16, -0.1, 0.02, -0.17, -0.55, 0.026, -0.14, -0.9, 0.016, -0.15, -1.02, 0.024], tone: c.dark ? 0.55 : 0.3, wet: 0.9 },
      { p: [0.1, -0.2, 0.016, 0.12, -0.6, 0.02, 0.1, -0.72, 0.022], tone: c.dark ? 0.45 : 0.26, wet: 0.9 },
    ]),
  ],
  play(sc, c, [pool, run], { hero, victim }) {
    const { w, s } = c;
    const f = Math.sign(c.dx) || 1;
    const lens: Stroke[] = [
      { p: [0, 0.0, 0.085, 0.005, 0.002, 0.087], kind: 'bare', tone: 0.12, when: [0, 0.6] },
      { p: arcOf(0.09, 0.1, 2.2, 7.6, 0.013), tone: 2.2, dry: 0.05, dryEnd: 0.3, when: [0, 0.9] },
      { p: arcOf(0.05, 0.06, -0.9, 0.3, 0.012, 6), tone: 1.1, when: [0.5, 1] },
    ];
    // It stretches up on its toes to reach.
    sc.tween(0, 260, (u) => { hero.stretch = 1 + 0.16 * u; hero.lean = 0.16 * f * u; }, outCubic);
    const d = w.overlay(sc, lens, c.x + 0.02 * s, c.y - 0.62 * s, 90, 190);
    brace(sc, c, victim, 420);
    sc.tween(330, 170, (u) => void (d.y = c.y + (-0.62 + 0.42 * u) * s), inCubic);
    const go = 500 + HOLD + c.held;
    sc.tween(500, 60, (u) => { victim.stretch = 1 - 0.08 * u; d.stretch = 1 - 0.35 * u; }, outQuad);
    sc.effect(500, () => w.sound.drop(0.55));
    sc.call(go, () => w.lift(d));
    w.water(sc, c, go, 0.8);
    sc.tween(go, 620, (u) => void (victim.gone = u), inOut);
    dissolve(sc, victim, go + 60, 640);
    w.paintIn(sc, pool!, go, 1000, linear);
    w.paintIn(sc, run!, go + 220, 700, outQuad);
    const stands = w.fly(sc, hero, c.beat.to, c.path, go + 90, { piece: 'p', hit: 330 });
    return { stands, grows: stands - 60 };
  },
};
/** The scarf goes round the other one, and pulls; what was a figure is a thread. */
const thread: Act = {
  marks: (c) => [
    ink(c, [
      { p: loop(0), tone: c.dark ? 1.0 : 0.5, dry: 0.16, dryEnd: 0.5, wet: 0.15 },
      { p: [0.3, -0.3, 0.006, 0.5, -0.36, 0.012, 0.66, -0.3, 0.009, 0.8, -0.38, 0.003], tone: c.dark ? 0.9 : 0.45, dry: 0.3, dryEnd: 0.6 },
    ]),
    stain(c, { size: 0.62, tone: 0.8, dy: 0.16 }),
  ],
  play(sc, c, [coil, pool], { hero, victim }) {
    const { w, s } = c;
    const f = Math.sign(c.dx) || 1;
    const [hx, hy] = [(hero.x - c.x) / s, -(hero.y - 0.42 * s - c.y) / s];
    const p = [hx, hy, 0.016, hx * 0.6 + 0.1, hy * 0.5 + 0.22, 0.026];
    for (let i = 0; i <= 14; i++) {
      const a = Math.atan2(hy, hx) + (i / 14) * Math.PI * 3.4;
      p.push(Math.cos(a) * 0.24, 0.22 - i * 0.036 + Math.sin(a) * 0.075, 0.021);
    }
    const o = w.overlay(sc, [{ p, tone: 3.2, dry: 0.08, dryEnd: 0.25, wet: 0.2, when: [0, 1] }], c.x, c.y, 180, 330, outCubic);
    sc.tween(0, 180, (u) => { hero.lean = -0.16 * f * u; }, outQuad);
    sc.tween(180, 200, (u) => { hero.lean = -0.16 * f + 0.28 * f * u; }, outBack());
    brace(sc, c, victim, 360);
    sc.effect(180, () => w.sound.brush(0.05, 330));
    const go = 510 + HOLD + c.held;
    // Pulled tight: it narrows, turns, and runs out along the thread.
    sc.tween(510, 70, (u) => void (victim.stretch = 1 + 0.12 * u), outQuad);
    sc.tween(go, 420, (u) => { victim.warp[0] = 2.6 * u; victim.stretch = 1.12 + 0.2 * u; }, inQuad);
    sc.tween(go + 90, 400, (u) => void (victim.gone = u), linear);
    sc.tween(go + 40, 520, (u) => { o.gone = u; }, inOut);
    sc.tween(go, 420, (u) => { hero.lean = 0.12 * f - 0.3 * f * u; }, outCubic);
    sc.effect(go, () => w.sound.brush(0.1, 420));
    sc.call(go + 570, () => w.lift(o));
    w.paintIn(sc, coil!, go + 260, 380, outQuad, 2);
    w.paintIn(sc, pool!, go + 300, 800, linear);
    w.water(sc, c, go + 300, 0.4);
    const stands = w.fly(sc, hero, c.beat.to, c.path, go + 330, { piece: 'p', hit: 300 });
    return { stands, grows: stands - 100 };
  },
};
function loop(turn: number) {
  const p: number[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = 0.6 + turn + (i / 18) * Math.PI * 3.1;
    const r = 0.24 + 0.008 * i;
    p.push(Math.cos(a) * r, -0.3 + Math.sin(a) * r * 0.42 + i * 0.004, 0.009 + 0.008 * Math.abs(Math.sin(i * 0.9)));
  }
  return p;
}
/** En passant: it does not strike at all. It walks past, and the wind of its coat is enough. */
const wind: Act = {
  marks: (c) => {
    const r = rng(`wind${c.beat.ply}`);
    const f = Math.sign(c.path[6] - c.path[0]) || 1;
    return [
      ink(c, Array.from({ length: 9 }, (_, i): Stroke => {
        const y = 0.3 - i * 0.075;
        const [a, l] = [(0.05 + r() * 0.3) * f, (0.5 + r() * 0.9) * f];
        return { p: [a, y, 0.008, a + l * 0.4, y + 0.05 + r() * 0.03, 0.012 + r() * 0.022, a + l, y + 0.02, 0.003], tone: (c.dark ? 0.8 : 0.45) * (0.5 + r()), dry: 0.34, dryEnd: 0.62, wet: 0.05, step: i % 3 };
      })),
      stain(c, { size: 0.5, tone: 0.6, dy: 0.2 }),
    ];
  },
  play(sc, c, [gust, rest], { hero, victim }) {
    const { w } = c;
    const f = Math.sign(c.path[6] - c.path[0]) || 1;
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'p', hit: 420 });
    sc.effect(200, () => w.sound.brush(0.3, 500));
    sc.tween(250, 200, (u) => void (victim.lean = 0.5 * f * u), inQuad);
    const go = 450 + HOLD + c.held;
    sc.tween(go, 430, (u) => { victim.lean = (0.5 + 0.7 * u) * f; victim.gone = u; victim.stretch = 1 - 0.2 * u; }, outQuad);
    w.paintIn(sc, gust!, go, 420, outCubic, 1.8);
    w.paintIn(sc, rest!, go + 200, 700, linear);
    return { stands: Math.max(stands, go + 300), grows: go + 400 };
  },
};

// ---- The horse -------------------------------------------------------------------------------------

/** It comes down from above into its own splash. */
const fall: Act = {
  marks: (c) => [stain(c), drops(c, 24)],
  play(sc, c, [pool, spray], { hero, victim }) {
    const { w } = c;
    const contact = 600;
    const go = contact + HOLD + c.held;
    brace(sc, c, victim, contact);
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'n', hit: contact, go: go + 300, ease: charge });
    sc.call(contact, () => { victim.stretch = 0.8; victim.lean = 0.24 * (Math.sign(c.dx) || 1); });
    sc.effect(contact, () => w.sound.knock(0.5));
    sc.tween(go, 90, (u) => void (victim.stretch = 0.8 - 0.14 * u), outQuad);
    dissolve(sc, victim, go + 10, 520);
    w.paintIn(sc, pool!, go, 1050, linear);
    w.paintIn(sc, spray!, go, 150, outQuad);
    w.water(sc, c, go, 1);
    return { stands, grows: stands - 80 };
  },
};
/** It does not stop for anyone: four hooves, one after the other, and then the place is empty. */
const hooves: Act = {
  marks: (c) => {
    const at = [[-0.2, 0.16, 0.3], [0.17, 0.26, -0.2], [-0.12, -0.2, 0.15], [0.24, -0.12, -0.35]] as const;
    const tone = c.dark ? 1.15 : 0.6;
    return [
      ...at.map(([x, y, t]) => ink(c, [
        { p: arcOf(0.105, 0.125, t - 0.7, t + 3.85, 0.045, 10, x, y), tone, fade: tone * 0.7, wet: 0.9, dry: 0.02, dryEnd: 0.2, when: [0, 0.7] },
        { p: [x, y - 0.13, 0.008, x + 0.01, y - 0.2, 0.018], tone: tone * 0.7, wet: 0.8, when: [0.5, 1] },
      ])),
      stain(c, { size: 0.72, tone: 0.7 }),
    ];
  },
  play(sc, c, m, { hero, victim }) {
    const { w } = c;
    const contact = 520;
    const beat = 85;
    const go = contact + beat * 3 + HOLD * 0.6 + c.held;
    brace(sc, c, victim, contact);
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'n', hit: contact, go: go + 60, ease: charge });
    for (let i = 0; i < 4; i++) {
      const t = contact + i * beat;
      sc.call(t, () => { victim.stretch = 1 - (i + 1) * 0.17; victim.lean = (i % 2 ? -0.12 : 0.14); });
      sc.effect(t, () => w.sound.knock(0.3 + i * 0.08));
      w.paintIn(sc, m[i]!, t, 70, outQuad, 2.4);
    }
    sc.tween(contact + beat * 2, 260, (u) => void (victim.gone = u), linear);
    dissolve(sc, victim, contact + beat * 2, 420);
    w.paintIn(sc, m[4]!, go, 900, linear);
    w.water(sc, c, go, 0.6);
    return { stands, grows: stands - 80 };
  },
};

// ---- The pilgrim -----------------------------------------------------------------------------------

/** One line of clear water. For a moment nothing has happened; then the other one is two. */
const slash: Act = {
  marks: (c) => {
    const [x, y] = [c.dx * 0.82, -c.dy * 0.82];
    const [nx, ny] = [-y, x];
    const t = c.dark ? 1 : 0.55;
    return [
      stain(c, { size: 0.84, run: [c.dx, c.dy, 0.35] }),
      ink(c, [
        { p: [-x, -y, 0.008, 0, 0, 0.034, x, y, 0.006], kind: 'bare', tone: 0.02, dry: 0.12, dryEnd: 0.4, step: 0 },
        { p: [-x * 0.8 + nx * 0.05, -y * 0.8 + ny * 0.05, 0.004, nx * 0.055, ny * 0.055, 0.012, x * 0.9 + nx * 0.03, y * 0.9 + ny * 0.03, 0.003], tone: t, dry: 0.2, dryEnd: 0.6, step: 0 },
      ]),
    ];
  },
  play(sc, c, [pool, scar], { hero, victim }) {
    const { w, s } = c;
    const contact = 400;
    const go = contact + HOLD + 60 + c.held;
    const [x, y] = [c.dx * 1.15, -c.dy * 1.15];
    // Passes clean through: the landing begins only after the two halves have understood.
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'b', hit: contact, go: go + 430, ease: inCubic });
    sc.effect(contact - 60, () => w.sound.brush(0.02, 160));
    const cutLine = w.overlay(sc, [{ p: [-x, -y, 0.006, 0, 0, 0.03, x, y, 0.004], kind: 'bare', tone: 0.0, when: [0, 1] }], c.x, c.y - 0.02 * s, contact - 40, 60, linear);
    sc.call(go + 260, () => w.lift(cutLine));
    // In figure units, measured from the feet.
    const f = 1 / Math.hypot(c.dx, c.dy);
    const [nx, ny] = [c.dy * f, c.dx * f];
    sc.call(contact, () => void (victim.cut = [nx, ny, ny * 0.44, 0]));
    sc.tween(go, 420, (u) => { if (victim.cut) victim.cut[3] = 0.3 * u; }, inOut);
    sc.tween(go + 330, 300, (u) => void (victim.tone = 1 - u), linear);
    dissolve(sc, victim, go + 310, 340);
    w.paintIn(sc, pool!, go + 240, 900, linear);
    w.paintIn(sc, scar!, go + 100, 260);
    w.water(sc, c, go + 60, 0.7);
    return { stands, grows: stands - 80 };
  },
};
/** The staff touches the ground; the other one was only a reflection. */
const ripples: Act = {
  marks: (c) => {
    const t = c.dark ? 0.62 : 0.4;
    return [
      ...[0.24, 0.45, 0.68].map((r, i) => ink(c, [
        { p: arcOf(r, r * 0.4, 0.4 + i, 5.6 + i, 0.022 - i * 0.004, 16, 0, -0.33), tone: t * (1 - i * 0.2), wet: 0.6, dry: 0.12, dryEnd: 0.5, when: [0, 0.8] },
        { p: arcOf(r, r * 0.4, 5.9 + i, 6.5 + i, 0.012, 6, 0, -0.33), tone: t * 0.6, dry: 0.3, when: [0.6, 1] },
      ])),
      stain(c, { size: 0.55, tone: 0.6, dy: 0.2 }),
    ];
  },
  play(sc, c, m, { hero, victim }) {
    const { w } = c;
    const f = Math.sign(c.dx) || 1;
    sc.tween(0, 240, (u) => { hero.stretch = 1 + 0.12 * u; }, outCubic);
    sc.tween(240, 90, (u) => { hero.stretch = 1.12 - 0.17 * u; hero.lean = 0.08 * f * u; }, inCubic);
    sc.effect(330, () => w.sound.knock(0.25));
    const go = 330 + HOLD + c.held;
    for (let i = 0; i < 3; i++) {
      w.paintIn(sc, m[i]!, go + i * 150, 330, outCubic, 1.8);
      sc.effect(go + i * 150, () => w.sound.drop(0.3 + i * 0.2));
    }
    sc.tween(go, 760, (u, t) => { victim.warp[1] = 0.115 * Math.min(1, t * 2.2); victim.warp[2] = t * 11; victim.stretch = 1 - 0.25 * u; }, inOut);
    sc.tween(go + 260, 520, (u) => void (victim.tone = 1 - u), linear);
    dissolve(sc, victim, go + 330, 460);
    w.paintIn(sc, m[3]!, go + 420, 800, linear);
    w.water(sc, c, go, 0.6);
    const stands = w.fly(sc, hero, c.beat.to, c.path, go + 480, { piece: 'b', hit: 290 });
    return { stands, grows: stands - 120 };
  },
};

// ---- The old wall ----------------------------------------------------------------------------------

/** It does not take the other one. It goes on, and the other one is in the way. */
const sweep: Act = {
  marks: (c) => [stain(c, { dx: c.dx * 0.35, dy: c.dy * 0.35, run: [c.dx, c.dy, 1] }), drops(c, 8)],
  play(sc, c, [smear, spray], { hero, victim }) {
    const { w, s } = c;
    const far = Math.hypot(c.path[6] - c.path[0], c.path[7] - c.path[1]) / s;
    const contact = 560 + Math.min(7, far) * 26;
    const go = contact + HOLD + c.held;
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'r', hit: contact, go: go + 200, ease: charge, reach: 1 - 0.4 / Math.max(1, far) });
    sc.effect(contact, () => w.sound.knock(1));
    sc.call(contact, () => { victim.stretch = 1; victim.lean = 0.2 * (Math.sign(c.dx) || 0.6); });
    const y0 = c.y + 0.05 * s;
    const swept = line(c.x, y0, c.x + c.dx * 1.2 * s, y0 + c.dy * 1.2 * s);
    w.stream(sc, victim, swept, go, 0.24);
    w.paintIn(sc, smear!, go, 1050, linear);
    w.paintIn(sc, spray!, go, 170, outQuad);
    w.water(sc, c, go, 1);
    return { stands, grows: stands - 60 };
  },
};
/** Three courses of stone, laid without anger. Somebody was standing there. */
const walled: Act = {
  marks: (c) => {
    const t = c.dark ? 0.36 : 0.24;
    return [
      ...[-0.3, -0.02, 0.26].map((y, i) => ink(c, [{
        p: i % 2 ? [0.4, y, 0.115, -0.4, y + 0.012, 0.115] : [-0.41, y, 0.115, 0.4, y - 0.01, 0.115],
        tone: t * (1.1 - i * 0.12), fade: t * 0.6, dry: 0.3, dryEnd: 0.52, wet: 0.5, flat: [1, 1],
      }])),
      stain(c, { size: 0.66, tone: 0.7, dy: 0.24, run: [0, 1, 0.4] }),
    ];
  },
  play(sc, c, m, { hero, victim }) {
    const { w, s } = c;
    const far = Math.hypot(c.path[6] - c.path[0], c.path[7] - c.path[1]) / s;
    const contact = 520 + Math.min(7, far) * 22;
    const beat = 165;
    const last = contact + beat * 2;
    const go = last + HOLD + 40 + c.held;
    const black = hero.color === 'b';
    brace(sc, c, victim, contact);
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'r', hit: contact - 40, go: go + 40, ease: charge, reach: 1 - 0.5 / Math.max(1, far) });
    [-0.29, 0.0, 0.29].forEach((y, i) => {
      const run = i % 2 ? [0.42, y, 0.142, -0.42, y, 0.142] : [-0.42, y, 0.142, 0.42, y, 0.142];
      const joint = i % 2 ? [0.43, y - 0.13, 0.014, -0.4, y - 0.125, 0.018] : [-0.43, y - 0.13, 0.014, 0.41, y - 0.128, 0.018];
      const stone: Stroke[] = black
        ? [{ p: run, tone: 3.4, fade: 2.4, dry: 0.16, dryEnd: 0.4, flat: [1, 1], load: 0.6, when: [0, 1] }]
        : [{ p: run, kind: 'bare', tone: 0.3, dry: 0.02, dryEnd: 0.2, flat: [1, 1], when: [0, 1] }, { p: joint, tone: 3, dry: 0.1, dryEnd: 0.4, when: [0.05, 1] }];
      const t = contact + i * beat;
      const o = w.overlay(sc, stone, c.x, c.y, t, 95, outQuad);
      sc.effect(t, () => { w.sound.brush(0.7, 95); w.sound.knock(0.55 + i * 0.15); });
      sc.tween(t, 140, (v) => void (o.stretch = 1 + 0.06 * v), ring(1, 3));
      sc.tween(go + 40 + i * 60, 300, (u) => void (o.tone = 1 - u), linear);
      sc.call(go + 400 + i * 60, () => w.lift(o));
      w.paintIn(sc, m[i]!, t + 60, 200, linear);
    });
    sc.call(last + 90, () => void (victim.tone = 0));
    w.paintIn(sc, m[3]!, go, 900, linear);
    w.water(sc, c, go, 0.7);
    return { stands, grows: stands - 60 };
  },
};

// ---- The dancer ------------------------------------------------------------------------------------

/** She only wanted to dance. One turn, closer, and the partner is part of the figure. */
const turn: Act = {
  marks: (c) => [
    stain(c, { size: 0.8 }),
    ink(c, [
      { p: swirl(0.56, 0.2, 0.4, 1.35), tone: c.dark ? 0.85 : 0.45, fade: 0.2, dry: 0.2, dryEnd: 0.62, wet: 0.4 },
      { p: swirl(0.68, 0.5, 1.2, 0.42), tone: c.dark ? 0.5 : 0.3, dry: 0.4, dryEnd: 0.62, wet: 0.2 },
    ]),
  ],
  play(sc, c, [pool, ringed], { hero, victim }) {
    const { w, s } = c;
    const a0 = Math.atan2(-c.dy, -c.dx);
    const spin = c.dx >= 0 ? 1 : -1;
    const extra = Array.from({ length: 13 }, (_, i): [number, number] => {
      const a = a0 + spin * (0.35 + (i / 12) * Math.PI * 2.3);
      const r = (0.56 - (i / 12) * 0.3) * s;
      return [c.x + Math.cos(a) * r, c.y + 0.04 * s + Math.sin(a) * r * 0.74];
    });
    const contact = 700;
    const go = contact + HOLD + c.held;
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'q', hit: contact, go: go + 250, ease: inOut, extra });
    sc.tween(contact - 260, 260, (u) => { victim.warp[0] = 0.9 * u * spin; victim.stretch = 1 + 0.05 * u; }, inQuad);
    sc.tween(go, 380, (u) => { victim.warp[0] = (0.9 + 3.6 * u) * spin; victim.stretch = 1.05 + 0.3 * u; victim.turn = 0.3 * u * spin; }, inQuad);
    sc.tween(go + 120, 330, (u) => void (victim.gone = u), linear);
    dissolve(sc, victim, go + 160, 380);
    w.paintIn(sc, ringed!, go, 420, outCubic, 2.2);
    w.paintIn(sc, pool!, go + 120, 950, linear);
    w.water(sc, c, go, 0.8);
    return { stands, grows: stands - 60 };
  },
};
function swirl(r0: number, r1: number, a: number, turns: number) {
  const p: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const r = r0 + (r1 - r0) * u;
    p.push(Math.cos(a + u * turns * 6.283) * r, Math.sin(a + u * turns * 6.283) * r * 0.74 - 0.05, 0.012 + 0.032 * Math.sin(Math.PI * Math.min(1, u * 1.3)) * (1 - u * 0.5));
  }
  return p;
}
/** Five reeds of her crown, opened like a hand. She closes it, and there is nothing in it. */
const fan: Act = {
  marks: (c) => {
    const a0 = Math.atan2(-c.dy, c.dx);
    const t = c.dark ? 0.9 : 0.48;
    return [
      stain(c, { size: 0.66, tone: 0.75 }),
      ink(c, [-2, -1, 0, 1, 2].map((k, i): Stroke => {
        const a = a0 + k * 0.38;
        const l = 1.0 - Math.abs(k) * 0.11;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        return { p: [x * 0.36, y * 0.36, 0.006, x * l * 0.7, y * l * 0.7, 0.034, x * l * 1.1, y * l * 1.1, 0.003], tone: t * 0.75, fade: t * 0.3, dry: 0.26, dryEnd: 0.62, wet: 0.3, step: 0, seed: i + 1 };
      })),
    ];
  },
  play(sc, c, [pool, rays], { hero, victim }) {
    const { w, s } = c;
    const far = Math.hypot(c.path[6] - c.path[0], c.path[7] - c.path[1]) / s;
    const contact = 480;
    const go = contact + 200 + HOLD + c.held;
    const a0 = Math.atan2(-c.dy, c.dx);
    const stands = w.fly(sc, hero, c.beat.to, c.path, 0, { piece: 'q', hit: contact, go: go + 200, ease: inOut, reach: 1 - 0.42 / Math.max(1, far) });
    brace(sc, c, victim, contact);
    const black = hero.color === 'b';
    [0, -1, 1, -2, 2].forEach((k, i) => {
      const a = a0 + k * 0.38;
      const l = 1.05 - Math.abs(k) * 0.11;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      const at = contact + i * 45;
      const blade: Stroke[] = [
        ...(black ? [] : [{ p: [-x * 0.3, -y * 0.3, 0.01, x * l * 0.35, y * l * 0.35, 0.055, x * l, y * l, 0.004], kind: 'bare' as const, tone: 0.1, dry: 0.12, dryEnd: 0.5, when: [0, 1] as [number, number] }]),
        { p: [-x * 0.3 + y * 0.03, -y * 0.3 - x * 0.03, 0.006, x * l * 0.35 + y * 0.045, y * l * 0.35 - x * 0.045, black ? 0.05 : 0.014, x * l, y * l, 0.003], tone: 3.2, dry: 0.12, dryEnd: 0.56, when: [0, 1] },
      ];
      const o = w.overlay(sc, blade, c.x, c.y, at, 80, outCubic);
      sc.effect(at, () => w.sound.brush(0.08, 80));
      sc.tween(go, 300, (u) => void (o.gone = u), inOut);
      sc.call(go + 320, () => w.lift(o));
    });
    sc.tween(go, 360, (u) => { victim.turn = 0.12 * u; victim.stretch = 1 - 0.3 * u; victim.gone = u; }, inQuad);
    dissolve(sc, victim, go + 40, 400);
    w.paintIn(sc, rays!, go, 240, outCubic, 1.6);
    w.paintIn(sc, pool!, go + 100, 900, linear);
    w.water(sc, c, go, 0.8);
    return { stands, grows: stands - 60 };
  },
};

// ---- The old man -----------------------------------------------------------------------------------

/** Two strokes, crossed: the first thing anyone paints, and the way one takes a word back. */
const crossed: Act = {
  marks: (c) => {
    const t = c.dark ? 0.62 : 0.36;
    return [
      ink(c, [{ p: [-0.36, 0.42, 0.05, 0.0, 0.0, 0.066, 0.38, -0.42, 0.036], tone: t, fade: t * 0.7, dry: 0.16, dryEnd: 0.5, wet: 0.5 }]),
      ink(c, [{ p: [0.38, 0.4, 0.05, 0.02, 0.0, 0.066, -0.38, -0.4, 0.036], tone: t, fade: t * 0.7, dry: 0.16, dryEnd: 0.5, wet: 0.5 }]),
      stain(c, { size: 0.6, tone: 0.65 }),
    ];
  },
  play(sc, c, m, { hero, victim }) {
    const { w } = c;
    const f = Math.sign(c.dx) || 1;
    const black = hero.color === 'b';
    const at = [260, 620 + c.held];
    const o = [[-0.4, 0.46, 0.42, -0.46], [0.42, 0.44, -0.42, -0.44]].map(([x0, y0, x1, y1], i) => {
      const p = [x0!, y0!, 0.062, 0, 0, 0.08, x1!, y1!, 0.045];
      const thin = [x0! + 0.05, y0! + 0.05, 0.01, 0.06, 0.06, 0.018, x1! + 0.05, y1! + 0.04, 0.008];
      const strokes: Stroke[] = black
        ? [{ p, tone: 3.6, fade: 2.6, dry: 0.08, dryEnd: 0.42, load: 0.5, when: [0, 1] }]
        : [{ p, kind: 'bare', tone: 0.12, dry: 0.02, dryEnd: 0.3, when: [0, 1] }, { p: thin, tone: 3.2, dry: 0.12, dryEnd: 0.45, when: [0.06, 1] }];
      sc.effect(at[i]!, () => w.sound.brush(0.45, 210));
      sc.tween(at[i]! - 150, 150, (u) => void (hero.lean = (i ? -0.1 : 0.1) * f * u), outQuad);
      return w.overlay(sc, strokes, c.x, c.y, at[i]!, 210, inOut);
    });
    const go = at[1]! + 210 + HOLD;
    dissolve(sc, victim, go, 420);
    o.forEach((q, i) => {
      sc.tween(go + 60, 420, (u) => void (q.tone = 1 - u), linear);
      sc.call(go + 500, () => w.lift(q));
      w.paintIn(sc, m[i]!, go, 300, linear);
    });
    w.paintIn(sc, m[2]!, go + 100, 900, linear);
    w.water(sc, c, go, 0.5);
    const stands = w.fly(sc, hero, c.beat.to, c.path, go + 180, { piece: 'k', hit: 360 });
    return { stands, grows: stands - 80 };
  },
};
/** He bows. The other one bows. When he looks up he is alone, and there is a pale place on the paper. */
const bow: Act = {
  marks: (c) => {
    const v = c.beat.victim?.type ?? c.beat.capture!.type;
    const face = c.w.faceOf(c.beat.capture!.id, v);
    // It lies as a shadow lies, long and flat along the ground: nobody should take it for somebody who still stands there.
    const ghost = figure(v, 'b').filter((s) => s.kind !== 'bare').map((s): Stroke => ({
      ...s, p: s.p.map((n, i) => (i % 3 === 0 ? s.p[i + 1]! * 1.0 - 0.5 : i % 3 === 1 ? -0.34 - s.p[i - 1]! * 0.3 : n * 0.55)), tone: 0.17, fade: 0.08, load: 0, dry: 0.36, dryEnd: 0.6, wet: 0.5,
    }));
    const m = ink(c, ghost);
    m.print!.face = face;
    return [stain(c, { size: 0.5, tone: 0.45, dy: 0.22 }), m];
  },
  play(sc, c, [damp, ghost], { hero, victim }) {
    const { w } = c;
    const f = Math.sign(c.dx) || 1;
    sc.tween(60, 420, (u) => { hero.lean = 0.3 * f * u; hero.stretch = 1 - 0.1 * u; }, inOut);
    sc.tween(420, 420, (u) => { victim.lean = -0.3 * f * u; victim.stretch = 1 - 0.1 * u; }, inOut);
    const go = 840 + HOLD * 2 + c.held;
    sc.tween(go, 620, (u) => { victim.tone = 1 - u; victim.dry = 0.4 * u; }, inOut);
    w.paintIn(sc, ghost!, go, 500, linear);
    w.paintIn(sc, damp!, go + 100, 700, linear);
    sc.tween(go + 420, 300, (u) => { hero.lean = 0.3 * f * (1 - u); hero.stretch = 0.9 + 0.1 * u; }, inOut);
    sc.effect(go, () => w.sound.bow(3, 2.2, 0.02));
    const stands = w.fly(sc, hero, c.beat.to, c.path, go + 640, { piece: 'k', hit: 380 });
    return { stands, grows: go + 700 };
  },
};

const ACTS: Record<PieceSymbol, [Act, Act]> = { p: [drop, thread], n: [fall, hooves], b: [slash, ripples], r: [sweep, walled], q: [turn, fan], k: [crossed, bow] };

/** In turn, so nobody does the same thing twice running; which one is first depends on the game. */
export function actFor(beat: Beat, before: readonly Beat[]): Act {
  if (beat.capture!.enPassant) return wind;
  const n = before.filter((b) => b.capture && !b.capture.enPassant && b.piece === beat.piece).length;
  const first = before.find((b) => b.capture) ?? beat;
  return ACTS[beat.piece][(n + first.ply + beat.piece.charCodeAt(0)) % 2]!;
}
export const heft = (beat: Beat) => pieceValue(beat.capture!.type);
