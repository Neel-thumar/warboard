/** The Apprentice's Mistake: a slate floor by candlelight, a chalked board, and people who used to be somebody else. */
import type { Color } from '@chess/core';
import { CHALK, chalk, type Line } from '../../worlds/magic/chalk';
import { SIDE, drawPiece } from '../../worlds/magic/pieces';
import { candle, jar, owl, type JarKind } from '../../worlds/magic/props';
import { paintFloor, paintNames } from '../../worlds/magic/room';
import { THING, type Kind } from '../../worlds/magic/things';
import { paintLeft } from '../../worlds/magic/traces';
import { chance, clamp, type G, type Layout, type Mess, type Skin } from './types';
import './magic.css';

type Prop = { id: string; what: 'candle' | 'jar' | 'owl' | 'frog'; x: number; y: number; k: number; jar?: JarKind; color?: Color; was?: 'p' | 'n'; from?: number };
const LEFT: Kind[] = ['toadstool', 'teacup', 'frog', 'feather', 'turnip', 'snail', 'key'];
const board = (l: Layout) => ({ x: l.x, y: l.y, cell: l.cell, flipped: false });
const since = (mess: Mess, name: string) => mess.own[`${name}Age`] ?? 99;

/** x is the middle, y the foot, k the size of the square it is drawn in. The words have the left side; everything lies on the right. */
function props(l: Layout): Prop[] {
  const { w, h, cell } = l, low = l.y + cell * 8;
  if (l.wide) {
    const from = l.x + cell * 8 + cell * 0.2, room = w - from, k = Math.min(cell * 1.4, room * 0.62), x = (u: number) => from + room * u;
    const small = room < cell * 1.7;
    return [
      { id: 'owl', what: 'owl', x: x(0.52), y: l.y + k * 1.15, k: k * 1.15 },
      { id: 'c0', what: 'candle', x: x(0.6), y: l.y + cell * 3.3, k },
      { id: 'j0', what: 'jar', jar: 'frog', x: x(small ? 0.5 : 0.28), y: l.y + cell * 4.7, k: k * 0.85 },
      ...(small ? [] : [{ id: 'j1', what: 'jar', jar: 'odd', x: x(0.72), y: l.y + cell * 4.95, k: k * 0.85 } as Prop]),
      { id: 'f0', what: 'frog', color: 'w', was: 'p', x: x(small ? 0.45 : 0.3), y: l.y + cell * 6.5, k: k * 0.76 },
      { id: 'f1', what: 'frog', color: 'b', was: 'p', x: x(0.68), y: l.y + cell * 7.15, k: k * 0.76, from: 18.8 },
      { id: 'c1', what: 'candle', x: x(0.3), y: Math.min(h - 8, l.y + cell * 8.1), k: k * 0.86 },
    ];
  }
  // On a phone they sit under the button, if anything is free there.
  const free = h - low - 200;
  if (free < 84) return [];
  const k = Math.min(76, free * 0.72), y = h - Math.max(10, free * 0.1), x = (u: number) => w * u;
  return [
    { id: 'c0', what: 'candle', x: x(0.13), y, k }, { id: 'f0', what: 'frog', color: 'w', was: 'p', x: x(0.33), y, k: k * 0.8 },
    { id: 'f1', what: 'frog', color: 'b', was: 'p', x: x(0.52), y: y - 3, k: k * 0.8, from: 18.8 }, { id: 'j0', what: 'jar', jar: 'odd', x: x(0.7), y, k: k * 0.84 }, { id: 'c1', what: 'candle', x: x(0.88), y, k: k * 0.86 },
  ];
}
const hit = (l: Layout, x: number, y: number) => props(l).find((p) => Math.abs(x - p.x) < Math.max(22, p.k * 0.42) && y < p.y + 8 && y > p.y - Math.max(44, p.k * 0.86));

function glow(g: G, x: number, y: number, r: number, a: number) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, `rgba(240,196,120,${a})`); f.addColorStop(1, 'rgba(240,196,120,0)');
  g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
}

export const magic: Skin = {
  id: 'magic', mark: CHALK, last: 'rgba(226,178,92,.4)',
  ground(g, l) {
    paintFloor(g, l.w, l.h, board(l), false); paintNames(g, board(l), "'Alegreya Variable', serif");
    if (l.wide) return;
    // The words stand on the circle here: it is nearly rubbed out where they begin.
    const y = l.y + l.cell * 8.12, f = g.createLinearGradient(0, y, 0, y + l.cell);
    f.addColorStop(0, 'rgba(56,67,61,0)'); f.addColorStop(0.45, 'rgba(56,67,61,.84)'); f.addColorStop(1, 'rgba(56,67,61,.3)');
    g.fillStyle = f; g.fillRect(0, y, l.w, l.cell); g.fillStyle = 'rgba(56,67,61,.3)'; g.fillRect(0, y + l.cell, l.w, l.h);
  },
  // Its feet are a little higher in the world itself.
  piece(g, type, color) { g.save(); g.translate(0, 2); drawPiece(g, type, color); g.restore(); },
  trace(g, seed, color) {
    const kind = seed === 19 ? 'frog' : seed === 20 ? 'toadstool' : LEFT[seed % LEFT.length]!, c = seed % 4;
    paintLeft(g, kind, color, { x: c % 2 ? 83 : 17, y: c > 1 ? 36 : 97, k: 0.37, turn: kind === 'key' ? 1.2 : 0.06 }, `home${seed}`);
  },
  life(g, l, t, mess, ply) {
    // With calm motion t stays 0: nobody may blink then, or the eyes stay shut.
    for (const p of props(l)) {
      const age = since(mess, p.id);
      g.save(); g.translate(p.x, p.y);
      if (p.what === 'candle' && !mess.own[p.id]) glow(g, 0, -p.k * 0.6, p.k * 2.1, 0.13 + 0.012 * Math.sin(t * 5 + p.x));
      g.scale(p.k / 100, p.k / 100);
      if (p.what === 'candle') {
        const out = mess.own[p.id] ?? 0, lit = out ? clamp(1 - age * 7) : clamp(age * 4);
        g.translate(-50, -90); candle(g, p.id === 'c0' ? 0.8 : 0.4, lit * (0.94 + 0.06 * Math.sin(t * 7 + p.x)), Math.sin(t * 1.3 + p.x) * 0.5, out ? clamp(age / 2.4) : 1);
      } else if (p.what === 'jar') {
        const k = age < 0.9 ? Math.sin((age / 0.9) * Math.PI) : 0;
        g.rotate(Math.sin(age * 26) * 0.1 * k); g.translate(-50, -87); jar(g, p.jar!, k);
      } else if (p.what === 'owl') {
        const u = clamp(age / 1.3), turn = u < 1 ? u * u * (3 - 2 * u) : 0, blink = t > 1 && t % 5.3 < 0.13 ? 1 : 0;
        // It follows the game, more or less.
        g.translate(-50, -90); owl(g, -0.9, 0.5 + Math.sin(ply * 2) * 0.4, turn, blink, blink);
      } else {
        const come = p.from === undefined ? 1 : clamp((ply - p.from) / 0.7);
        if (come > 0) {
          const u = age < 0.62 ? age / 0.62 : 0, side = p.color === 'w' ? 1 : -1, up = Math.sin(u * Math.PI) * 62 + Math.sin(come * Math.PI) * 130;
          g.translate((1 - come) * -260 + Math.sin(u * Math.PI * 2) * 15 * side, -up); g.translate(-50, -86);
          THING.frog.paint(g, SIDE[p.color!], { was: p.was!, jump: up > 6 ? 1 : 0, dx: Math.sin(t * 0.6 + p.x) * 0.8, cross: age < 2.6 && u === 0, shut: t > 1 && (t + p.x) % 4.7 < 0.13 ? 1 : 0, mouth: age > 0.62 && age < 1 ? 1 : 0 });
        }
      }
      g.restore();
    }
  },
  /** Slate, broken off along a line, not cut. */
  edge(w) {
    const r = chance(41), n = Math.max(24, Math.round(w / 17)), out: [number, number][] = [];
    let y = 0;
    for (let i = 0; i <= n; i++) { y = clamp(y + (r() - 0.5) * 9, -9, 7); out.push([i / n, y]); if (r() < 0.12 && i < n) { y = -y * 0.8; out.push([(i + 0.15) / n, y]); } }
    return out;
  },
  rim(g, line, w) {
    // The thickness of the stone, then a chalk line that somebody ran along it on the way in.
    g.save(); g.lineJoin = 'round';
    g.strokeStyle = '#2a3430'; g.lineWidth = 15; g.stroke(line); g.strokeStyle = '#75827a'; g.lineWidth = 9; g.stroke(line); g.strokeStyle = '#a7b2a7'; g.lineWidth = 2.5; g.stroke(line);
    g.restore();
    const n = Math.ceil(w / 60), at = (y: number, k: number): Line => Array.from({ length: n + 1 }, (_, i) => [(i / n) * w, y + Math.sin(i * k) * 2]).flat();
    chalk(g, [at(27, 1.7)], 5, 1, 0.9); chalk(g, [at(37, 2.3)], 2.4, 1, 0.6);
  },
  over: (l, x, y) => !!hit(l, x, y),
  scenery(l, x, y, a) {
    const p = hit(l, x, y);
    if (!p) return;
    a.mess.own[`${p.id}Age`] = 0;
    if (p.what === 'candle') {
      const out = (a.mess.own[p.id] = a.mess.own[p.id] ? 0 : 1);
      if (out) a.tone(300, 0.16, 0.16, 'triangle', 120); else a.tone(900, 0.12, 0.14, 'triangle', 1500);
    }
    if (p.what === 'jar') { a.tone(1480, 0.09, 0.2, 'sine'); a.tone(1760, 0.22, 0.12, 'sine'); a.fly(p.x, p.y - p.k * 0.8, 5, ['#d9c7a4', '#a7b581'], 'drop', 150, 0.8); }
    if (p.what === 'owl') { a.tone(392, 0.2, 0.22, 'sine', 370); a.fly(p.x, p.y - p.k * 0.4, 3, ['#9a9584'], 'chip', 110); }
    if (p.what === 'frog') a.tone(p.color === 'w' ? 210 : 150, 0.13, 0.3, 'sawtooth', p.color === 'w' ? 330 : 240);
  },
  poke(type, _color, x, y, a) {
    a.fly(x, y, 6, [CHALK, '#cfd6c8'], 'puff', 60, 0.7); a.fly(x, y - a.cell * 0.3, 6, [CHALK, '#e6b066'], 'chip', 190, 0.7);
    a.tone({ p: 700, n: 560, b: 620, r: 260, q: 520, k: 330 }[type], 0.16, 0.2, 'triangle', { p: 1050, n: 280, b: 930, r: 210, q: 1040, k: 300 }[type]);
    a.neighbours();
  },
};
