/** What becomes of the fallen, and what they leave behind: signs of a star chart and a little matter. Always the same for the same game. */
import type { Beat, Color } from '@chess/core';
import type { Trace } from '../kit/flat';
import { rng } from '../kit/timeline';
import { INK } from './pieces';
import type { G } from './sky';

/** hole: pulled in. star: shrinks to one. ring: breaks, and circles on. shoot: leaves as a shooting star. nova: a quiet burst. transit: covered in passing. */
export type Fate = 'hole' | 'star' | 'ring' | 'shoot' | 'nova' | 'transit';
const LIKES: Record<string, Fate[]> = { p: ['star', 'ring', 'shoot', 'star'], n: ['shoot', 'ring', 'nova'], b: ['shoot', 'nova', 'star'], r: ['nova', 'ring'], q: ['nova'], k: ['star'] };

/** One for every capture among these beats, in order. Never the same small one twice running, and never two large ones side by side. */
export function fatesOf(beats: readonly Beat[]): Fate[] {
  const out: Fate[] = [];
  let before: Fate | null = null, large = -9;
  for (const b of beats) {
    if (!b.capture) continue;
    const big = b.capture.type === 'q' || ((b.facts.includes('firstBlood') || b.facts.includes('giantFalls')) && b.ply - large > 2);
    let f: Fate;
    if (b.capture.enPassant && !b.facts.includes('firstBlood')) f = 'transit';
    else if (big) { f = 'hole'; large = b.ply; }
    else { const all = LIKES[b.capture.type]!.filter((q) => q !== before); f = all[Math.floor(rng(`${b.ply}${b.capture.id}${b.san}`)() * all.length)] ?? 'star'; }
    out.push(f); before = f;
  }
  return out;
}

export type Chip = { x: number; y: number; a: number; k: number; r: number; turn: number; tone: number };
/** The pieces of a broken one, as they circle: angle, distance, size. */
export function chips(seed: string, n = 17): Chip[] {
  const r = rng(`${seed}ring`);
  return Array.from({ length: n }, (_, i) => ({ x: 26 + r() * 48, y: 14 + r() * 68, a: (i / n) * Math.PI * 2 + r() * 0.3, k: 0.9 + r() * 0.2, r: 1.4 + r() * r() * 3, turn: r() * 6, tone: r() }));
}
export function chip(g: G, x: number, y: number, r: number, turn: number, color: Color, tone: number) {
  g.save(); g.translate(x, y); g.rotate(turn);
  g.beginPath(); g.moveTo(-r, -r * 0.4); g.lineTo(r * 0.3, -r); g.lineTo(r, r * 0.2); g.lineTo(-r * 0.2, r * 0.9); g.closePath();
  g.fillStyle = color === 'w' ? (tone > 0.5 ? '#f3e8cf' : '#cdb98f') : tone > 0.5 ? '#0c1429' : '#1d2a4d'; g.fill();
  g.strokeStyle = color === 'w' ? 'rgba(16,24,48,.8)' : 'rgba(194,208,234,.75)'; g.lineWidth = 0.8; g.stroke();
  g.restore();
}
/** The orbit of the fragments, low round the feet: a flat ring in a square of 100. */
export const ORBIT = { x: 50, y: 74, rx: 43, ry: 15 };

export function paintRemains(g: G, fate: Fate, t: Trace, toward: number) {
  const color = t.beat.capture!.id[0] as Color, light = INK[color].light, r = rng(t.seed), side = r() < 0.5 ? 17 : 83, high = r() < 0.5 ? 17 : 32;
  const dot = (x: number, y: number, s: number, c = light) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); };
  g.save(); g.lineCap = 'round';
  switch (fate) {
    case 'star': {
      // A new small star, noted as the chart does it.
      dot(side, high, 3); g.strokeStyle = light; g.globalAlpha = 0.6; g.lineWidth = 1.2; g.beginPath(); g.arc(side, high, 7.5, 0, 7); g.stroke();
      break;
    }
    case 'ring': {
      g.strokeStyle = light; g.globalAlpha = 0.32; g.lineWidth = 1; g.beginPath(); g.ellipse(ORBIT.x, ORBIT.y, ORBIT.rx, ORBIT.ry, 0, 0, 7); g.stroke(); g.globalAlpha = 0.95;
      for (const c of chips(t.seed)) chip(g, ORBIT.x + Math.cos(c.a) * ORBIT.rx * c.k, ORBIT.y + Math.sin(c.a) * ORBIT.ry * c.k, c.r, c.turn, color, c.tone);
      break;
    }
    case 'nova': {
      // Wisps of a burst long ago, open in the middle.
      for (let i = 0; i < 46; i++) {
        const a = r() * 6.283, k = 30 + r() * 14, long = 0.1 + r() * 0.32;
        g.strokeStyle = r() < 0.22 ? '#d99a6c' : light; g.globalAlpha = 0.1 + r() * 0.26; g.lineWidth = 0.7 + r() * 1.5;
        g.beginPath(); g.ellipse(50, 52, k, k * 0.94, 0, a, a + long); g.stroke();
      }
      g.globalAlpha = 0.8; dot(side, high, 1.8);
      break;
    }
    case 'shoot': {
      // The scratch where it left, up and away.
      const a = -0.5 - r() * 0.5, way = side < 50 ? -1 : 1, x = side < 50 ? 34 : 66, y = 30;
      for (let i = 0; i < 9; i++) { g.strokeStyle = light; g.globalAlpha = 0.1 + i * 0.055; g.lineWidth = 0.5 + i * 0.16; g.beginPath(); g.moveTo(x + way * i * 2.8 * Math.cos(a), y + i * 2.8 * Math.sin(a)); g.lineTo(x + way * (i + 1) * 2.8 * Math.cos(a), y + (i + 1) * 2.8 * Math.sin(a)); g.stroke(); }
      break;
    }
    case 'transit': {
      // The thin edge that was seen last.
      g.globalAlpha = 0.7; g.fillStyle = light; g.beginPath(); g.arc(side, high + 3, 8, 0.4, 2 * Math.PI - 0.4); g.arc(side + 2.6, high + 3, 6.9, 2 * Math.PI - 0.55, 0.55, true); g.fill();
      break;
    }
    case 'hole': {
      // The square was combed in one direction, and stayed so.
      const c = Math.cos(toward), s = Math.sin(toward);
      for (let i = 0; i < 30; i++) {
        const off = (r() - 0.5) * 88, from = -10 - r() * 34, long = 16 + r() * 40, bow = off * 0.55;
        const p = (u: number) => { const f = from + long * u, o = off - bow * Math.max(0, (f + 20) / 66); return [50 + c * f - s * o, 50 + s * f + c * o] as const; };
        const a = p(0), m = p(0.5), b = p(1);
        if ([...a, ...b].some((v) => v < 2 || v > 98)) continue;
        g.strokeStyle = r() < 0.2 ? '#d99a6c' : light; g.globalAlpha = 0.12 + r() * 0.26; g.lineWidth = 0.7 + r() * 1.3; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...b); g.stroke();
      }
    }
  }
  g.restore();
}
