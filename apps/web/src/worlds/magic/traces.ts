/** What a transformation leaves behind on its square (100 by 100). Also used by the first page: keep it light. */
import type { Color } from '@chess/core';
import { rng } from '../kit/timeline';
import { chalk, ring, type G } from './chalk';
import { SIDE, painter } from './pieces';
import { THING, type Kind } from './things';

/** Where in its square a thing stays (its foot), and how small. */
export type Rest = { x: number; y: number; k: number; turn: number };
export function paintLeft(g: G, kind: Kind, color: Color, at: Rest, seed: string) {
  const s = SIDE[color], r = rng(seed), p = painter(g, s, 5);
  // The rubbed-out sign.
  chalk(g, [ring(50, 52, 33 + r() * 6, r(), 0.16 + r() * 0.2), ring(50, 52, 24, r(), 0.14)], 2.4, 1, 0.3);
  g.save(); g.translate(at.x, at.y); g.rotate(at.turn); g.scale(at.k, at.k);
  if (kind === 'frog') {
    // Two wet feet, on the way out.
    g.fillStyle = 'rgba(24,34,32,.42)';
    for (const [x, y] of [[-22, -8], [20, -40]] as const) for (const a of [-0.6, 0, 0.6]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, -15, 4.5, 15, 0, 0, 7); g.arc(0, -30, 6.500, 0, 7); g.fill(); g.restore(); }
  } else if (kind === 'cloud') {
    g.fillStyle = 'rgba(40,58,66,.5)'; g.beginPath(); g.ellipse(0, -14, 50, 19, 0, 0, 7); g.ellipse(26, -26, 26, 12, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(226,236,236,.6)'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, -18); g.quadraticCurveTo(-10, -26, 8, -24); g.stroke();
  } else if (kind === 'swan') {
    g.rotate(0.6); g.translate(-50, -86); THING.feather.paint(g, s, {});
  } else if (kind === 'moth') {
    // Only the dust of the wings.
    g.fillStyle = s.fill[1]; g.globalAlpha = 0.5; for (let i = 0; i < 26; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 44; g.beginPath(); g.arc(Math.cos(a) * d, -40 + Math.sin(a) * d * 0.7, 2.5 + r() * 4, 0, 7); g.fill(); }
    g.globalAlpha = 1; p.dot(-10, -40, 4, s.seam); p.dot(16, -48, 4, s.seam);
  } else {
    if (kind === 'teacup') { g.strokeStyle = 'rgba(92,58,34,.4)'; g.lineWidth = 7; g.beginPath(); g.ellipse(18, -4, 48, 18, 0, 0.6, 5.6); g.stroke(); }
    if (kind === 'turnip') { g.beginPath(); g.rect(-80, -130, 160, 104); g.save(); g.clip(); g.translate(-50, -66); THING.turnip.paint(g, s, {}); g.restore(); g.fillStyle = 'rgba(28,36,33,.7)'; g.beginPath(); g.ellipse(0, -26, 44, 8, 0, 0, 7); g.fill(); }
    else { g.translate(-50, -86); THING[kind].paint(g, s, {}); }
  }
  g.restore();
}
