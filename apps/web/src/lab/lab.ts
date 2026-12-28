/**
 * Development only (not in the build). A world alone, with a clock that can be driven by hand, so
 * tools/film.mjs can photograph any moment exactly, however slow the machine is.
 * Open /lab.html?world=ink&live to play in it with the mouse.
 */
import {
  getPosition, getTimeline, legalTargets, makeMove, keyMoments, needsPromotion, newGame, tellStory,
  type Beat, type GameState, type Move, type Result, type Square,
} from '@chess/core';
import { Chess } from 'chess.js';
import { loadWorld } from '../worlds/registry';
import { Runner } from '../worlds/runner';
import type { Host, Marks, Pace, World, WorldId, WorldModule } from '../worlds/types';

const q = new URLSearchParams(location.search);
const live = q.has('live');
const root = document.getElementById('stage')!;
const none: Marks = { selected: null, targets: [], last: null, check: null, focus: null };

let world: World;
let mod: WorldModule;
let game: GameState = newGame();
let beats: Beat[] = [];
let timeline = getTimeline(game);
let runner: Runner | undefined;
let quality = Number(q.get('quality') ?? 1) as 0 | 1 | 2;
let audio: { ctx: AudioContext; out: AudioNode } | null = null;
const log: string[] = [];
// Counts what any world draws, whatever library it uses.
const drawn = { calls: 0, triangles: 0 };
for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const) {
  const proto = WebGL2RenderingContext.prototype as any;
  const real = proto[name];
  proto[name] = function (...a: number[]) {
    drawn.calls++;
    const count = name.startsWith('drawElements') ? a[1]! : a[2]!;
    const copies = name === 'drawElementsInstanced' ? a[4]! : name === 'drawArraysInstanced' ? a[3]! : 1;
    if (a[0] === 4) drawn.triangles += (count / 3) * copies;
    return real.apply(this, a);
  };
}
const inset = (q.get('insets') ?? '').split(',').map(Number);

const host: Host = {
  root,
  flipped: () => q.has('flipped'),
  motion: () => (q.has('calm') ? 'calm' : 'full'),
  // Defaults close to the real interface.
  insets: () => {
    if (inset.length === 4) return { top: inset[0]!, right: inset[1]!, bottom: inset[2]!, left: inset[3]! };
    return innerWidth < 700 ? { top: 96, right: 6, bottom: 170, left: 6 } : { top: 40, right: 40, bottom: 110, left: 40 };
  },
  quality: () => quality,
  wake: () => runner?.wake(),
  audio: () => audio,
  say: (line) => void log.push(`say: ${line}`),
  found: (secret) => void log.push(`found: ${secret}`),
};

function set(next: GameState) {
  game = next;
  timeline = getTimeline(game);
  beats = tellStory(timeline);
}
/** Accepts "e4 e5 Nf3" and an optional FEN. */
function load(sans: string, start?: string) {
  const chess = new Chess(start);
  const moves = sans.split(/\s+/).filter(Boolean).map((san) => {
    const m = chess.move(san);
    return { from: m.from, to: m.to, ...(m.promotion && { promotion: m.promotion }) } as Move;
  });
  set({ ...newGame(start), moves });
  return moves.length;
}
const lastMark = (ply: number): Marks => {
  const b = beats[ply - 1];
  return { ...none, last: b ? { from: b.from, to: b.to } : null, check: b?.check?.king ?? null };
};

const lab = {
  ready: false,
  log,
  load,
  count: () => beats.length,
  show(ply: number) {
    world.skip();
    world.show(timeline.pieces[ply]!, beats.slice(0, ply));
    world.mark(lastMark(ply));
  },
  play(ply: number, pace: Pace = 'full') {
    world.mark(lastMark(ply));
    world.play(beats[ply - 1]!, timeline.pieces[ply]!, pace);
  },
  arrive: (pace: Pace = 'full') => world.arrive(pace),
  end: (result: Result, pace: Pace = 'full') => world.end(result, pace),
  select(square: Square, ply = beats.length) {
    const g = { ...game, moves: game.moves.slice(0, ply) };
    const taken = new Set(timeline.pieces[ply]!.map((p) => p.square));
    world.mark({ ...lastMark(ply), selected: square, targets: legalTargets(g, square).map((s) => ({ square: s, capture: taken.has(s) })) });
  },
  shot: (s: Parameters<NonNullable<World['shot']>>[0]) => world.shot?.(s),
  poke: (x: number, y: number) => world.poke(x, y),
  world: () => world,
  drag: (at: Parameters<World['drag']>[0]) => world.drag(at),
  gesture: (...a: Parameters<NonNullable<World['gesture']>>) => world.gesture?.(...a),
  caption: () => keyMoments(beats).map((m) => `${m.ply} ${m.why}: ${mod.caption(m, beats)}`),
  story: () => beats.map((_, i) => `${i + 1}. ${beats[i]!.san}  ${mod.narrate(beats.slice(0, i + 1))}`),
  project: (s: Square) => world.project(s),
  squareAt: (x: number, y: number) => world.squareAt(x, y),
  busy: () => world.busy(),
  skip: () => world.skip(),
  /** Advances the world by ms in 60 fps steps, drawing only the last one unless told otherwise. */
  step(ms: number) {
    let left = ms;
    while (left > 0) {
      const dt = Math.min(left, 1000 / 60);
      world.frame(dt);
      left -= dt;
    }
  },
  narrate: (ply: number) => mod.narrate(beats.slice(0, ply)),
  poster: async () => (await world.poster()).toDataURL('image/jpeg', 0.9),
  /** Draw calls and triangles of one frame. */
  drawn() {
    world.resize(innerWidth, innerHeight, devicePixelRatio); // a resting world draws nothing
    drawn.calls = drawn.triangles = 0;
    world.frame(16);
    return { ...drawn };
  },
  /** Real frame times while a scene plays: draws as fast as the display allows. */
  measure: (ms: number) =>
    new Promise((resolve) => {
      const gaps: number[] = [];
      const work: number[] = [];
      let last = 0;
      const begin = performance.now();
      const tick = (now: number) => {
        if (last) gaps.push(now - last);
        const t = performance.now();
        world.frame(last ? Math.min(50, now - last) : 16);
        work.push(performance.now() - t);
        last = now;
        if (now - begin < ms) requestAnimationFrame(tick);
        else {
          gaps.sort((a, b) => a - b);
          work.sort((a, b) => a - b);
          const at = (l: number[], p: number) => Math.round(l[Math.floor(l.length * p)]! * 10) / 10;
          resolve({ frames: gaps.length, fps: Math.round((gaps.length / (now - begin)) * 1000), gap50: at(gaps, 0.5), gap95: at(gaps, 0.95), cpu50: at(work, 0.5), cpu95: at(work, 0.95) });
        }
      };
      requestAnimationFrame(tick);
    }),
};
(window as any).lab = lab;

const fit = () => {
  world.resize(innerWidth, innerHeight, devicePixelRatio);
  runner?.wake();
};

mod = await loadWorld((q.get('world') ?? 'breakfast') as WorldId);
document.documentElement.classList.add(mod.skin);
world = mod.create(host);
fit();
world.show(timeline.pieces[0]!, []);
addEventListener('resize', fit);
await document.fonts.ready;

if (live) {
  runner = new Runner(world, () => {
    if (quality) quality--;
    fit();
  });
  world.arrive('full');
  let selected: Square | null = null;
  const refresh = () => {
    if (selected) lab.select(selected);
    else world.mark(lastMark(beats.length));
    runner!.wake();
  };
  const attempt = (from: Square, to: Square) => {
    const next = makeMove(game, { from, to, ...(needsPromotion(game, from, to) && { promotion: 'q' as const }) });
    if (!next) return false;
    world.skip();
    set(next);
    selected = null;
    lab.play(beats.length, 'full');
    const line = mod.narrate(beats);
    if (line) console.log(line);
    const { status } = getPosition(game);
    if (status.kind !== 'playing') world.end(status.kind === 'checkmate' ? { winner: status.winner, reason: 'checkmate' } : { winner: null, reason: status.reason }, 'full');
    return true;
  };
  let press: { from: Square; x: number; y: number } | null = null;
  root.addEventListener('pointerdown', (e) => {
    if (!audio) {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      out.gain.value = 0.6;
      out.connect(ctx.destination);
      audio = { ctx, out };
    }
    const square = world.squareAt(e.clientX, e.clientY);
    if (square && selected && attempt(selected, square)) return runner!.wake();
    const mine = square && getPosition(game).pieces.some((p) => p.square === square && p.color === getPosition(game).turn);
    selected = mine ? square : null;
    if (mine) press = { from: square, x: e.clientX, y: e.clientY };
    else world.poke(e.clientX, e.clientY);
    refresh();
  });
  root.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) world.drag({ from: press.from, x: e.clientX, y: e.clientY });
    else if (!press) root.style.cursor = world.hover?.(e.clientX, e.clientY) ?? '';
    runner!.wake();
  });
  root.addEventListener('pointerup', (e) => {
    const to = press && world.squareAt(e.clientX, e.clientY);
    if (press && to && to !== press.from) attempt(press.from, to);
    world.drag(null);
    press = null;
    refresh();
  });
} else world.frame(16);
lab.ready = true;
