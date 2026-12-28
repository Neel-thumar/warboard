/** The first train of the evening, tickets, signals, and the ways in which a service can end. */
import type { Beat, PieceSymbol, Result, ResultReason } from '@chess/core';
import { fileRank, type Actor, type G } from '../kit/flat';
import { clamp, inOut, inQuad, linear, outBack, outCubic, outQuad, ring, thereAndBack, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { puff } from './acts';
import { FACE } from './map';
import { Track, drawTrain } from './net';
import { CREAM, GREEN, INK, OCHRE, RED, STONE } from './pieces';
import { boxOf, type RailWorld } from './world';

/** Two trains go past, and put everybody down where they belong. */
export function arrive(w: RailWorld, s: Scene, actors: Actor[], pace: Pace) {
  const k = pace === 'brisk' ? 0.55 : 1, dur = 1500 * k, snd = w.sound;
  for (const a of actors) a.alpha = 0;
  w.prop(s, 0, dur + 250, (g, u) => {
    const ms = u * (dur + 250), { cell } = w.place;
    for (const [rank, way] of [[0.5, 1], [6.5, -1]] as const) {
      const t = new Track([{ file: way > 0 ? -1.5 : 8.5, rank }, { file: way > 0 ? 8.5 : -1.5, rank }].map((p) => w.at(p)));
      g.save(); g.globalAlpha = clamp(Math.min((ms - 40) / 120, (dur + 250 - ms) / 240));
      g.strokeStyle = way > 0 ? RED : INK; g.lineWidth = Math.max(2, cell * 0.06); g.beginPath(); t.trace(g, clamp((ms / dur) * 1.25) * t.length); g.stroke();
      g.beginPath(); g.rect(w.place.x, 0, cell * 8, w.H); g.clip();
      drawTrain(g, t, (ms / dur) * (t.length + cell * 2.4), cell, { n: 6, color: way > 0 ? 'w' : 'b', trim: way > 0 ? RED : OCHRE, long: 0.36, wide: 0.24, lamps: 'red' });
      g.restore();
    }
  });
  for (const a of actors) {
    const white = a.rank < 3.5, pos = white ? a.file : 7 - a.file, t = ((pos + 1.2) / 10.6) * dur + (a.type === 'p' ? 30 : 0);
    s.tween(t, 230 * k, (_, u) => { a.alpha = clamp(u * 3); const v = outBack(1.6)(u); a.sx = a.sy = 0.7 + 0.3 * v; a.lift = 0.26 * (1 - v); if (u >= 1) { a.lift = 0; a.sx = a.sy = 1; } }, linear);
    if (white && a.type !== 'p') s.effect(t + 120 * k, () => snd.rail(0.22));
  }
  s.effect(0, () => snd.chime());
}

/** A small signal stands up beside the king, and its arm goes to danger. */
export function check(w: RailWorld, s: Scene, king: Actor, beat: Beat, t: number, pace: Pace) {
  const brisk = pace === 'brisk', snd = w.sound, dur = brisk ? 420 : 1250, twice = beat.facts.includes('doubleCheck');
  w.prop(s, t, dur, (g, u) => {
    const { x, y, cell: c } = boxOf(w, king), ms = u * dur, up = w.calm ? 1 : outBack(1.3)(clamp(ms / 130)), arm = w.calm ? 1 : clamp((ms - 130) / 110);
    g.globalAlpha = Math.min(1, ms / (w.calm ? 300 : 60), (dur - ms) / 180);
    for (const side of twice ? [1, -1] : [1]) signal(g, x + side * c * 0.42, y + c * 0.06, c * 1.12 * up, (1 - outQuad(arm)) * -0.75, arm >= 1, side);
  }, true);
  s.effect(t + 40, () => snd.arm()); s.effect(t + 180, () => snd.bell(twice ? 4 : 2, 0.5));
  if (!w.calm) s.tween(t + 200, brisk ? 200 : 420, (v, u) => { king.lean = u >= 1 ? 0 : v * 0.07; }, ring(2.5, 2.5));
}
function signal(g: G, x: number, y: number, h: number, angle: number, red: boolean, side: number) {
  g.save(); g.translate(x, y); g.scale(side, 1); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = CREAM; g.lineWidth = h * 0.13; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.stroke();
  g.strokeStyle = INK; g.lineWidth = h * 0.06; g.stroke();
  g.translate(0, -h * 0.86); g.rotate(angle);
  g.beginPath(); g.moveTo(-h * 0.06, -h * 0.075); g.lineTo(h * 0.46, -h * 0.075); g.lineTo(h * 0.4, 0); g.lineTo(h * 0.46, h * 0.075); g.lineTo(-h * 0.06, h * 0.075); g.closePath();
  g.lineWidth = h * 0.09; g.strokeStyle = CREAM; g.stroke(); g.fillStyle = RED; g.fill(); g.lineWidth = h * 0.035; g.strokeStyle = INK; g.stroke();
  g.fillStyle = CREAM; g.fillRect(h * 0.25, -h * 0.07, h * 0.055, h * 0.14);
  g.beginPath(); g.arc(-h * 0.02, 0, h * 0.075, 0, 7); g.fillStyle = red ? '#c8402f' : GREEN; g.fill(); g.stroke();
  g.restore();
}

const CLASS: Record<string, string> = { q: 'QUEEN', r: 'ROOK', b: 'BISHOP', n: 'KNIGHT' };
/** The ticket is punched, and is good for something better. */
export function promote(w: RailWorld, s: Scene, a: Actor, beat: Beat, t: number, pace: Pace) {
  const to = beat.promotion!, snd = w.sound, turn = (at: number, d: number) => {
    if (w.calm) { s.tween(at, d, (v) => { a.alpha = 1 - v; }, linear); s.call(at + d + 1, () => { a.type = to; }); s.tween(at + d + 2, d, (v) => { a.alpha = v; }, linear); return; }
    s.tween(at, d, (v) => { a.sx = Math.max(0.02, 1 - v); }, inQuad); s.call(at + d + 1, () => { a.type = to; }); s.tween(at + d + 2, d, (v) => { a.sx = v; }, outQuad);
  };
  if (pace === 'brisk') { turn(t, 110); s.effect(t + 100, () => { snd.punch(); snd.flap(3); }); return; }
  const punch = t + 560, flip = punch + 330;
  if (!w.calm && pace !== 'film') { w.look_(s, t, 420, w.at({ file: a.file, rank: a.rank }), 1.35); w.look_(s, flip + 900, 480, null); }
  w.prop(s, t, flip - t + 1000, (g, u) => {
    const ms = u * (flip - t + 1000), { cell } = w.place, c = w.at({ file: Number(beat.to.charCodeAt(0) - 97), rank: Number(beat.to[1]) - 1 });
    const below = c.y < w.place.y + cell * 4 ? 1 : -1, W = cell * 1.9, H = cell * 0.98, x = clamp(c.x, w.place.x + W / 2, w.place.x + cell * 8 - W / 2), v = w.calm ? 1 : outBack(1.1)(clamp(ms / 240));
    const y = c.y + below * (cell * 1.12 + (1 - v) * cell * 0.5);
    g.globalAlpha = Math.min(clamp(ms / 160), clamp((flip - t + 1000 - ms) / 260));
    const done = ms >= punch - t, bite = clamp(1 - Math.abs(ms - (punch - t)) / 90);
    ticket(g, x - W / 2, y - H / 2 + bite * cell * 0.03, W, H, done ? ['UPGRADED', CLASS[to]!, 'first class'] : ['SINGLE', 'PAWN', 'third class'], done ? [[0.86, 0.3]] : [], beat.color === 'w' ? RED : INK);
  }, true);
  s.effect(t, () => snd.paper()); s.effect(punch, () => snd.punch()); s.effect(flip + 60, () => snd.flap(6));
  turn(flip, 170);
  const f = flip + 350;
  if (w.calm) { s.effect(f, () => snd.chime()); return; }
  if (to === 'q') { s.effect(f, () => snd.whistle(0.7, 1.1)); puff(w, s, f, () => a, 5, 0.7); s.tween(f, 420, (v) => { a.sy = 1 + 0.12 * v; a.lift = 0.1 * v; }, thereAndBack); }
  if (to === 'n') { puff(w, s, f, () => a, 4); for (const i of [0, 1, 2]) s.effect(f + 130 + i * 160, () => snd.hoof()); s.tween(f, 520, (_, u) => { a.lift = u >= 1 ? 0 : 0.22 * Math.abs(Math.sin(u * Math.PI * 3)); a.lean = u >= 1 ? 0 : -0.12 * Math.sin(u * Math.PI * 3); }, linear); }
  if (to === 'r') { for (const i of [0, 1, 2]) s.effect(f + i * 140, () => snd.thud()); s.tween(f, 440, (_, u) => { const k = Math.min(3, Math.floor(u * 3) + 1); a.sy = u >= 1 ? 1 : 0.7 + k * 0.1 + 0.04 * Math.sin((u * 3 % 1) * Math.PI); }, linear); }
  if (to === 'b') { s.call(f, () => { a.own.act = 1; }); s.call(f + 420, () => { a.own.act = 0; }); s.effect(f, () => snd.arm()); s.effect(f + 420, () => snd.arm()); }
}
/** An Edmondson card: small, thick, and clipped. `holes` in parts of its size. */
export function ticket(g: G, x: number, y: number, W: number, H: number, [head, name, foot]: string[], holes: readonly (readonly [number, number])[], accent = RED) {
  const n = W / 100;
  g.save(); g.translate(x, y); g.beginPath(); g.roundRect(0, 0, W, H, n * 4);
  for (const [a, b] of holes) { g.moveTo(a * W + n * 5, b * H); g.arc(a * W, b * H, n * 5, 0, 7, true); }
  g.fillStyle = '#e9d9b0'; g.fill('evenodd'); g.strokeStyle = INK; g.lineWidth = Math.max(1.2, n * 1.6); g.stroke();
  g.fillStyle = accent; g.fillRect(n * 6, H * 0.3, W - n * 12, n * 1.8);
  g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.font = `600 ${n * 9.5}px ${FACE}`; g.fillText(head!, n * 7, H * 0.235);
  g.font = `800 ${n * 21}px ${FACE}`; const k = Math.min(1, (W - n * 14) / g.measureText(name!).width); g.font = `800 ${n * 21 * k}px ${FACE}`; g.fillText(name!, n * 6.5, H * 0.66);
  g.font = `500 ${n * 10}px ${FACE}`; g.fillText(foot!, n * 7, H * 0.88);
  g.restore();
}

const WORDS: Record<ResultReason, string> = {
  agreement: 'TIMETABLE SUSPENDED BY AGREEMENT', stalemate: 'HELD AT A RED SIGNAL', repetition: 'CIRCLE SERVICE ONLY', 'fifty-move': 'NOTHING TO REPORT ON ANY LINE',
  material: 'NOT ENOUGH ROLLING STOCK', timeout: 'NO CREW AVAILABLE', resign: 'NO CREW AVAILABLE', checkmate: '',
};
export function end(w: RailWorld, s: Scene, result: Result, king: Actor | undefined, t: number, pace: Pace) {
  const snd = w.sound, k = pace === 'instant' ? 0.01 : pace === 'brisk' ? 0.52 : 1, calm = w.calm;
  /** The actors are set anew when the last move ends. */
  const him = () => (king ? w.actors.get(king.id) : undefined);
  /** The finished map: every line in full print, as nobody else has it. */
  const print = (at: number) => {
    s.tween(at, 1000 * k, (v) => { w.printed = v; w.night = Math.min(w.night, 1 - v); }, inOut);
    s.call(at + 1000 * k, () => { w.out = 0; w.printed = 1; w.night = 0; });
    s.effect(at + 200 * k, () => snd.chime());
  };
  if (!result.winner || !king) {
    const text = WORDS[result.reason];
    if (!calm && pace !== 'instant') {
      if (result.reason === 'repetition') w.prop(s, t, 2300 * k, (g, u) => {
        // Round and round. Somebody has fallen asleep in the second car.
        const { cell } = w.place, c = w.at({ file: 3.5, rank: 3.5 }), r = cell * 1.5, ring_ = new Track(Array.from({ length: 65 }, (_, i) => ({ x: c.x + Math.sin((i / 32) * Math.PI) * r, y: c.y - Math.cos((i / 32) * Math.PI) * r })).concat(Array.from({ length: 64 }, (_, i) => ({ x: c.x + Math.sin(((i + 1) / 32) * Math.PI) * r, y: c.y - Math.cos(((i + 1) / 32) * Math.PI) * r }))));
        g.globalAlpha = Math.min(1, u * 8, (1 - u) * 6); g.strokeStyle = OCHRE; g.lineWidth = cell * 0.08; g.beginPath(); g.arc(c.x, c.y, r, 0, 7); g.stroke();
        drawTrain(g, ring_, ring_.length * (0.2 + 0.78 * inOut(u)), cell, { n: 4, color: 'w', trim: OCHRE });
      });
      else if (result.reason === 'stalemate') { const m = w.past.at(-1), side = m?.color === 'w' ? 'b' : 'w'; for (let i = 0; i < 8; i++) {
        w.prop(s, t + i * 110 * k, (2300 - i * 110) * k, (g, u) => {
          const o = w.king(side); if (!o) return;
          const a = (i / 8) * Math.PI * 2 - Math.PI / 2, { cell } = w.place, c = w.at(o), p = { x: c.x + Math.cos(a) * cell * 0.74, y: c.y + Math.sin(a) * cell * 0.74 };
          g.globalAlpha = Math.min(1, u * 12, (1 - u) * 6); g.beginPath(); g.arc(p.x, p.y, cell * 0.1, 0, 7); g.fillStyle = '#c8402f'; g.fill(); g.strokeStyle = CREAM; g.lineWidth = cell * 0.05; g.stroke(); g.strokeStyle = INK; g.lineWidth = cell * 0.025; g.stroke();
        }, true);
        s.effect(t + i * 110 * k, () => snd.tick());
      } }
      else {
        // Two trains meet, stop buffer to buffer, and nobody backs up. The kings take it well.
        w.prop(s, t, 2300 * k, (g, u) => {
          const { x, y, cell } = w.place, m = y + cell * 4, v = outCubic(clamp(u * 2.1));
          g.globalAlpha = Math.min(1, u * 9, (1 - u) * 6);
          for (const d of [1, -1]) { const q = new Track([{ x: x + cell * (4 - d * 4), y: m }, { x: x + cell * 4 - d * 2, y: m }]); g.strokeStyle = STONE; g.lineWidth = cell * 0.06; g.beginPath(); q.trace(g); g.stroke(); drawTrain(g, q, q.length * v, cell, { n: 5, color: d > 0 ? 'w' : 'b', trim: d > 0 ? RED : OCHRE, long: 0.4, wide: 0.26 }); }
        }, true);
        s.effect(t, () => snd.whistle(0.4, 1.2)); s.effect(t + 200 * k, () => snd.whistle(0.4, 0.9)); s.effect(t + 1050 * k, () => snd.buffers());
      }
      for (const c of ['w', 'b'] as const) s.tween(t + 1100 * k, 900 * k, (v) => { const a = w.king(c); if (a) a.lean = 0.14 * v; }, thereAndBack);
    }
    const p = t + 2100 * k;
    s.call(p, () => { w.strip = { text, k: calm ? 1 : 0, at: calm ? 1 : 0 }; w.yard.stop(); });
    if (!calm) { s.tween(p + 1, 480 * k, (v) => { if (w.strip) w.strip.k = v; }, inOut); s.tween(p + 1800 * k, 600 * k, (v) => { if (w.strip) w.strip.at = v; }, inOut); }
    s.effect(p + 20, () => snd.paper());
    print(p + 2000 * k);
    return;
  }

  const late = result.reason === 'timeout', gives = result.reason === 'resign', loser = king.color;
  // The last train leaves. It starts where the king is standing, and he is not on it.
  const dep = t + (gives ? 500 : 250) * k, run = 2100 * k;
  let way: Track | null = null;
  const route = () => {
    const a = him() ?? king, { x, cell } = w.place, c = w.at(a), left = c.x < x + cell * 4, r = c.y + cell * 0.36, e = left ? w.W + 60 : -60;
    return new Track([{ x: left ? -cell * 1.5 : w.W + cell * 1.5, y: r }, { x: e, y: r }]);
  };
  if (!calm && pace !== 'instant') w.prop(s, dep, run, (g, u) => {
    way ??= route();
    const { cell } = w.place, c = w.at(him() ?? king), stop = Math.abs(c.x - way.pts[0]!.x) + cell * 0.9;
    // In, a short stop, and out: resigning or beaten, he sees it off; too late, it does not even stop.
    const d = late ? way.length * inOut(u) * 1.3 : u < 0.34 ? stop * outQuad(u / 0.34) : u < 0.48 ? stop : stop + (way.length + cell * 3 - stop) * inQuad((u - 0.48) / 0.52);
    drawTrain(g, way, d, cell, { n: 4, color: loser === 'w' ? 'b' : 'w', trim: RED, long: 0.62, wide: 0.27, lamps: 'red' }, Math.min(1, u * 12));
  }, true);
  // The station turns its lights down for the last one.
  s.tween(dep, 700 * k, (v) => { w.night = v; }, inOut);
  s.effect(dep, () => snd.steam(0.5)); s.effect(dep + run * 0.46, () => snd.whistle(0.8, 0.86)); for (let i = 0; i < 7; i++) s.effect(dep + run * (0.52 + i * 0.065), () => snd.rail(0.5 - i * 0.06));
  if (!calm) {
    if (late) s.tween(dep + run * 0.3, run * 0.5, (_, u) => { const a = him(); if (a) { a.lift = u >= 1 ? 0 : 0.14 * Math.abs(Math.sin(u * Math.PI * 4)); a.lean = u >= 1 ? 0 : 0.16 * Math.sin(u * Math.PI); } }, linear);
    else s.tween(dep + run * 0.55, run * 0.4, (v) => { const a = him(); if (a) a.lean = 0.12 * v * (w.at(a).x < w.place.x + w.place.cell * 4 ? 1 : -1); }, thereAndBack);
  }
  // The lines go dark, one after another, in the order in which they were laid.
  const dark = dep + run * 0.92, off = Math.min(2300, 500 + w.legs.length * 90) * k;
  s.tween(dark, off, (v) => { w.out = v; w.lamps = 1 - v; }, linear);
  const clicks = Math.min(12, Math.max(3, w.legs.length));
  for (let i = 0; i < clicks; i++) s.effect(dark + (off * i) / clicks, () => snd.relay(1 - i / clicks));
  const home = fileRank(king.square);
  // His sign: one screw is taken out by himself. It stays on the other one. Too late: it stays closed.
  const last = dark + off + 160 * k;
  s.call(last, () => { w.yard.stop(); }); s.effect(last, () => snd.tick());
  if (calm) s.tween(last, 500 * k, (v) => { const a = him(); if (a) a.alpha = 1 - 0.45 * v; }, linear);
  else if (late) s.tween(last, 520 * k, (v) => { const a = him(); if (a) a.own.strip = Math.max(0.01, v); }, inOut);
  else if (gives) { s.tween(last, 620 * k, (_, u) => { const a = him(); if (a) { const v = u < 0.75 ? (u / 0.75) ** 2 : 1 - 0.04 * Math.sin((u - 0.75) * 4 * Math.PI), f = w.place.flipped ? -1 : 1; a.lean = v * 1.5; a.file = home[0] - 0.36 * v * f; a.rank = home[1] + 0.22 * v * f; } }, linear); s.effect(last + 470 * k, () => snd.thud()); }
  else { s.effect(last, () => snd.ratchet()); s.effect(last + 200 * k, () => snd.ping()); s.tween(last + 200 * k, 1100 * k, (_, u) => { const a = him(); if (a) a.own.hang = Math.max(0.01, 0.42 * (1 - Math.cos(u * 15) * Math.exp(-u * 4.2))); }, linear); }
  print(last + 1250 * k);
}
