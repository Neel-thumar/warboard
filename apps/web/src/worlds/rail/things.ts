/** What stands about on the map: a clock, a compass, a ferry, a pigeon. Light: the first page draws them too. */
import { CREAM, GREEN, INK, OCHRE, PAPER, RED } from './pieces';

type G = CanvasRenderingContext2D;

/** A station clock. `sec`: its second hand, which waits at the top from 58 on; null: it has none. */
export function clockFace(g: G, x: number, y: number, r: number, m: number, sec: number | null) {
  g.save(); g.translate(x, y);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(0, 0, r * 0.88, 0, 7); g.fillStyle = CREAM; g.fill();
  const hand = (a: number, from: number, to: number, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w * r; g.lineCap = 'butt'; g.beginPath(); g.moveTo(Math.sin(a) * from * r, -Math.cos(a) * from * r); g.lineTo(Math.sin(a) * to * r, -Math.cos(a) * to * r); g.stroke(); };
  for (let i = 0; i < 60; i++) if (i % 5 === 0) hand((i / 30) * Math.PI, 0.62, 0.8, 0.075, INK); else if (r > 26) hand((i / 30) * Math.PI, 0.74, 0.8, 0.022, INK);
  hand((m / 360) * Math.PI, -0.14, 0.46, 0.11, INK); hand(((m % 60) / 30) * Math.PI, -0.16, 0.74, 0.08, INK);
  if (sec !== null) { const a = (Math.min(60, Math.floor(sec) * (60 / 58)) / 30) * Math.PI; hand(a, -0.2, 0.56, 0.032, RED); g.beginPath(); g.arc(Math.sin(a) * r * 0.56, -Math.cos(a) * r * 0.56, r * 0.075, 0, 7); g.fillStyle = RED; g.fill(); }
  g.beginPath(); g.arc(0, 0, r * 0.05, 0, 7); g.fillStyle = sec !== null ? RED : INK; g.fill();
  g.restore();
}
export function compass(g: G, { x, y, r }: { x: number; y: number; r: number }, needle: number) {
  g.save(); g.translate(x, y); g.lineJoin = 'round';
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = PAPER; g.fill(); g.strokeStyle = INK; g.lineWidth = Math.max(1.3, r * 0.05); g.stroke();
  g.lineWidth = Math.max(0.8, r * 0.025); g.beginPath(); g.arc(0, 0, r * 0.84, 0, 7); g.stroke();
  for (let i = 0; i < 16; i++) { const a = (i / 8) * Math.PI, q = i % 4 ? 0.9 : 0.72; g.beginPath(); g.moveTo(Math.sin(a) * r * q, -Math.cos(a) * r * q); g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); g.stroke(); }
  g.rotate(needle);
  for (const [s, dark, light] of [[1, RED, '#c4705f'], [-1, INK, '#8a93a6']] as const) for (const [h, c] of [[-1, dark], [1, light]] as const) { g.beginPath(); g.moveTo(0, -s * r * 0.68); g.lineTo(h * r * 0.21, 0); g.lineTo(0, 0); g.closePath(); g.fillStyle = c; g.fill(); }
  g.beginPath(); g.arc(0, 0, r * 0.08, 0, 7); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.stroke();
  g.restore();
}
/** `l`: her length; `way` 1 or -1: forwards or back. */
export function ferry(g: G, p: { x: number; y: number; a: number }, l: number, way: number) {
  const h = l * 0.42;
  g.save(); g.translate(p.x, p.y); g.rotate(p.a + (way < 0 ? Math.PI : 0)); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-l / 2, -h / 2); g.lineTo(l * 0.2, -h / 2); g.quadraticCurveTo(l * 0.46, -h * 0.4, l * 0.56, 0); g.quadraticCurveTo(l * 0.46, h * 0.4, l * 0.2, h / 2); g.lineTo(-l / 2, h / 2); g.closePath();
  g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = Math.max(1.3, l * 0.055); g.stroke();
  g.fillStyle = GREEN; g.beginPath(); g.roundRect(-l * 0.3, -h * 0.26, l * 0.42, h * 0.52, 2); g.fill(); g.stroke();
  g.beginPath(); g.arc(-l * 0.1, 0, h * 0.14, 0, 7); g.fillStyle = OCHRE; g.fill(); g.stroke(); g.restore();
}
/** `s`: her size; her middle is x, y. `step` 0..1: how far a step has come; `fly` 0..1; `t` in milliseconds beats the wings. */
export function pigeon(g: G, b: { x: number; y: number }, s: number, step: number, fly: number, t: number) {
  const k = s / 30, nod = Math.sin(step * Math.PI) * 2.4;
  g.save(); g.translate(b.x, b.y + s * 0.5); g.scale(k, k); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK;
  // Pavement under her feet, as she walks where the map ends.
  if (!fly) { g.lineWidth = 1.7; for (const [x, d] of [[-1, step], [4, 1 - step]] as const) { g.beginPath(); g.moveTo(x, -7); g.lineTo(x + (step ? (d - 0.5) * 6 : 0), 0); g.lineTo(x + (step ? (d - 0.5) * 6 : 0) + 3, 0); g.stroke(); } }
  g.fillStyle = '#7d8799'; g.lineWidth = 1.7;
  g.beginPath(); g.moveTo(-17, -9); g.quadraticCurveTo(-6, -21, 5, -18); g.quadraticCurveTo(13, -14, 9, -8); g.quadraticCurveTo(1, -3, -7, -7); g.closePath(); g.fill(); g.stroke();
  g.save(); g.translate(nod, -nod * 0.15);
  g.fillStyle = GREEN; g.beginPath(); g.moveTo(3, -17); g.quadraticCurveTo(5, -29, 11, -28); g.quadraticCurveTo(16, -27, 14, -21); g.quadraticCurveTo(13, -14, 9, -11); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = OCHRE; g.beginPath(); g.moveTo(14.5, -25); g.lineTo(19, -23); g.lineTo(14.5, -22); g.closePath(); g.fill(); g.lineWidth = 1.2; g.stroke(); g.fillStyle = CREAM; g.beginPath(); g.arc(11.5, -24.5, 1.5, 0, 7); g.fill(); g.restore();
  g.lineWidth = 1.7; g.fillStyle = '#59627a'; g.beginPath();
  if (fly) { const f = Math.sin(t / 38) * 11; g.moveTo(-7, -15); g.quadraticCurveTo(-8, -20 - f, -14, -23 - f * 1.3); g.quadraticCurveTo(3, -24 - f, 4, -14); } else { g.moveTo(-12, -11); g.quadraticCurveTo(-4, -17, 3, -14); g.quadraticCurveTo(0, -8, -12, -11); }
  g.closePath(); g.fill(); g.stroke();
  g.restore();
}
