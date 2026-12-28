/** How a station is closed. The sign is taken down first, then the train comes in; only a shunt is done by the train itself. */
import type { Beat, PieceSymbol } from '@chess/core';
import { FOOT, type Actor, type G, type Place } from '../kit/flat';
import { clamp, inCubic, inOut, inQuad, linear, mix, outBack, outQuad, ring, rng, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { FACE, screw } from './map';
import { BLUE, CREAM, INK, OCHRE, RED } from './pieces';
import { boxOf, type RailWorld } from './world';

type How = 'tip' | 'wagon' | 'strip' | 'bus' | 'shunt' | 'fold' | 'drain' | 'horsebox' | 'flap' | 'roller' | 'vane';
export const WAYS: Record<PieceSymbol, How[]> = {
  p: ['bus', 'tip', 'shunt', 'strip', 'roller'], n: ['horsebox', 'shunt', 'tip', 'strip'], b: ['fold', 'tip', 'roller', 'strip'],
  r: ['drain', 'wagon', 'tip'], q: ['flap', 'wagon', 'strip'], k: ['tip'],
};
/** ms until the square is free. */
export const LEAD: Record<How, number> = { tip: 760, wagon: 880, strip: 980, bus: 1080, shunt: 0, fold: 700, drain: 900, horsebox: 1060, flap: 1000, roller: 860, vane: 0 };
/** The same game always closes its stations in the same way, and never twice in a row alike. */
export function howOf(beat: Beat, past: readonly Beat[]): How {
  const own = (b: Beat): How => {
    if (b.capture!.enPassant) return 'vane';
    if (b.facts.includes('firstQueenFall')) return 'flap';
    const all = WAYS[b.capture!.type];
    return all[Math.floor(rng(`${b.ply}${b.capture!.id}${b.to}`)() * all.length)]!;
  };
  const before = past.filter((b) => b.capture && b.ply < beat.ply).at(-1), mine = own(beat), all = WAYS[beat.capture!.type];
  return before && own(before) === mine && all.includes(mine) ? all[(all.indexOf(mine) + 1) % all.length]! : mine;
}

const NOTE: Partial<Record<PieceSymbol, string>> = { q: 'WITHDRAWN' };

export function capture(w: RailWorld, s: Scene, v: Actor, by: Actor, beat: Beat, t: number, pace: Pace) {
  const snd = w.sound, first = beat.facts.includes('firstBlood'), queen = beat.capture!.type === 'q';
  if (w.calm) {
    s.tween(0, pace === 'brisk' ? 150 : 480, (u) => { v.alpha = 1 - u; }, linear);
    s.call(pace === 'brisk' ? 151 : 481, () => w.leaveTrace(beat));
    s.effect(60, () => snd.paper());
    return;
  }
  const brisk = pace === 'brisk' || w.byHand, how = howOf(beat, w.past);
  const out = v.file < 3.5 ? -1 : 1, edge = out < 0 ? -1.2 : 8.2, dir = w.sideways(0, out), base = v.file;
  const gone = (at: number) => { s.call(at, () => { v.alpha = 0; w.leaveTrace(beat); }); };

  if (brisk) {
    // One push, one screw, gone.
    const push = how === 'shunt' || how === 'bus' || how === 'wagon' || how === 'vane', d = w.byHand && pace !== 'brisk' ? 380 : 260, way = w.sideways(by.file, v.file);
    s.tween(t, d, (_, u) => { const e = u * u; if (push) { v.file = base + (v.file < base ? -1 : out) * 0.62 * outQuad(u); v.lean = way * 0.7 * e; } else v.own.hang = 1.7 * e; v.alpha = 1 - inCubic(u); }, linear);
    s.effect(t, () => (push ? snd.clack(0.9) : snd.ping()));
    gone(t + d);
    return;
  }

  // Those beside it look the other way for a moment.
  for (const o of w.near(v.square)) if (o !== by) s.tween(t + LEAD[how] * 0.45, 460, (k, u) => { o.lean = u >= 1 ? 0 : k * 0.055 * w.sideways(v.file, o.file); }, ring(1.5, 2.2));
  if ((first || queen) && pace !== 'film') { w.look_(s, t, 420, w.at(v), first ? 1.3 : 1.45); w.look_(s, Math.max(w.arrival, t + LEAD[how]) + 220, 480, null); }
  if (first) s.effect(0, () => snd.bell(2, 0.4));

  if (how === 'tip') {
    s.effect(t + 30, () => snd.ratchet()); s.effect(t + 250, () => snd.ping());
    // Two screws are loosened. One comes out; the sign swings on the other, and then that one is tired too.
    w.prop(s, t, 400, (g, u) => { const p = corner(w, v, 72, 20); screw(g, p.x, p.y - clamp(u * 2 - 1) ** 2 * -p.k * 90, p.k * 5.5, u * 14, Math.min(1, (1 - u) * 5)); }, true);
    w.prop(s, t, 640, (g, u) => { const p = corner(w, v, 28, 20); screw(g, p.x, p.y, p.k * 5.5, u > 0.7 ? u * 20 : 0.5, Math.min(1, (1 - u) * 6)); }, true);
    s.tween(t + 240, 380, (_, u) => { v.own.hang = 1.05 * (1 - Math.cos(u * 9) * Math.exp(-u * 2.4)) * 0.82; }, linear);
    s.tween(t + 625, 330, (_, u) => { v.own.drop = u * u * 1.5; v.lean = out * u * 0.4; v.alpha = 1 - clamp(u * 1.5 - 0.5); }, linear);
    s.effect(t + 900, () => snd.thud()); gone(t + 960);
  } else if (how === 'wagon' || how === 'horsebox') {
    const box = how === 'horsebox', inn = 420, load = 260, go = 520;
    let from = 0;
    const cart = (g: G, at: number, door: number) => { const { cell } = w.place, c = w.at({ file: at, rank: v.rank }); wagon(g, c.x, c.y + cell * 0.41, cell, dir, box, door); };
    s.call(t, () => { from = v.file + out * Math.min(3.2, Math.abs(edge - v.file)); });
    w.prop(s, t, inn + load + go, (g, u) => {
      const ms = u * (inn + load + go), at = ms < inn ? mix(from, base, outQuad(ms / inn)) : ms < inn + load ? base : mix(base, edge, inQuad((ms - inn - load) / go));
      g.globalAlpha = Math.min(1, ms / 90, box || ms < inn + load ? 1 : (inn + load + go - ms) / 160); cart(g, at, clamp((ms - inn - load * 0.8) / 50));
    }, box);
    s.effect(t + 80, () => snd.rail(0.35)); s.effect(t + inn, () => snd.clack(0.7));
    if (box) {
      // The horse walks in by itself. It has a window seat.
      s.tween(t + inn, load, (_, u) => { v.lift = 0.22 * Math.sin(Math.PI * u); v.sx = v.sy = 1 - 0.55 * u; v.alpha = 1 - clamp(u * 4 - 3); }, linear);
      s.effect(t + inn + 80, () => snd.hoof()); s.effect(t + inn + 200, () => snd.hoof()); s.effect(t + inn + load, () => snd.clack(0.9));
      gone(t + inn + load);
    } else {
      s.tween(t + inn, load, (_, u) => { v.lift = 0.5 * outBack(2)(u); v.sx = v.sy = 1 - 0.3 * u; v.lean = -dir * 0.12 * u; }, linear);
      s.tween(t + inn + load, go, (_, u) => { v.file = mix(base, edge, u * u); v.alpha = 1 - clamp(u * 4 - 3); }, linear);
      s.effect(t + inn + load + 60, () => snd.rail(0.4)); gone(t + inn + load + go);
    }
  } else if (how === 'strip' || how === 'roller') {
    if (how === 'strip') {
      // First the paper, then a while nothing, then the sign goes from under it.
      s.tween(t + 60, 260, (k) => { v.own.strip = k; }, inOut); s.effect(t + 70, () => snd.paper()); s.effect(t + 330, () => snd.clack(0.35));
      s.tween(t + 700, 260, (_, u) => { v.sy = 1 - u; v.sx = 1 + 0.06 * u; }, inQuad); s.effect(t + 700, () => snd.flap(4));
      gone(t + 962);
    } else {
      s.effect(t, () => snd.brush()); s.effect(t + 380, () => snd.brush());
      s.tween(t, 800, (k) => { v.own.wipe = k; }, inOut);
      w.prop(s, t, 850, (g, u) => {
        const { cell } = w.place, c = w.at({ file: base, rank: v.rank }), k = v.own.wipe ?? 0, y = c.y - cell * 0.5 + k * cell, x = c.x + Math.sin(k * 9) * cell * 0.1;
        g.globalAlpha = Math.min(1, u * 9, (1 - u) * 8); g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = cell * 0.05;
        g.beginPath(); g.moveTo(x + cell * 0.45, y); g.lineTo(x + cell * 0.54, y); g.lineTo(x + cell * 0.54, y + cell * 0.18); g.lineTo(x + cell * 0.1, y + cell * 0.18); g.lineTo(x + cell * 0.1, y + cell * 0.46); g.stroke();
        g.fillStyle = CREAM; g.beginPath(); g.roundRect(x - cell * 0.46, y - cell * 0.08, cell * 0.92, cell * 0.16, cell * 0.05); g.fill(); g.lineWidth = cell * 0.035; g.stroke();
      }, true);
      gone(t + 802);
    }
  } else if (how === 'bus') {
    // There is always a bus. It is always this bus.
    const inn = 430, stop = 330, go = 520, start = base + out * Math.min(3.4, Math.abs(edge - base));
    w.prop(s, t, inn + stop + go, (g, u) => {
      const ms = u * (inn + stop + go), at = ms < inn ? mix(start, base + out * 0.12, outQuad(ms / inn)) : ms < inn + stop ? base + out * 0.12 : mix(base + out * 0.12, edge, inQuad((ms - inn - stop) / go));
      const { cell } = w.place, c = w.at({ file: at, rank: v.rank });
      g.globalAlpha = Math.min(1, ms / 90, (inn + stop + go - ms) / 140); bus(g, c.x, c.y + cell * (0.44 - (ms > inn && ms < inn + stop ? 0.015 : 0) * Math.sin(ms / 40)), cell, ms < inn + stop * 0.8 ? -dir : dir);
    }, true);
    s.effect(t, () => snd.motor(0.5)); s.effect(t + inn - 40, () => snd.steam(0.2));
    s.tween(t + inn, stop * 0.8, (_, u) => { v.lift = 0.5 * Math.sin(Math.PI * u) * (1 - u * 0.4); v.sx = v.sy = 1 - 0.68 * u; v.alpha = 1 - clamp(u * 5 - 4); }, linear);
    s.effect(t + inn + stop * 0.8, () => snd.bell(1, 0.3)); s.effect(t + inn + stop, () => snd.motor(0.7));
    gone(t + inn + stop * 0.8);
  } else if (how === 'shunt') {
    const dx = by.file, dy = by.rank, n = Math.hypot(v.file - dx, v.rank - dy) || 1, fx = (v.file - dx) / n, fy = (v.rank - dy) / n, r0 = v.rank, side = w.sideways(dx, v.file);
    s.effect(t, () => snd.buffers());
    s.tween(t + 60, 620, (_, u) => { const k = outQuad(u) * 1.25; v.file = base + fx * k; v.rank = r0 + fy * k; v.lean = side * (0.1 * Math.sin(u * 20) * (1 - u) + 0.5 * u * u); v.sx = 1 - 0.1 * Math.sin(Math.PI * clamp(u * 5)); v.alpha = 1 - clamp(u * 2.6 - 1.6); }, linear);
    gone(t + 682);
  } else if (how === 'fold') {
    // The arm falls, the lamp goes out, the mast is laid along the line.
    s.call(t, () => { v.own.act = 1; }); s.call(t + 170, () => { v.own.act = 0; });
    s.effect(t, () => snd.arm()); s.effect(t + 170, () => snd.arm());
    s.tween(t + 300, 440, (_, u) => { const k = u < 0.72 ? (u / 0.72) ** 2.4 : 1 - 0.05 * Math.sin(((u - 0.72) / 0.28) * Math.PI); v.lean = -dir * 1.5 * k; }, linear);
    s.effect(t + 620, () => snd.thud()); s.tween(t + 740, 200, (u) => { v.alpha = 1 - u; }, linear); gone(t + 941);
  } else if (how === 'drain') {
    // Somebody has pulled the chain of the water tower.
    s.effect(t, () => snd.ratchet()); s.effect(t + 120, () => snd.water(0.8));
    w.prop(s, t + 100, 1500, (g, u) => {
      const { cell } = w.place, c = w.at({ file: base, rank: v.rank }), k = outQuad(clamp(u * 2.2)), dry = clamp(u * 2 - 1);
      g.globalAlpha = 0.85 * (1 - dry); g.fillStyle = BLUE; g.beginPath(); g.ellipse(c.x, c.y + cell * 0.37, cell * 0.46 * k, cell * 0.12 * k, 0, 0, 7); g.fill();
      g.fillStyle = '#dfe9ea'; g.beginPath(); g.ellipse(c.x - cell * 0.1 * k, c.y + cell * 0.35, cell * 0.16 * k, cell * 0.03 * k, 0, 0, 7); g.fill();
    });
    w.prop(s, t + 90, 620, (g, u) => {
      const b = boxOf(w, v), c = b.cell; g.globalAlpha = 0.9 * Math.min(1, u * 9, (1 - u) * 5); g.strokeStyle = BLUE; g.lineCap = 'round';
      for (const x of [-0.3, 0.3]) { g.lineWidth = c * 0.08; g.beginPath(); g.moveTo(b.x + x * c, b.y - c * 0.34 * (v.sy || 1)); g.quadraticCurveTo(b.x + x * c * 1.5, b.y - c * 0.3 * v.sy, b.x + x * c * 1.45, b.y + c * 0.06); g.stroke(); }
    }, true);
    s.tween(t + 160, 640, (_, u) => { v.sy = 1 - 0.72 * u * u; v.sx = 1 + 0.12 * u; v.lean = Math.sin(u * 14) * 0.03; }, linear);
    s.effect(t + 780, () => snd.thud()); s.tween(t + 800, 150, (u) => { v.alpha = 1 - u; }, linear); gone(t + 951);
  } else if (how === 'flap') {
    // The express is taken off the board, as expresses are.
    s.effect(t + 40, () => snd.flap(8)); s.tween(t + 60, 420, (k) => { v.own.flap = k; }, linear);
    s.effect(t + 520, () => snd.bell(1, 0.45)); s.tween(t + 900, 180, (u) => { v.alpha = 1 - u; }, linear); gone(t + 1081);
  } else {
    // En passant: the train only went by. The sign spins in the draught like a weather vane.
    const f = v.file, side = w.sideways(by.file, f);
    s.effect(t, () => { snd.whistle(0.25, 1.4); snd.steam(0.3); });
    s.tween(t, 760, (_, u) => { v.sx = Math.cos(u * Math.PI * 6) * (1 - u * 0.3); v.lift = 0.7 * u * u + 0.05; v.file = f + (w.place.flipped ? -1 : 1) * side * 0.7 * u * u; v.lean = side * 0.5 * u * u; v.alpha = 1 - clamp(u * 2.4 - 1.4); }, linear);
    s.effect(t + 420, () => snd.ping()); gone(t + 761);
  }
}

function corner(w: RailWorld, a: Actor, x: number, y: number) { const b = boxOf(w, a), k = b.cell / 100; return { x: b.x + (x - 50) * k, y: b.y + (y - FOOT) * k, k }; }

/** Signs that are hanging, pasted over, half painted out or flapping. True if it was drawn here. */
export function paintDamaged(w: RailWorld, g: G, place: Place, a: Actor): boolean {
  const { hang = 0, drop = 0, strip = 0, wipe = 0, flap = 0 } = a.own;
  if (!hang && !drop && !strip && !wipe && !flap) return false;
  const { cell } = place, k = cell / 100, b = boxOf(w, a);
  g.save(); g.globalAlpha *= a.alpha; g.translate(b.x, b.y + drop * cell);
  if (hang) { g.translate(-22 * k, -66 * k); g.rotate(hang); g.translate(22 * k, 66 * k); }
  g.rotate(a.lean); g.scale(a.sx, a.sy);
  const r = { x: -cell * 0.8, w: cell * 1.6, top: -cell * 1.16, mid: -36 * k, low: cell * 0.44 };
  if (wipe) { g.beginPath(); g.rect(r.x, -(FOOT - 100 * wipe) * k, r.w, cell * 2); g.clip(); }
  if (flap) {
    const plate = (up: boolean) => {
      g.save(); g.beginPath(); g.rect(-cell / 2, up ? -86 * k : r.mid, cell, up ? 50 * k : 50 * k); g.clip();
      g.fillStyle = INK; g.beginPath(); g.roundRect(-44 * k, -80 * k, 88 * k, 88 * k, 5 * k); g.fill();
      g.fillStyle = CREAM; g.font = `700 ${14.5 * k}px ${FACE}`; g.textAlign = 'center'; g.fillText('CANCELLED', 0, r.mid + 5 * k); g.restore();
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-44 * k, r.mid - 0.75, 88 * k, 1.5);
    };
    const half = (up: boolean, fn: () => void) => { g.save(); g.beginPath(); g.rect(r.x, up ? r.top : r.mid, r.w, up ? r.mid - r.top : r.low - r.mid); g.clip(); fn(); g.restore(); };
    const turn = (v: number, fn: () => void) => { g.save(); g.translate(0, r.mid); g.scale(1, Math.max(0.001, v)); g.translate(0, -r.mid); fn(); g.restore(); };
    const face = () => w.drawSprite(g, a, cell);
    plate(true);
    if (flap < 0.5) turn(1 - flap * 2, () => half(true, face));
    if (flap < 1) half(false, face);
    if (flap >= 0.5) turn(flap * 2 - 1, () => plate(false));
  } else w.drawSprite(g, a, cell);
  if (strip) {
    const word = NOTE[a.type] ?? 'NO SERVICE', l = 104 * k, h = 21 * k;
    g.translate(0, -34 * k); g.rotate(-0.16); g.beginPath(); g.rect(-l / 2, -h, l * strip, h * 2); g.clip();
    g.fillStyle = RED; g.fillRect(-l / 2, -h / 2, l, h); g.fillStyle = CREAM; g.fillRect(-l / 2, -h * 0.4, l, h * 0.05); g.fillRect(-l / 2, h * 0.35, l, h * 0.05);
    g.font = `800 ${13 * k}px ${FACE}`; g.textAlign = 'center'; g.fillText(word, 0, 4.7 * k);
  }
  g.restore();
  return true;
}

/** The replacement bus, from the side. `y` is the road. */
export function bus(g: G, x: number, y: number, cell: number, dir: number) {
  const l = cell * 0.98, h = cell * 0.46;
  g.save(); g.translate(x, y); g.scale(dir, 1); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(1.4, cell * 0.035);
  g.beginPath(); g.roundRect(-l / 2, -h - cell * 0.06, l, h, [h * 0.22, h * 0.34, h * 0.12, h * 0.08]); g.fillStyle = OCHRE; g.fill(); g.stroke();
  g.fillStyle = CREAM; g.fillRect(-l * 0.44, -h * 0.55, l * 0.88, h * 0.1);
  g.fillStyle = '#dbe5e4';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(-l * 0.43 + i * l * 0.195, -h * 1.0, l * 0.155, h * 0.36, 2); g.fill(); g.stroke(); }
  g.beginPath(); g.roundRect(l * 0.36, -h * 1.0, l * 0.11, h * 0.46, 2); g.fill(); g.stroke();
  g.fillStyle = INK; g.fillRect(-l * 0.2, -h - cell * 0.12, l * 0.4, cell * 0.12); g.fillStyle = CREAM; g.font = `700 ${cell * 0.1}px ${FACE}`; g.textAlign = 'center'; g.save(); g.scale(dir, 1); g.fillText('SORRY', 0, -h - cell * 0.025); g.restore();
  for (const p of [-0.28, 0.28]) { g.beginPath(); g.arc(p * l, -cell * 0.055, cell * 0.088, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(p * l, -cell * 0.055, cell * 0.035, 0, 7); g.fillStyle = CREAM; g.fill(); }
  g.restore();
}
function wagon(g: G, x: number, y: number, cell: number, dir: number, box: boolean, door: number) {
  const l = cell * 0.96, h = cell * (box ? 0.56 : 0.1);
  g.save(); g.translate(x, y); g.scale(dir, 1); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(1.4, cell * 0.035);
  for (const p of [-0.32, 0.32]) { g.beginPath(); g.arc(p * l, -cell * 0.05, cell * 0.075, 0, 7); g.fillStyle = CREAM; g.fill(); g.stroke(); }
  g.fillStyle = box ? '#8a5a45' : '#a08c6c'; g.beginPath(); g.roundRect(-l / 2, -h - cell * 0.1, l, h, 2); g.fill(); g.stroke();
  if (box) {
    g.lineWidth *= 0.5; for (const i of [-0.38, -0.27, 0.27, 0.38]) { g.beginPath(); g.moveTo(i * l, -h - cell * 0.1); g.lineTo(i * l, -cell * 0.1); g.stroke(); } g.lineWidth *= 2;
    g.fillStyle = INK; g.fillRect(-l * 0.17, -h - cell * 0.05, l * 0.34, h - cell * 0.06);
    if (door > 0) { g.fillStyle = '#a16b52'; g.fillRect(-l * 0.17, -h - cell * 0.05, l * 0.34 * door, h - cell * 0.06); g.strokeRect(-l * 0.17, -h - cell * 0.05, l * 0.34 * door, h - cell * 0.06); if (door >= 1) { g.fillStyle = CREAM; g.fillRect(-l * 0.1, -h + cell * 0.03, l * 0.2, cell * 0.1); } }
  }
  g.fillStyle = INK; g.fillRect(-l / 2 - cell * 0.06, -cell * 0.17, cell * 0.06, cell * 0.06); g.fillRect(l / 2, -cell * 0.17, cell * 0.06, cell * 0.06);
  g.restore();
}
