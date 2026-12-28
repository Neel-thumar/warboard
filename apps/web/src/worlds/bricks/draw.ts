/**
 * The pieces drawn flat: the same bricks as in the 3D world (parts.ts), seen from the front and a little from above.
 * For the interface and the first page. No three.js here.
 */
import type { Color, PieceSymbol } from '@chess/core';
import type { DrawPiece } from '../kit/hud';
import { BUILD, PLATE, TONES, type Part, type Tone } from './parts';

type G = CanvasRenderingContext2D;
/** Units per stud, across and up, so that every piece fills its square of 100 well. */
const SIZE: Record<PieceSymbol, [number, number]> = { p: [13.8, 14], r: [13.4, 13.8], n: [13.4, 13.2], b: [11.8, 10.1], q: [11.6, 9.1], k: [12, 8.3] };
/** How far one looks from above. */
const TILT = 0.17;
/** How high a slope still is at its low end: a horse needs a nose. */
const LOW = 0.42;
/** From here up the parts stand beside each other: those at the back are drawn first. */
const CROWN: Partial<Record<PieceSymbol, number>> = { q: 15.6, r: 11, n: 12.6 };

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const blend = (a: string, b: string, t: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`; };

export type Plastic = { base: string; light: string; shade: string; joint: string };
/** One colour of plastic: itself, in the light, in the shade, and the line where two bricks meet. */
export const plastic = (base: string, dark = false): Plastic => dark
  ? { base, light: blend(base, '#dfe6f2', 0.3), shade: blend(base, '#07080d', 0.48), joint: blend(base, '#05060a', 0.72) }
  : { base, light: blend(base, '#ffffff', 0.72), shade: blend(base, '#7a5b46', 0.36), joint: blend(base, '#4b3526', 0.6) };
export const LINE: Record<Color, string> = { w: '#4a3a2e', b: '#0f1117' };
const LOOK: Record<Color, Plastic[]> = {
  w: TONES.w.map((c) => plastic(c)),
  b: TONES.b.map((c, i) => plastic(c, i < 3)),
};

type View = { sx: number; sy: number; foot: number; side: boolean };
const viewOf = (type: PieceSymbol): View => { const [sx, sy] = SIZE[type]; return { sx, sy, foot: 88 - (BUILD[type][0]!.a / 2) * sx * TILT, side: type === 'n' }; };
/** Across, towards the eye: the knight is seen from its side and looks to the left. */
const across = (v: View, x: number, z: number) => (v.side ? -x : z), near = (v: View, x: number, z: number) => (v.side ? -z : x);
const X = (v: View, x: number, z: number) => 50 + across(v, x, z) * v.sx;
const Y = (v: View, x: number, y: number, z: number) => v.foot - y * PLATE * v.sy + near(v, x, z) * v.sx * TILT;

type Face = { path: Path2D; lit: number };
/** The faces of a box or a slope that can be seen, from the back to the front. `lit`: -1 in the shade, 0 as it is, 1 in the light. */
function faces(q: Part, v: View): Face[] {
  const c = Math.cos(q.turn ?? 0), s = Math.sin(q.turn ?? 0), low = q.kind === 'slope' ? q.h * LOW : q.h;
  const at = (i: number, up: boolean) => {
    const u = ((i === 0 || i === 3 ? -1 : 1) * q.a) / 2, w = ((i < 2 ? -1 : 1) * q.b) / 2, x = q.x + u * c + w * s, z = q.z - u * s + w * c;
    return { x, z, sx: X(v, x, z), sy: Y(v, x, q.y + (up ? (u > 0 ? low : q.h) : 0), z) };
  };
  const quad = (p: { sx: number; sy: number }[]) => { const o = new Path2D(); p.forEach((k, i) => (i ? o.lineTo(k.sx, k.sy) : o.moveTo(k.sx, k.sy))); o.closePath(); return o; };
  const top = [0, 1, 2, 3].map((i) => at(i, true)), out: Face[] = [{ path: quad(top), lit: 1 }];
  for (let i = 0; i < 4; i++) {
    const a = at(i, false), b = at((i + 1) % 4, false), mx = (a.x + b.x) / 2 - q.x, mz = (a.z + b.z) / 2 - q.z, n = Math.hypot(mx, mz);
    if (near(v, mx, mz) / n < 0.05) continue;
    const k = across(v, mx, mz) / n;
    out.push({ path: quad([a, b, top[(i + 1) % 4]!, top[i]!]), lit: Math.abs(k) < 0.3 ? 0 : k < 0 ? 0.35 : -0.7 });
  }
  return out;
}

function round(cx: number, y0: number, y1: number, r0: number, r1: number) {
  const p = new Path2D();
  p.moveTo(cx - r0, y0); p.ellipse(cx, y0, r0, r0 * TILT, 0, Math.PI, 0, true); p.lineTo(cx + r1, y1); p.ellipse(cx, y1, r1, r1 * TILT, 0, 0, Math.PI, true); p.closePath();
  return p;
}
const oval = (cx: number, cy: number, rx: number, ry: number) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, 0, 0, 7); return p; };

/** The outline of a part. */
function shell(q: Part, v: View): Path2D {
  const cx = X(v, q.x, q.z), y0 = Y(v, q.x, q.y, q.z), y1 = Y(v, q.x, q.y + q.h, q.z), r0 = (q.a / 2) * v.sx, r1 = (q.b / 2) * v.sx, p = new Path2D();
  if (q.lean) return oval(cx, y0, r0, r0);
  switch (q.kind) {
    case 'round': case 'cone': return round(cx, y0, y1, r0, r1);
    case 'ball': return oval(cx, (y0 + y1) / 2, r0, (y0 - y1) / 2);
    case 'dome': p.moveTo(cx - r0, y0); p.ellipse(cx, y0, r0, r0 * TILT, 0, Math.PI, 0, true); p.ellipse(cx, y0, r0, y0 - y1, 0, 0, Math.PI, true); p.closePath(); return p;
    case 'mitre': {
      const h = y0 - y1;
      p.moveTo(cx - r0 * 0.62, y0); p.ellipse(cx, y0, r0 * 0.62, r0 * 0.62 * TILT, 0, Math.PI, 0, true);
      p.bezierCurveTo(cx + r0 * 1.22, y0 - h * 0.2, cx + r0 * 1.12, y0 - h * 0.52, cx, y1); p.bezierCurveTo(cx - r0 * 1.12, y0 - h * 0.52, cx - r0 * 1.22, y0 - h * 0.2, cx - r0 * 0.62, y0); p.closePath();
      return p;
    }
    default: for (const f of faces(q, v)) p.addPath(f.path); return p;
  }
}
/** Light falls from the left: a soft edge, one clean reflection, then slowly into the shade. */
function sheen(g: G, m: Plastic, x: number, r: number) {
  const f = g.createLinearGradient(x - r, 0, x + r, 0);
  f.addColorStop(0, blend(m.base, m.shade, 0.35)); f.addColorStop(0.13, m.base); f.addColorStop(0.2, m.light); f.addColorStop(0.3, m.light); f.addColorStop(0.37, m.base); f.addColorStop(0.62, m.base); f.addColorStop(1, m.shade);
  return f;
}
/** A knob on a flat top. x, y: the middle of its foot. */
export function knob(g: G, m: Plastic, x: number, y: number, r: number, high: number, tilt = TILT) {
  const p = new Path2D(); p.ellipse(x, y, r, r * tilt, 0, 0, Math.PI); p.lineTo(x - r, y - high); p.ellipse(x, y - high, r, r * tilt, 0, Math.PI, Math.PI * 2); p.closePath();
  g.fillStyle = m.shade; g.fill(p); g.strokeStyle = m.joint; g.lineWidth = r * 0.22; g.stroke(p);
  g.fillStyle = blend(m.base, m.light, 0.5); g.beginPath(); g.ellipse(x, y - high, r, r * tilt, 0, 0, 7); g.fill();
}

/** One part in its place. `under`: something wider lies on it and keeps the light away. */
function paint(g: G, q: Part, v: View, color: Color, under: boolean, m: Plastic = LOOK[color][q.tone as Tone]!) {
  const cx = X(v, q.x, q.z), y0 = Y(v, q.x, q.y, q.z), y1 = Y(v, q.x, q.y + q.h, q.z), r0 = (q.a / 2) * v.sx, r1 = (q.b / 2) * v.sx, p = shell(q, v);
  g.lineJoin = 'round';
  if (q.lean) { g.fillStyle = m.base; g.fill(p); g.fillStyle = color === 'w' ? '#ffffff' : '#14161d'; g.beginPath(); g.arc(cx - r0 * 0.25, y0 - r0 * 0.3, r0 * 0.36, 0, 7); g.fill(); return; }
  if (q.kind === 'box' || q.kind === 'slope') {
    for (const f of faces(q, v)) { g.fillStyle = f.lit > 0 ? blend(m.base, m.light, f.lit * 0.8) : blend(m.base, m.shade, -f.lit); g.fill(f.path); g.strokeStyle = m.joint; g.lineWidth = 1; g.stroke(f.path); }
    if (v.side && q.b > 1) {
      // The bevel catches the light along the left and the upper edge.
      const x0 = X(v, q.x + q.a / 2, q.z), x1 = X(v, q.x - q.a / 2, q.z), d = near(v, 0, -q.b / 2) * v.sx * TILT, up = q.kind === 'slope' ? y0 + d - (y0 - y1) * LOW : y1 + d;
      g.strokeStyle = m.light; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + 2, y0 + d - 2.4); g.lineTo(x0 + 2, up + 2.2); g.lineTo(x1 - 2, y1 + d + 2.2); g.stroke();
    }
    // A nostril, on the one slope that is a nose.
    if (v.side && q.kind === 'slope' && q.a > 1 && q.y < 12) { g.fillStyle = LOOK[color][3]!.base; g.beginPath(); g.arc(X(v, q.x + q.a * 0.3, q.z), y0 - (y0 - y1) * 0.24, 1.3, 0, 7); g.fill(); }
  } else if (q.kind === 'ball' || q.kind === 'dome' || q.kind === 'mitre') {
    const mid = q.kind === 'ball' ? (y0 + y1) / 2 : y0 - (y0 - y1) * 0.42, high = Math.max(r0, (y0 - y1) * 0.6), f = g.createRadialGradient(cx - r0 * 0.34, mid - high * 0.36, r0 * 0.1, cx - r0 * 0.1, mid - high * 0.05, high * 1.22);
    f.addColorStop(0, blend(m.base, m.light, 0.75)); f.addColorStop(0.3, m.base); f.addColorStop(0.62, m.base); f.addColorStop(1, m.shade);
    g.fillStyle = f; g.fill(p); g.strokeStyle = m.joint; g.lineWidth = 1; g.stroke(p);
    g.save(); g.clip(p); g.lineCap = 'round';
    if (q.kind === 'mitre') {
      g.strokeStyle = LINE[color]; g.lineWidth = 5; g.beginPath(); g.moveTo(cx + r0 * 0.1, y0 - (y0 - y1) * 0.36); g.lineTo(cx + r0 * 1.05, y0 - (y0 - y1) * 0.72); g.stroke();
      g.strokeStyle = LOOK[color][2]!.base; g.lineWidth = 2.2; g.stroke();
    }
    // One window in the reflection.
    g.fillStyle = color === 'w' ? '#ffffff' : 'rgba(235,241,250,.62)'; g.beginPath(); g.ellipse(cx - r0 * 0.42, mid - high * 0.36, r0 * 0.15, r0 * 0.27, 0.6, 0, 7); g.fill();
    g.restore();
  } else {
    g.fillStyle = sheen(g, m, cx, Math.max(r0, r1)); g.fill(p); g.strokeStyle = m.joint; g.lineWidth = 1; g.stroke(p);
    const top = oval(cx, y1, r1, r1 * TILT);
    g.fillStyle = blend(m.base, m.light, 0.6); g.fill(top); g.lineWidth = 0.8; g.stroke(top);
  }
  if (under) { g.save(); g.clip(p); g.fillStyle = color === 'w' ? 'rgba(90,64,42,.26)' : 'rgba(4,5,9,.42)'; g.beginPath(); g.ellipse(cx, y1 + r1 * TILT * 0.6, r1 * 1.3, r1 * TILT + 2.6, 0, 0, 7); g.fill(); g.restore(); }
  if (q.studs || (q.kind === 'box' && q.turn !== undefined)) knob(g, m, cx, y1, Math.min(0.3 * v.sx, r0 * 0.62), 0.17 * v.sy);
}

/** The battlements, turned so that three of them stand against the sky with clear gaps between them. */
const merlon = (q: Part): Part => { const t = Math.atan2(q.z, q.x) + Math.PI / 6; return { ...q, a: q.a * 0.8, b: q.b * 0.7, x: Math.cos(t) * 1.46, z: Math.sin(t) * 1.46, turn: -t }; };
/** A crown in the third colour, wide open and with its ball held high: small and flat, she would pass for a rook. */
const crown = (q: Part): Part => (q.y < 15.6 ? q : q.kind === 'ball' ? { ...q, a: 1.9, b: 1.9, h: 4.4, y: 17.2 } : { ...q, x: q.x * 1.2, z: q.z * 1.2, a: 0.95, b: 0.2, h: 3.4, tone: 2 });
const SHOWN = Object.fromEntries((Object.keys(BUILD) as PieceSymbol[]).map((type) => [type, type === 'r' ? BUILD.r.map((q) => (q.turn === undefined ? q : merlon(q))) : type === 'q' ? BUILD.q.map(crown) : BUILD[type]])) as Record<PieceSymbol, Part[]>;

const ORDER = Object.fromEntries((Object.keys(BUILD) as PieceSymbol[]).map((type) => {
  const v = viewOf(type), from = CROWN[type] ?? Infinity, all = SHOWN[type].map((q, i) => ({ q, i })).filter(({ q }) => !q.lean || near(v, q.x, q.z) > 0);
  const key = (q: Part, i: number) => (q.y >= from ? 1000 + near(v, q.x, q.z) : i);
  all.sort((a, b) => Number(!!a.q.lean) - Number(!!b.q.lean) || key(a.q, a.i) - key(b.q, b.i));
  return [type, all.map(({ q, i }) => ({ q, i, under: SHOWN[type].some((o) => o !== q && !o.x && !o.z && !q.x && !q.z && Math.abs(o.y - q.y - q.h) < 0.1 && o.a > q.b + 0.2 && o.kind === 'round') }))];
})) as Record<PieceSymbol, { q: Part; i: number; under: boolean }[]>;

/** How many bricks a piece is made of. */
export const count = (type: PieceSymbol) => BUILD[type].length;
/** Where a part is just now: moved by x, y (in units of the 100 box), turned and sized about its own middle, perhaps in another colour. `null`: not there. */
export type Shift = { x: number; y: number; turn?: number; size?: number; color?: string } | null;
/** The piece with every brick where `at` wants it. `i` counts from the ground up. */
export function drawBricks(g: G, type: PieceSymbol, color: Color, at?: (i: number, part: Part) => Shift) {
  const v = viewOf(type), list = ORDER[type].map((o) => ({ ...o, s: at ? at(o.i, o.q) : { x: 0, y: 0 } })).filter((o) => o.s);
  const put = (o: (typeof list)[number], fn: () => void) => {
    const s = o.s!;
    if (!s.x && !s.y && !s.turn && s.size === undefined) return fn();
    const cx = X(v, o.q.x, o.q.z), cy = Y(v, o.q.x, o.q.y + o.q.h / 2, o.q.z);
    g.save(); g.translate(cx + s.x, cy + s.y); g.rotate(s.turn ?? 0); if (s.size !== undefined) g.scale(s.size, s.size); g.translate(-cx, -cy); fn(); g.restore();
  };
  g.lineJoin = 'round'; g.strokeStyle = LINE[color];
  for (const o of list) if (!o.q.lean) put(o, () => { g.lineWidth = 4.6; g.strokeStyle = LINE[color]; g.stroke(shell(o.q, v)); });
  for (const o of list) put(o, () => paint(g, o.q, v, color, o.under, o.s!.color ? plastic(o.s!.color, color === 'b') : undefined));
}
export const drawPiece: DrawPiece = (g, type, color) => drawBricks(g, type, color);
