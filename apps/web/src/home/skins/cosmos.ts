/** The Event Horizon: a sheet of a star atlas, and a black hole that looks out from behind it. */
import type { Beat } from '@chess/core';
import { paintBoard } from '../../worlds/cosmos/board';
import { galaxy, globe, rings } from '../../worlds/cosmos/bodies';
import { paintRemains, type Fate } from '../../worlds/cosmos/fates';
import { holeSize, holeSteps, paintHole } from '../../worlds/cosmos/hole';
import { INK, drawPiece } from '../../worlds/cosmos/pieces';
import { Sky, type Band } from '../../worlds/cosmos/sky';
import { PLIES } from '../plan';
import { chance, clamp, mix, type G, type Layout, type Mess, type Skin } from './types';
import './cosmos.css';

/** One light map for every size a hole grows to: a new one in the middle of a scroll would be felt. */
const GROWN = 1.1, PIT = 0.47;
const ROOM = 0.44, sky = new Sky(), LEFT: Fate[] = ['ring', 'nova', 'star', 'shoot', 'transit'];
const LEAN = -0.32;
/** Everything in the sky, from the place of the board. The hole is half hidden by the sheet, so that one wants to see more of it. */
function plan(l: Layout) {
  const { w, h, x, y, cell } = l, far = x + cell * 8.44, low = y + cell * 8.44, band = (bx: number, by: number, wide: number, light: number, dim?: Band['dim']): Band => ({ x: bx, y: by, angle: 0.66, wide, light, ...(dim && { dim }) });
  if (l.wide) {
    const R = Math.min(h * 0.135, cell * 1.35);
    return { hole: { x: Math.min(w - R * 0.95, far + R * 0.72), y: h * 0.4, R }, orb: { x: Math.min(w - cell * 0.95, far + cell * 1.1), y: h * 0.86, r: cell * 0.44 }, band: band(w * 0.72, h * 0.42, h * 0.46, 1, { x0: w * 0.12, x1: w * 0.62, k: 0.62 }), galaxy: { x: x * 0.13, y: h * 0.86, r: Math.min(90, w * 0.055) } };
  }
  // On a phone it has the free place under the button; where there is none, the corner beside it.
  const from = low + 200, free = h - from, room = free > 120, R = room ? Math.min(50, free * 0.2, w * 0.13) : 24;
  const hx = room ? w * 0.63 : w - R * 1.5, hy = room ? from + free * 0.5 : h - Math.max(R * 1.5, free * 0.5);
  return { hole: { x: hx, y: hy, R }, orb: room ? { x: w * 0.12, y: h - Math.max(26, free * 0.2), r: 11 } : { x: w + 90, y: h, r: 8 }, band: band(hx, hy, h * 0.24, 0.9), galaxy: null };
}
/** All but the sheet: what hangs behind stays behind. */
function behind(g: G, l: Layout) {
  const m = ROOM * l.cell, side = Math.min(m, Math.max(0, l.x - 1)), p = new Path2D();
  p.rect(-l.w, -l.h, l.w * 3, l.h * 3); p.rect(l.x - side, l.y - m, l.cell * 8 + side * 2, l.cell * 8 + m * 2);
  g.clip(p, 'evenodd');
}
const since = (mess: Mess, name: string) => mess.own[name] ?? 99;

export const cosmos: Skin = {
  id: 'cosmos', mark: 'rgba(255,246,226,.85)', last: 'rgba(244,214,158,.3)', shadow: 'rgba(8,12,28,.3)',
  *prepare(l, dpr) { const p = plan(l); yield* sky.steps(l.w, l.h, p.band, p.hole); yield* holeSteps(holeSize(p.hole.R * GROWN, dpr)); yield* holeSteps(holeSize(l.cell * PIT, dpr)); },
  ground(g, l) {
    const p = plan(l);
    sky.paint(g, l.w, l.h, p.band, p.hole);
    // The base picture is only needed once.
    sky.free();
    g.strokeStyle = 'rgba(170,188,222,.12)'; g.lineWidth = 1;
    const cx = l.w * 0.4, cy = -l.h * 0.55;
    for (let i = 1; i < 12; i++) { g.beginPath(); g.arc(cx, cy, l.h * (0.42 + i * 0.17), 0, 7); g.stroke(); }
    g.beginPath(); for (let i = -11; i <= 11; i++) { const a = Math.PI / 2 + i * 0.12; g.moveTo(cx + Math.cos(a) * l.h * 0.5, cy + Math.sin(a) * l.h * 0.5); g.lineTo(cx + Math.cos(a) * l.h * 4, cy + Math.sin(a) * l.h * 4); } g.stroke();
    if (p.galaxy) galaxy(g, p.galaxy.x, p.galaxy.y, p.galaxy.r);
    paintBoard(g, { x: l.x, y: l.y, cell: l.cell, flipped: false }, ROOM, Math.min(ROOM, Math.max(0, l.x - 1) / l.cell));
  },
  piece(g, type, color, _act, hurt) {
    // Whoever is touched turns another face: every pawn is a moon, and there are eight of them.
    g.save(); g.translate(0, 2); drawPiece(g, type, color, type === 'p' ? 1 + (hurt % 8) : hurt >= 3 ? 10 : 0); g.restore();
  },
  trace(g, seed, color) { paintRemains(g, LEFT[seed % LEFT.length]!, { square: 'a1', seed: `${seed}`, beat: { capture: { id: `${color}p`, type: 'p' } } as unknown as Beat }, -0.5); },
  life(g, l, t, mess, ply) {
    const p = plan(l), { hole, orb } = p, pull = since(mess, 'pullAge'), turn = since(mess, 'turnAge'), k = clamp(pull / 4);
    // It has eaten well by the time the game ends, and it is warmer for a while after every meal.
    const R = hole.R * (1 + clamp((ply - 27) / 6) * (GROWN - 1)), fed = (mess.own.meals ?? 0) * 3, time = t * 0.5 + (fed - 3 * (1 - k) ** 3 * (pull < 4 ? 1 : 0)) * 1.4;
    g.save(); behind(g, l);
    paintHole(g, hole.x, hole.y, R, LEAN, Math.round(time * 30) / 30, 1 + 0.55 * Math.exp(-pull * 1.1) * clamp(pull * 3), g.getTransform().a, holeSize(hole.R * GROWN, g.getTransform().a));
    if (pull < 4) {
      // Three stars come down in ever closer rounds; light bends outward in rings.
      g.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const u = clamp((pull - i * 0.11) / 1.9); if (u <= 0 || u >= 1) continue;
        const at = (v: number) => { const r = R * (1.02 + 2.7 * (1 - v) ** 0.8), a = i * 0.72 + v * v * 9; return [r * Math.cos(a), r * 0.42 * Math.sin(a)] as const; };
        g.save(); g.translate(hole.x, hole.y); g.rotate(LEAN); g.strokeStyle = u > 0.72 ? '#d2693c' : '#fff0d2'; g.lineWidth = Math.max(1, R * 0.03 * (1 - u * 0.5)); g.globalAlpha = Math.min(1, (1 - u) * 5);
        g.beginPath(); for (let j = 0; j <= 9; j++) g.lineTo(...at(Math.max(0, u - 0.1 * (1 - j / 9)))); g.stroke(); g.restore();
      }
      for (let i = 0; i < 3; i++) { const u = clamp((pull - 1.2 - i * 0.28) / 1.7); if (u <= 0 || u >= 1) continue; g.globalAlpha = (1 - u) * 0.5; g.strokeStyle = '#ffe6c4'; g.lineWidth = 1.5; g.beginPath(); g.arc(hole.x, hole.y, R * (1.6 + 4.6 * u), 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
    const spin = t * 0.05 + (mess.own.turns ?? 0) * 2.4 - (turn < 3 ? 2.4 * (1 - turn / 3) ** 3 : 0), sun = Math.atan2(hole.y - orb.y, hole.x - orb.x);
    rings(g, orb.x, orb.y, orb.r, false);
    globe(g, 'ringed', 'ringed', orb.x, orb.y, orb.r, Math.round(spin * 90) / 90, g.getTransform().a, sun);
    rings(g, orb.x, orb.y, orb.r, true);
    g.restore();
    // Mate: the last orbit closes round the dark king, and a small hole opens behind him. He is still falling.
    // An age keeps the page drawing, so there is none before the mate, only a note that it is still to come.
    if (ply < PLIES - 0.28) { delete mess.own.mateAge; mess.own.mateDue = 1; }
    else {
      if (mess.own.mateDue) { mess.own.mateDue = 0; mess.own.mateAge = 0; }
      const age = Math.max(0, mess.own.mateAge ?? 99), x = l.x + 4.5 * l.cell, y = l.y + 0.5 * l.cell, close = 1 - (1 - clamp(age / 0.9)) ** 3, open = clamp((age - 0.75) / 1.5), v = open * open * (3 - 2 * open);
      paintHole(g, x, y, l.cell * PIT * v, LEAN, Math.round(time * 1.3 * 30) / 30, 1, g.getTransform().a, holeSize(l.cell * PIT, g.getTransform().a));
      g.strokeStyle = '#e08a50'; g.globalAlpha = clamp(age * 3) * (1 - v); g.lineWidth = Math.max(1.5, l.cell * 0.05); g.beginPath(); g.ellipse(x, y, l.cell * mix(2.6, 0.47, close), l.cell * mix(1.5, 0.44, close), 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    // Now and then somebody leaves.
    const go = (t % 9) / 0.9;
    if (go < 1) {
      const r = chance(Math.floor(t / 9) + 3), x0 = l.w * (0.05 + r() * 0.4), y0 = l.h * (0.06 + r() * 0.12), a = 0.25 + r() * 0.3, d = 190 * go, grad = g.createLinearGradient(x0 + Math.cos(a) * (d - 80), y0 + Math.sin(a) * (d - 80), x0 + Math.cos(a) * d, y0 + Math.sin(a) * d);
      grad.addColorStop(0, 'rgba(255,246,226,0)'); grad.addColorStop(1, 'rgba(255,246,226,.9)');
      g.strokeStyle = grad; g.lineWidth = 1.5; g.globalAlpha = Math.sin(Math.PI * go); g.beginPath(); g.moveTo(x0 + Math.cos(a) * Math.max(0, d - 80), y0 + Math.sin(a) * Math.max(0, d - 80)); g.lineTo(x0 + Math.cos(a) * d, y0 + Math.sin(a) * d); g.stroke(); g.globalAlpha = 1;
    }
  },
  /** The limb of something very large: one calm curve. */
  edge(w) { const n = 48, high = Math.min(56, w * 0.05); return Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [u, -high * (1 - (2 * u - 1) ** 2)] as [number, number]; }); },
  rim(g, line, w) {
    // Hot gas seen from the side: threads, bright at the very edge, then darker and darker.
    const deep = Math.min(46, w * 0.045), r = chance(29), n = 26;
    const body = new Path2D(line); body.lineTo(w, 260); body.lineTo(0, 260); body.closePath();
    g.save(); g.clip(body); g.lineJoin = 'round';
    for (let i = n; i >= 0; i--) {
      const u = i / n, c = u < 0.1 ? '#fff2d8' : u < 0.3 ? '#f6bd7c' : u < 0.6 ? '#dc8143' : '#8f3d1e';
      g.save(); g.translate(0, u * deep * 1.15); g.strokeStyle = c; g.globalAlpha = (1 - u) ** 1.5 * (0.45 + 0.55 * r()) * (u < 0.1 ? 1 : 0.85); g.lineWidth = (deep / n) * (0.9 + r() * 1.5); g.stroke(line); g.restore();
    }
    g.restore();
    g.strokeStyle = '#fff2d8'; g.lineWidth = 1.6; g.stroke(line);
  },
  over(l, x, y) { const { hole, orb } = plan(l), dx = x - hole.x, dy = y - hole.y; return Math.hypot(dx, dy) < hole.R * 1.9 || Math.hypot(x - orb.x, y - orb.y) < Math.max(26, orb.r * 1.9); },
  scenery(l, x, y, a) {
    const { orb } = plan(l), own = a.mess.own;
    if (Math.hypot(x - orb.x, y - orb.y) < Math.max(26, orb.r * 1.9)) {
      own.turnAge = 0; own.turns = (own.turns ?? 0) + 1;
      for (const [i, hz] of [392, 494, 587].entries()) a.tone(hz * (1 + i * 0.002), 0.5, 0.05, 'triangle');
      return;
    }
    own.pullAge = 0; own.meals = (own.meals ?? 0) + 1;
    a.tone(196, 2.1, 0.12, 'sine', 41); a.tone(294, 1.7, 0.045, 'triangle', 61);
  },
  poke(type, color, x, y, a) {
    a.fly(x, y, type === 'p' ? 7 : 12, [INK[color].light, '#fff6e2', '#e08a50'], 'puff', 130, 0.35);
    const hz = { p: 659, n: 587, b: 523, r: 330, q: 440, k: 262 }[type]; a.tone(hz, 0.55, 0.07, 'triangle', hz * 1.01); a.tone(hz * 1.5, 0.8, 0.03);
  },
};
