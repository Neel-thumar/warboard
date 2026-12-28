/** How they travel. Everybody lays the own line on the way, and nobody moves like another. */
import type { Beat, Gesture, PieceSymbol } from '@chess/core';
import { fileRank, type Actor, type G } from '../kit/flat';
import { clamp, inOut, linear, mix, outBack, outQuad, ring, thereAndBack, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { LEAD, howOf } from './captures';
import { FACE } from './map';
import { Track, drawTrain, type Pt } from './net';
import { clockFace } from './things';
import { CREAM, GREEN, INK, LINE, OCHRE, RED, STONE } from './pieces';
import { passenger } from './voice';
import { boxOf, type RailWorld } from './world';

const TIME: Record<PieceSymbol, [number, number]> = { p: [430, 130], n: [700, 0], b: [430, 70], r: [560, 55], q: [360, 45], k: [600, 0] };
/** How far along the way at time u. */
const GAIT: Record<PieceSymbol, (u: number, n: number) => number> = {
  // A handcar goes by strokes; a goods train is heavy; the express is gone before one looks.
  p: (u, n) => { const k = n * 2; return clamp(u - (Math.sin(u * k * Math.PI * 2) * 0.8) / (k * Math.PI * 2)); },
  n: (u) => u + Math.sin(u * Math.PI * 6) * 0.018,
  b: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  r: (u) => { const v = u ** 1.3; return v * v * (3 - 2 * v); },
  q: (u) => (u < 0.2 ? u * u * 2.6 : 1 - (1 - 0.104) * (1 - (u - 0.2) / 0.8) ** 2.5),
  k: (u) => u - Math.sin(u * Math.PI * 4) / (Math.PI * 4),
};

export function puff(w: RailWorld, s: Scene, t: number, at: () => { file: number; rank: number }, n = 3, up = 0.62) {
  for (let i = 0; i < n; i++) {
    let p: Pt | null = null;
    w.prop(s, t + i * 90, 620, (g, u) => {
      const { cell } = w.place;
      if (!p) { const c = w.at(at()); p = { x: c.x + cell * (0.1 + i * 0.03), y: c.y - cell * (up - 0.14) }; }
      g.globalAlpha = (1 - u) ** 0.8; g.beginPath(); g.arc(p.x + u * cell * 0.22, p.y - u * cell * 0.34, cell * (0.05 + u * 0.12), 0, 7);
      g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = Math.max(1, cell * 0.022); g.stroke();
    }, true);
  }
}

export function move(w: RailWorld, s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }): number {
  const brisk = pace === 'brisk', leg = w.fresh[0]!, snd = w.sound;
  if (w.calm) {
    const wait = beat.capture ? (brisk ? 160 : 520) : 0, dur = brisk ? 240 : 620;
    w.fade(s, a, beat.to, wait, dur);
    s.tween(wait, dur, (_, u) => { w.grow = u; }, linear);
    s.effect(wait + dur * 0.6, () => snd.clack(0.5));
    w.arrival = wait + dur;
    return 0;
  }
  const way = new Track(leg.way, 0.34), n = Math.max(1, Math.round(Math.max(Math.abs(leg.way[0]!.x - leg.way.at(-1)!.x), Math.abs(leg.way[0]!.y - leg.way.at(-1)!.y))));
  const [tf, tr] = fileRank(beat.to), type = beat.piece;
  w.byHand = from.held;
  if (from.held) {
    // The hand has brought it already: only the line has to follow.
    s.tween(0, 90, (v) => { a.file = mix(from.file, tf, v); a.rank = mix(from.rank, tr, v); a.lift = 0.5 * (1 - v); }, outQuad);
    const dur = brisk ? 220 : 380 + n * 24;
    s.tween(20, dur, (v) => { w.grow = v; }, inOut);
    train(w, s, beat, 20, dur);
    s.effect(70, () => snd.clack(0.7));
    w.arrival = 95;
    return beat.capture ? 40 : 95;
  }
  if (beat.castle && !brisk) return 0; // King and rook move as one (castle).
  const slow = pace === 'film' ? 1.25 : 1, [base, each] = TIME[type], dur = brisk ? 230 : Math.min(860, base + each * n) * slow;
  const lead = beat.capture ? LEAD[howOf(beat, w.past)] * (brisk ? 0.12 : 1) + (beat.facts.includes('firstBlood') && !brisk ? 200 : 0) : 0;
  const t = Math.max(0, lead - dur * 0.62), side = w.sideways(leg.way[0]!.x, leg.way.at(-1)!.x), still = leg.way[0]!.x === leg.way.at(-1)!.x;
  if (!brisk) survey(w, s, beat, t + dur * 0.5);
  s.tween(t, dur, (_, u) => {
    const v = u >= 1 ? 1 : GAIT[type](u, n), p = way.at(v * way.length), arc = Math.sin(Math.PI * u);
    a.file = u >= 1 ? tf : p.x; a.rank = u >= 1 ? tr : p.y; w.grow = v;
    a.lift = a.lean = 0; a.sx = a.sy = 1;
    if (u >= 1) return;
    if (type === 'p') { a.lean = Math.sin(u * n * 4 * Math.PI) * 0.09; a.lift = 0.05; }
    if (type === 'n') { const h = Math.abs(Math.sin(u * Math.PI * 3)); a.lift = h * 0.34; a.lean = Math.cos(u * Math.PI * 6) * 0.1 * arc; a.sy = 1 + (h - 0.5) * 0.06; }
    if (type === 'b') { a.lean = arc * 0.13 * side; a.own.act = 1; }
    if (type === 'r') { a.lean = -side * (still ? 0 : 0.05) * arc + Math.sin(u * 42) * 0.012 * (1 - u); a.lift = 0.02; }
    if (type === 'q') { a.lean = side * (still ? 0 : 0.11) * arc; a.sy = 1 - 0.05 * arc; a.sx = 1 + 0.04 * arc; }
    if (type === 'k') { a.lift = 0.07 * Math.abs(Math.sin(u * Math.PI * 2)); a.lean = Math.sin(u * Math.PI * 2) * 0.035; }
  }, linear);
  s.call(t + dur + 1, () => { a.own.act = 0; });
  train(w, s, beat, t, dur);
  if (!brisk) {
    // What arrives heavily settles; what arrives lightly nods.
    const heavy = type === 'r' ? 0.07 : type === 'q' || type === 'n' ? 0.045 : 0.025;
    s.tween(t + dur + 2, 190, (_, u) => { const v = Math.sin(Math.PI * u) * (1 - u); a.sy = 1 - heavy * v * 2; a.sx = 1 + heavy * v; if (u >= 1) a.sx = a.sy = 1; }, linear);
    if (type === 'n') { puff(w, s, t + 60, () => a, 4); for (const k of [0.17, 0.5, 0.83]) s.effect(t + dur * k + 60, () => snd.hoof()); }
    if (type === 'q') s.effect(t, () => snd.whistle(0.35, 1.2));
    if (type === 'r') s.effect(t, () => snd.steam(0.25));
    if (type === 'b') s.effect(Math.max(0, t - 40), () => snd.arm());
    if (type === 'p') for (let i = 0; i < Math.min(4, n * 2); i++) s.effect(t + (dur * i) / (n * 2), () => snd.squeak());
    if (type !== 'p' && type !== 'n') for (let i = 0; i < Math.min(5, n + 1); i++) s.effect(t + (dur * (i + 0.6)) / (n + 1), () => snd.rail(type === 'r' ? 0.4 : 0.24));
  }
  s.effect(t + dur, () => snd.clack(type === 'r' || type === 'k' ? 0.9 : 0.6));
  w.arrival = t + dur;
  return beat.capture ? (howOf(beat, w.past) === 'shunt' ? t + dur * 0.62 : 120 * (brisk ? 0.2 : 1)) : w.arrival;
}

/** First somebody draws where the line will go: thin, dashed. */
function survey(w: RailWorld, s: Scene, beat: Beat, dur: number) {
  const leg = w.fresh[0]!;
  w.prop(s, 0, Math.max(120, dur), (g, u) => {
    const { view } = w, t = new Track(leg.pts.map(view.to), view.cell * 0.34);
    g.globalAlpha = u < 0.8 ? 0.7 : (1 - u) * 3.5;
    g.strokeStyle = LINE[beat.piece]; g.lineWidth = Math.max(1.2, view.cell * 0.03); g.setLineDash([view.cell * 0.09, view.cell * 0.07]);
    g.beginPath(); t.trace(g, t.length * clamp(u * 3.4)); g.stroke();
  });
}
/** What carries them. It runs a little ahead, so that one sees it before the piece covers it. */
function train(w: RailWorld, s: Scene, beat: Beat, t: number, dur: number) {
  const legs = w.fresh, kind = beat.piece, color = beat.color;
  w.prop(s, t, dur + 150, (g, u) => {
    const { view } = w, { cell } = view, gone = 1 - clamp((u * (dur + 150) - dur) / 150);
    legs.forEach((leg, i) => {
      const k = new Track(leg.pts.map(view.to), cell * 0.34), d = k.length * w.grow, ty = i ? 'r' : kind;
      if (ty === 'p') return handcar(g, k, d, cell, u * Math.round(k.length / cell) * Math.PI * 4, gone);
      if (ty === 'n') return;
      if (ty === 'b') {
        // An incline: while one car goes up, the other comes down.
        const o = { n: 1, color, trim: GREEN, long: 0.42, wide: 0.22 };
        drawTrain(g, k, k.length - d + cell * 0.21, cell, o, gone * clamp(u * 5) * 0.9);
        return drawTrain(g, k, d + cell * 0.52, cell, o, gone);
      }
      if (ty === 'k') return drawTrain(g, k, d + cell * 0.55, cell, { n: 3, color, trim: OCHRE, long: 0.3, wide: 0.2 }, gone);
      drawTrain(g, k, d + cell * (ty === 'q' ? 0.8 : 0.6), cell, ty === 'q' ? { n: 5, color, trim: RED, long: 0.3, wide: 0.17, lamps: 'white' } : { n: 5, color, trim: LINE.r, long: 0.26, wide: 0.21, open: true }, gone);
    });
  });
}
function handcar(g: G, k: Track, d: number, cell: number, swing: number, alpha: number) {
  const p = k.at(clamp(d + cell * 0.1, 0, k.length)), q = cell * 0.3;
  g.save(); g.globalAlpha *= alpha; g.translate(p.x, p.y); g.rotate(p.a);
  g.fillStyle = '#b9a98a'; g.strokeStyle = INK; g.lineWidth = Math.max(1.2, cell * 0.03);
  g.beginPath(); g.roundRect(-q, -cell * 0.12, q * 2, cell * 0.24, 2); g.fill(); g.stroke();
  g.fillStyle = INK; for (const x of [-0.7, 0.7]) for (const y of [-1, 1]) { g.beginPath(); g.arc(x * q, y * cell * 0.13, cell * 0.045, 0, 7); g.fill(); }
  // The beam goes up and down: from above it becomes longer and shorter.
  const l = q * (1.35 + Math.sin(swing) * 0.3);
  g.lineWidth = cell * 0.045; g.lineCap = 'round'; g.beginPath(); g.moveTo(-l, 0); g.lineTo(q * 2.7 - l, 0); for (const e of [-l, q * 2.7 - l]) { g.moveTo(e, -cell * 0.1); g.lineTo(e, cell * 0.1); } g.stroke();
  g.restore();
}

/** Two trains change platforms: each runs in on the other's track, and the turntable puts it right. */
export function castle(w: RailWorld, s: Scene, rook: Actor, beat: Beat, pace: Pace) {
  const king = w.actors.get(beat.id)!, [kf, r] = fileRank(beat.to), [rf] = fileRank(beat.castle!.to), snd = w.sound;
  if (w.calm) { w.fade(s, rook, beat.castle!.to, 0, pace === 'brisk' ? 240 : 620); return; }
  if (pace === 'brisk' || w.byHand) {
    const f = rook.file;
    s.tween(60, 240, (v, u) => { rook.file = mix(f, rf, v); rook.lift = u >= 1 ? 0 : 0.3 * Math.sin(Math.PI * u); }, inOut);
    s.effect(300, () => snd.clack(0.8));
    w.arrival = Math.max(w.arrival, 300);
    return;
  }
  const k = pace === 'film' ? 1.25 : 1, k0 = king.file, r0 = rook.file, m = (kf + rf) / 2, half = Math.abs(kf - rf) / 2, run = 560 * k, turn = 760 * k, t1 = run + 90;
  s.tween(0, run, (v) => { king.file = mix(k0, rf, v); rook.file = mix(r0, kf, v); w.grow = v * 0.5; }, inOut);
  s.tween(t1, turn, (v, u) => {
    const a = v * Math.PI, dir = rf < kf ? 1 : -1;
    king.file = u >= 1 ? kf : m - Math.cos(a) * half * dir; king.rank = u >= 1 ? r : r + Math.sin(a) * half * (r === 0 ? 1 : -1) * 0.9;
    rook.file = u >= 1 ? rf : m + Math.cos(a) * half * dir; rook.rank = u >= 1 ? r : r - Math.sin(a) * half * (r === 0 ? 1 : -1) * 0.9;
    w.grow = 0.5 + v * 0.5;
  }, inOut);
  w.prop(s, 0, t1 + turn + 260, (g, u) => {
    const { cell } = w.place, c = w.at({ file: m, rank: r }), ms = u * (t1 + turn + 260), a = inOut(clamp((ms - t1) / turn)) * Math.PI;
    g.globalAlpha = Math.min(clamp(ms / 160), clamp((t1 + turn + 260 - ms) / 240));
    g.translate(c.x, c.y);
    g.beginPath(); g.arc(0, 0, cell * 0.92, 0, 7); g.fillStyle = '#ddd5bf'; g.fill(); g.strokeStyle = INK; g.lineWidth = cell * 0.045; g.stroke();
    g.lineWidth = Math.max(1, cell * 0.018); g.beginPath(); g.arc(0, 0, cell * 0.82, 0, 7); g.stroke();
    g.rotate(a); g.fillStyle = CREAM; g.fillRect(-cell * 0.9, -cell * 0.17, cell * 1.8, cell * 0.34);
    g.lineWidth = Math.max(1.2, cell * 0.03); for (const y of [-0.17, -0.07, 0.07, 0.17]) { g.beginPath(); g.moveTo(-cell * 0.9, y * cell); g.lineTo(cell * 0.9, y * cell); g.stroke(); }
    g.beginPath(); g.arc(0, 0, cell * 0.08, 0, 7); g.fillStyle = OCHRE; g.fill(); g.stroke();
  });
  s.effect(0, () => snd.bell(1, 0.4)); s.effect(run, () => snd.clack(0.8)); s.effect(t1, () => snd.grind(turn / 1000)); s.effect(t1 + turn, () => { snd.clack(1); snd.clack(0.5, 0.08); });
  w.arrival = t1 + turn;
}

// ------------------------------------------------------------------ touched, and silent signs
/** A small thing of its own for each of them. */
export function answer(w: RailWorld, a: Actor) {
  const s = w.ambient(), snd = w.sound, n = w.yard.count(a.id), calm = w.calm;
  const act = (ms: number, t = 0) => { s.call(t, () => { a.own.act = 1; w.dirty = true; }); s.call(t + ms, () => { a.own.act = 0; w.dirty = true; }); };
  const sway = (by: number, ms: number, c = 2) => { if (!calm) s.tween(0, ms, (v, u) => { a.lean = u >= 1 ? 0 : v * by; }, ring(c, 2.5)); };
  if (a.type === 'p') { act(900); sway(0.2, 1100, 3); snd.squeak(); }
  if (a.type === 'r') { act(130); act(130, 260); act(500, 520); snd.tick(); s.effect(260, () => snd.tick()); s.effect(520, () => snd.bell(1, 0.3)); }
  if (a.type === 'n') {
    snd.steam(0.35);
    if (!calm) { puff(w, s, 0, () => a, 4); s.tween(0, 520, (v, u) => { a.lift = 0.1 * Math.abs(Math.sin(u * Math.PI * 2)); a.lean = u >= 1 ? 0 : -0.08 * Math.sin(u * Math.PI * 2); if (u >= 1) a.lift = 0; }, linear); }
    s.effect(130, () => snd.hoof()); s.effect(390, () => snd.hoof());
    if (n === 4) { coal(w, s, a); return w.yard.find('oats', 'The iron horse has been given a bucket of coal. It has eaten the bucket.'); }
  }
  if (a.type === 'b') { act(700); snd.arm(); s.effect(700, () => snd.arm()); }
  if (a.type === 'q') { act(620); snd.whistle(0.5, a.color === 'w' ? 1.12 : 0.9); if (!calm) { s.tween(0, 620, (v) => { a.sy = 1 + 0.06 * v; a.sx = 1 - 0.03 * v; }, thereAndBack); puff(w, s, 60, () => a, 3, 0.7); } }
  if (a.type === 'k') {
    // He looks at his watch. He always looks at his watch.
    snd.tick(); s.effect(300, () => snd.tick()); s.effect(600, () => snd.tick());
    w.prop(s, 0, 1500, (g, u) => {
      const b = boxOf(w, a), r = b.cell * 0.21, up = calm ? 1 : outBack(1.4)(clamp(u * 6)), x = b.x + b.cell * 0.42, y = b.y - b.cell * 0.66 * up;
      g.globalAlpha = Math.min(1, (1 - u) * 6); clockFace(g, x, y, r, Math.floor(w.yard.minutes()), null);
    }, true);
  }
  if (n % 3 === 2) w.host.say(passenger(a.id, a.type, Math.floor(n / 3)));
}
function coal(w: RailWorld, s: Scene, a: Actor) {
  w.prop(s, 0, 2200, (g, u) => {
    const b = boxOf(w, a), c = b.cell, x = b.x - c * 0.33, y = b.y + c * 0.03, eaten = clamp((u - 0.45) * 3);
    g.globalAlpha = Math.min(1, u * 8) * (1 - eaten); g.translate(x, y); g.scale(1 - eaten * 0.5, 1 - eaten * 0.5);
    g.beginPath(); g.moveTo(-c * 0.13, -c * 0.2); g.lineTo(c * 0.13, -c * 0.2); g.lineTo(c * 0.09, 0); g.lineTo(-c * 0.09, 0); g.closePath(); g.fillStyle = STONE; g.fill(); g.strokeStyle = INK; g.lineWidth = c * 0.03; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = INK; for (const i of [-1, 0, 1]) { g.beginPath(); g.arc(i * c * 0.07, -c * 0.215 - (i ? 0 : c * 0.03), c * 0.052, 0, 7); g.fill(); }
  }, true);
}
/** A flag from the platform. */
export function gesture(w: RailWorld, k: Actor, what: Gesture) {
  const s = w.ambient(), color = { greet: CREAM, salute: GREEN, laugh: OCHRE, gasp: RED }[what], word = { greet: '', salute: '', laugh: 'HA', gasp: '!' }[what], snd = w.sound;
  if (!w.calm) {
    if (what === 'greet') s.tween(0, 900, (v) => { k.lean = 0.16 * v; }, thereAndBack);
    if (what === 'salute') s.tween(0, 800, (v) => { k.lift = 0.16 * v; }, thereAndBack);
    if (what === 'laugh') s.tween(0, 900, (_, u) => { k.lift = u >= 1 ? 0 : 0.09 * Math.abs(Math.sin(u * Math.PI * 4)); k.lean = u >= 1 ? 0 : 0.05 * Math.sin(u * Math.PI * 8); }, linear);
    if (what === 'gasp') s.tween(0, 700, (v, u) => { k.sy = u >= 1 ? 1 : 1 + 0.12 * v; k.sx = u >= 1 ? 1 : 1 - 0.07 * v; }, thereAndBack);
  }
  if (what === 'greet') snd.bell(1, 0.35); if (what === 'salute') snd.whistle(0.3, 1.3); if (what === 'laugh') snd.bell(3, 0.25); if (what === 'gasp') snd.arm();
  w.prop(s, 0, 1300, (g, u) => {
    const b = boxOf(w, k), c = b.cell, wave = w.calm ? 0 : Math.sin(u * 16) * 0.16;
    g.globalAlpha = Math.min(1, u * 9, (1 - u) * 7); g.translate(b.x + c * 0.3, b.y - c * 0.18); g.rotate(0.3 + wave);
    g.strokeStyle = INK; g.lineWidth = c * 0.045; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -c * 0.62); g.stroke();
    g.beginPath(); g.moveTo(0, -c * 0.62); g.lineTo(c * 0.42, -c * 0.58); g.lineTo(c * 0.42, -c * 0.31); g.lineTo(0, -c * 0.33); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = c * 0.03; g.lineJoin = 'round'; g.stroke();
    if (word) { g.fillStyle = what === 'gasp' ? CREAM : INK; g.font = `800 ${c * 0.2}px ${FACE}`; g.textAlign = 'center'; g.fillText(word, c * 0.21, -c * 0.385); }
  }, true);
}
