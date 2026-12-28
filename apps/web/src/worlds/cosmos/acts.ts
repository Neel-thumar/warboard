/** Moves by gravity, and what becomes of the taken. */
import type { Beat, Color, PieceSymbol, Square } from '@chess/core';
import { FOOT, fileRank, type Actor } from '../kit/flat';
import { clamp, inOut, linear, mix, outCubic, outQuad, ring, rng, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { CosmosBase } from './base';
import { ORBIT, chip, chips } from './fates';
import { INK, drawPiece } from './pieces';
import type { G } from './sky';
import { paintThread, wayTo } from './thread';

const LONG: Record<PieceSymbol, number> = { p: 600, n: 880, b: 680, r: 900, q: 800, k: 760 };
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export abstract class CosmosActs extends CosmosBase {
  // ------------------------------------------------------------------ moves
  protected moveScene(s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }): number {
    const brisk = pace === 'brisk', [f1, r1] = fileRank(beat.to), file = Number(beat.to.charCodeAt(0) - 97), taking = !!beat.capture && !beat.capture.enPassant;
    const far = Math.hypot(f1 - from.file, r1 - from.rank);
    this.stir(brisk ? 0.6 : 1);
    s.effect(0, () => this.stir(brisk ? 0.6 : 1));
    if (this.calm) { const dur = brisk ? 180 : 420; this.fade(s, a, beat.to, 0, dur); s.effect(dur, () => this.sound.land(a.type, file, brisk)); return dur * 0.5; }
    if (from.held || brisk) {
      const dur = from.held ? 130 : a.type === 'r' || a.type === 'q' ? 240 : 210;
      this.glide(s, a, beat.to, 0, dur, from.held ? 0 : a.type === 'n' ? 0.55 : 0.08, from, from.held ? outCubic : inOut);
      if (from.held) s.tween(0, dur, (v) => { a.lift = 0.45 * (1 - v); }, outQuad);
      if (!brisk && a.type === 'r') this.sink(s, a, dur, 0.1);
      s.effect(dur, () => this.sound.land(a.type, file, brisk));
      return taking ? dur * 0.7 : dur;
    }
    const dur = LONG[a.type] * clamp(0.86 + far * 0.035, 0.9, 1.12) * (a.type === 'r' ? 0.78 : a.type === 'p' ? 1 : 0.94) * (pace === 'film' ? 1.12 : 1);
    if (taking) return this.approach(s, a, beat.to, dur, from);
    this.travel(s, a, from, { file: f1, rank: r1 }, 0, dur);
    s.effect(dur * 0.93, () => this.sound.land(a.type, file));
    return dur;
  }
  /** The way each kind has of getting from one place to another. */
  protected travel(s: Scene, a: Actor, from: { file: number; rank: number }, to: { file: number; rank: number }, t: number, dur: number, whole = true) {
    const df = to.file - from.file, dr = to.rank - from.rank, far = Math.hypot(df, dr) || 1, way = (this.place.flipped ? -1 : 1) * sign(df);
    const go = (v: number) => { a.file = mix(from.file, to.file, v); a.rank = mix(from.rank, to.rank, v); };
    switch (a.type) {
      case 'p':
        // A small moon drifts, is a little too far, and settles.
        s.tween(t, dur, (_, u) => { const v = u < 0.72 ? inOut(u / 0.72) * 1.045 : 1 + 0.045 * Math.cos(((u - 0.72) / 0.28) * Math.PI * 1.5) * (1 - (u - 0.72) / 0.28); go(u >= 1 ? 1 : v); a.lift = u >= 1 ? 0 : 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.15)); a.lean = u >= 1 ? 0 : 0.05 * way * Math.sin(Math.PI * 2 * u); }, linear);
        break;
      case 'r':
        // Too heavy for the sheet: it carries its own hollow with it.
        s.tween(t, dur * 0.94, (v, u) => { go(v); this.dent = u >= 1 ? this.dent : { file: a.file, rank: a.rank, deep: 0.15 * Math.sin(Math.PI * Math.min(1, u * 1.05) * 0.62) }; }, inOut);
        s.call(t + dur * 0.94 + 1, () => { go(1); });
        this.sink(s, a, t + dur * 0.92, 0.14);
        break;
      case 'b': {
        // A comet: it hardly gets up, but its tail is long.
        s.tween(t, dur, (_, u) => { const v = u ** 1.7 / (u ** 1.7 + (1 - u) ** 2.1); go(v); a.lean = u >= 1 ? 0 : way * 0.17 * Math.sin(Math.PI * u) ** 0.7; a.lift = u >= 1 ? 0 : 0.1 * Math.sin(Math.PI * u); }, linear);
        const c0 = () => this.spot(from);
        this.paint(s, t + dur * 0.1, dur * 1.08, (g, u) => this.tail(g, c0(), this.spot(a), a.color, u, far), true);
        break;
      }
      case 'n': {
        // From star to star: the figure is drawn first, then he follows it in two leaps.
        const longFile = Math.abs(df) > Math.abs(dr), bend = longFile ? { file: to.file, rank: from.rank } : { file: from.file, rank: to.rank }, half = longFile ? { file: from.file + df / 2, rank: from.rank } : { file: from.file, rank: from.rank + dr / 2 };
        const nodes = [from, half, bend, to];
        this.paint(s, t, dur * 1.1, (g, u) => this.figure(g, nodes, clamp(u / 0.3), 1 - clamp((u - 0.78) / 0.22), a.color), true);
        const hop = (p: typeof from, q: typeof from, at: number, d: number, high: number) => s.tween(at, d, (v, u) => { a.file = mix(p.file, q.file, v); a.rank = mix(p.rank, q.rank, v); a.lift = u >= 1 ? 0 : high * 4 * u * (1 - u); a.lean = u >= 1 ? 0 : way * 0.12 * Math.sin(Math.PI * 2 * u); }, (u) => u * u * (3 - 2 * u));
        if (whole) { hop(from, bend, t + dur * 0.2, dur * 0.42, 0.62); hop(bend, to, t + dur * 0.64, dur * 0.36, 0.42); } else hop(from, to, t, dur, 0.42);
        break;
      }
      case 'q': {
        // She does not go straight. Fast at first, then slower and slower, as on the far side of an orbit.
        const bow = Math.min(0.62, 0.1 + far * 0.075) * (this.toward('e4') > 0 ? 1 : -1), nx = -dr / far, ny = df / far;
        const at = (v: number) => ({ file: mix(from.file, to.file, v) + nx * bow * Math.sin(Math.PI * v), rank: mix(from.rank, to.rank, v) + ny * bow * Math.sin(Math.PI * v) });
        s.tween(t, dur, (_, u) => { const v = 1 - (1 - u) ** 2.5 * (1 + 1.5 * u * (1 - u)), p = at(clamp(v)); a.file = p.file; a.rank = p.rank; a.lift = u >= 1 ? 0 : 0.14 * Math.sin(Math.PI * Math.min(1, v)) ; a.lean = u >= 1 ? 0 : way * 0.09 * Math.sin(Math.PI * v); }, linear);
        this.paint(s, t, dur * 1.12, (g, u) => {
          const { cell } = this.place, end = clamp(1 - (1 - Math.min(1, u * 1.4)) ** 2.5), fade = 1 - clamp((u - 0.62) / 0.38);
          g.strokeStyle = INK[a.color].light; g.lineWidth = Math.max(1.2, cell * 0.028); g.globalAlpha = 0.75 * fade; g.beginPath();
          for (let i = 0; i <= 40; i++) { const p = this.spot(at((i / 40) * end)); g.lineTo(p.x, p.y + cell * 0.24); } g.stroke();
          for (let i = 0; i <= 6; i++) if (i / 6 <= end) { const p = this.spot(at(i / 6)); this.star(g, p.x, p.y + cell * 0.24, cell * 0.04, INK[a.color].light); }
        }, true);
        break;
      }
      default:
        // The king goes slowly, and everybody near leans towards him.
        s.tween(t, dur, (v, u) => { go(v); a.lift = u >= 1 ? 0 : 0.05 * Math.sin(Math.PI * u); a.lean = u >= 1 ? 0 : way * 0.035 * Math.sin(Math.PI * 2 * u); }, inOut);
        for (const o of this.actors.values()) {
          const d = Math.hypot(o.file - to.file, o.rank - to.rank), x = sign(to.file - o.file) * (this.place.flipped ? -1 : 1);
          if (o === a || d > 2.6 || !x) continue;
          s.tween(t + d * 30, dur, (_, u) => { o.lean = u >= 1 ? 0 : x * (0.15 / Math.max(1, d)) * Math.sin(Math.PI * u) ** 1.3; }, linear);
        }
    }
  }
  /** Weight comes to rest: the sheet gives, and swings back. */
  protected sink(s: Scene, a: Actor, t: number, deep: number) {
    s.tween(t, 300, (_, u) => { this.dent = u >= 1 ? null : { file: a.file, rank: a.rank, deep: deep * (0.55 * (1 - u) ** 2 + 0.75 * ring(1.5, 2.6)(u)) }; }, linear);
    for (const o of this.near(a.square, 1)) { const x = sign(a.file - o.file); if (x && o !== a) s.tween(t, 300, (_, u) => { o.lean = u >= 1 ? 0 : x * 0.07 * ring(1.5, 2.4)(u) * (this.place.flipped ? -1 : 1); }, linear); }
  }
  private tail(g: G, from: { x: number; y: number }, at: { x: number; y: number }, color: Color, u: number, far: number) {
    const { cell } = this.place, dx = at.x - from.x, dy = at.y - from.y, gone = Math.hypot(dx, dy);
    if (gone < 2) return;
    const a = Math.atan2(dy, dx), long = Math.min(gone, cell * (1.3 + far * 0.32)) * (1 - clamp((u - 0.62) / 0.38) ** 2), light = 1 - clamp((u - 0.6) / 0.4);
    g.translate(at.x, at.y - cell * 0.05); g.rotate(a); g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const o = (i - 6) / 6, l = long * (1 - o * o * 0.62) * (0.82 + 0.18 * Math.sin(i * 7.3)), y = o * cell * 0.25, k = g.createLinearGradient(0, 0, -l, 0), c = i % 4 === 1 ? '224,154,104' : color === 'w' ? '255,244,218' : '190,208,240';
      k.addColorStop(0, `rgba(${c},${0.85 * light})`); k.addColorStop(0.35, `rgba(${c},${0.4 * light})`); k.addColorStop(1, `rgba(${c},0)`);
      g.strokeStyle = k; g.lineWidth = Math.max(0.8, cell * (0.05 - Math.abs(o) * 0.025)); g.beginPath(); g.moveTo(-cell * 0.05, y * 0.75); g.quadraticCurveTo(-l * 0.5, y * 1.1, -l, y * 1.9); g.stroke();
    }
  }
  protected figure(g: G, nodes: { file: number; rank: number }[], drawn: number, light: number, color: Color) {
    const { cell } = this.place, p = nodes.map((n) => { const c = this.spot(n); return { x: c.x, y: c.y + cell * 0.2 }; }), n = p.length - 1;
    g.globalAlpha = light; g.strokeStyle = g.fillStyle = INK[color].light; g.lineWidth = Math.max(1.2, cell * 0.03); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const u = clamp(drawn * n - i), a = p[i]!, b = p[i + 1]!, d = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = (cell * 0.09) / d;
      if (u > 0.1) { g.beginPath(); g.moveTo(mix(a.x, b.x, e), mix(a.y, b.y, e)); g.lineTo(mix(a.x, b.x, Math.max(e, (1 - e) * u)), mix(a.y, b.y, Math.max(e, (1 - e) * u))); g.stroke(); }
    }
    p.forEach((q, i) => { if (drawn * n >= i - 0.02) this.star(g, q.x, q.y, cell * (i === 0 || i === n ? 0.06 : 0.045), INK[color].light); });
  }

  // ------------------------------------------------------------------ captures
  /** Up to the victim, not on top of him: the last bit is done in `enter`, when there is room. */
  private approach(s: Scene, a: Actor, to: Square, dur: number, from: { file: number; rank: number }) {
    const [f, r] = fileRank(to), df = f - from.file, dr = r - from.rank, far = Math.hypot(df, dr) || 1;
    if (a.type === 'n') {
      const longFile = Math.abs(df) > Math.abs(dr), bend = longFile ? { file: f, rank: from.rank } : { file: from.file, rank: r }, half = longFile ? { file: from.file + df / 2, rank: from.rank } : { file: from.file, rank: from.rank + dr / 2 };
      this.paint(s, 0, dur * 1.3, (g, u) => this.figure(g, [from, half, bend, { file: f, rank: r }], clamp(u / 0.4), 1 - clamp((u - 0.8) / 0.2), a.color), true);
      s.tween(dur * 0.16, dur * 0.5, (v, u) => { a.file = mix(from.file, bend.file, v); a.rank = mix(from.rank, bend.rank, v); a.lift = u >= 1 ? 0 : 0.6 * 4 * u * (1 - u); }, (u) => u * u * (3 - 2 * u));
      return dur * 0.7;
    }
    const k = Math.max(0, 1 - 0.62 / far), stop = { file: from.file + df * k, rank: from.rank + dr * k };
    this.travel(s, a, from, stop, 0, dur * 0.8);
    return dur * 0.8;
  }
  private enter(s: Scene, a: Actor, to: Square, t: number, dur: number) {
    const [f, r] = fileRank(to); let p = { file: a.file, rank: a.rank };
    s.call(t, () => { p = { file: a.file, rank: a.rank }; });
    s.tween(t + 0.5, dur, (v, u) => { a.file = mix(p.file, f, v); a.rank = mix(p.rank, r, v); a.lift = u >= 1 ? 0 : (a.type === 'n' ? 0.4 : 0.07) * Math.sin(Math.PI * u); a.lean = 0; }, inOut);
    s.effect(t + dur * 0.9, () => this.sound.land(a.type, to.charCodeAt(0) - 97));
  }
  /** The piece as a picture of its own, 160 by 160 units, to be pulled apart. */
  protected portrait(a: { type: PieceSymbol; color: Color; id: string }): HTMLCanvasElement {
    const px = Math.ceil(this.place.cell * this.dpr * 1.6 * Math.min(2, this.cam.k)), c = Object.assign(document.createElement('canvas'), { width: px, height: px }), g = c.getContext('2d')!;
    g.scale(px / 160, px / 160); g.translate(30, 30); drawPiece(g, a.type, a.color, this.look(a as Actor));
    return c;
  }
  protected feet(a: { file: number; rank: number }) { const p = this.spot(a); return { x: p.x, y: p.y + (FOOT / 100 - 0.5) * this.place.cell }; }
  protected captureScene(s: Scene, v: Actor, by: Actor, beat: Beat, t: number, pace: Pace) {
    const fate = this.fateOf(beat), brisk = pace === 'brisk', { square } = beat.capture!, color = v.color;
    const place = () => this.corner(square), k = () => this.place.cell / 100;
    if (this.calm) {
      s.tween(t, brisk ? 200 : 700, (u) => { v.alpha = 1 - u; }, linear);
      s.call(t + (brisk ? 210 : 710), () => { v.alpha = 0; this.leaveTrace(beat); });
      if (!brisk) { this.swell(s, t + 500, 900); if (fate === 'hole') { s.tween(t + 400, 1500, (_, u) => { this.heat = u >= 1 ? 1 : 1 + 0.35 * Math.sin(Math.PI * u); }, linear); s.effect(t + 300, () => this.sound.swallow(0.6)); } }
      else s.effect(t, () => this.sound.gulp());
      return;
    }
    const inBox = (g: G, draw: () => void) => { const c = place(); g.translate(c.x, c.y); g.scale(k(), k()); draw(); };
    if (fate === 'hole') return this.pulled(s, v, by, beat, t, pace);
    if (fate === 'transit') return this.covered(s, v, beat, t, brisk);

    const hold = brisk ? 0 : 100, T = t + hold, D = brisk ? 340 : { star: 900, ring: 1250, shoot: 950, nova: 1350, hole: 0, transit: 0 }[fate];
    if (!brisk) { this.enter(s, by, beat.to, T + 240, 300); this.flinch(s, square, T); }
    s.call(T, () => { v.alpha = 0; });
    let pic: HTMLCanvasElement | null = null;
    const own = () => (pic ??= this.portrait(v)), body = (g: G) => g.drawImage(own(), -30, -30, 160, 160);
    if (fate === 'star') {
      // It becomes very small and very clear, and takes its place on the chart.
      const r = this.spotOf(beat);
      s.effect(T, () => this.sound.shrink());
      this.paint(s, T, D, (g, u) => inBox(g, () => {
        const q = clamp(u / 0.55), z = (1 - q) ** 1.6, m = inOut(clamp((u - 0.55) / 0.45)), x = mix(50, r.x, m), y = mix(46, r.y, m);
        if (z > 0.02) { g.save(); g.translate(50, 46); g.rotate(q * q * 2.4); g.scale(z, z); g.translate(-50, -46); body(g); g.restore(); }
        if (u > 0.4) { const f = clamp((u - 0.4) / 0.2); this.star(g, x, y, (3 + 3.5 * Math.sin(Math.PI * clamp((u - 0.4) / 0.35))) * f, INK[color].light); g.strokeStyle = INK[color].light; g.globalAlpha = 0.6 * f; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, mix(30, 7.5, inOut(clamp((u - 0.45) / 0.5))), 0, 7); g.stroke(); }
      }));
    } else if (fate === 'ring') {
      const all = chips(`${beat.ply}${beat.capture!.id}`);
      s.effect(T, () => this.sound.shatter());
      this.paint(s, T, D, (g, u) => inBox(g, () => {
        const q = outCubic(clamp(u / 0.85)), round = (1 - outCubic(u)) * -4.2;
        all.forEach((c, i) => {
          const a = c.a + round, x = mix(c.x, ORBIT.x + Math.cos(a) * ORBIT.rx * c.k, q), y = mix(c.y, ORBIT.y + Math.sin(a) * ORBIT.ry * c.k, q) - Math.sin(Math.PI * q) * 13, z = mix(1, 0, clamp(q * 1.25));
          // First a shard of the body itself, then only matter.
          if (z > 0.03) { const e = 12.5 * z + 2; g.save(); g.translate(x, y); g.rotate((1 - z) * (i % 2 ? 2 : -2)); g.beginPath(); g.moveTo(-e, -e * 0.7); g.lineTo(e * 0.5, -e * 1.1); g.lineTo(e * 1.1, e * 0.5); g.lineTo(-e * 0.4, e); g.closePath(); g.clip(); g.translate(-c.x, -c.y); body(g); g.restore(); }
          else chip(g, x, y, c.r, c.turn + round * 2, color, c.tone);
        });
      }));
    } else if (fate === 'shoot') {
      const i = this.traces.length, to = () => this.newStar(i);
      s.effect(T + D * 0.12, () => this.sound.shoot());
      this.paint(s, T, D, (g, u) => {
        const c = place(), { cell } = this.place, a = { x: c.x + cell / 2, y: c.y + cell / 2 }, b = to(), d = Math.hypot(b.x - a.x, b.y - a.y), w = Math.atan2(b.y - a.y, b.x - a.x);
        const crouch = clamp(u / 0.16), q = clamp((u - 0.16) / 0.7) ** 1.8, x = mix(a.x, b.x, q), y = mix(a.y, b.y, q) - Math.sin(Math.PI * q) * d * 0.06;
        if (q < 0.5) { g.save(); g.translate(x, y); if (q > 0) { g.rotate(w + Math.PI / 2); const z = 1 - q * 2; g.scale(z * (1 - q), z * (1 + q * 4)); } else g.scale(1 + 0.1 * crouch, 1 - 0.14 * crouch); g.drawImage(own(), -0.8 * cell, -0.8 * cell, 1.6 * cell, 1.6 * cell); g.restore(); }
        if (q > 0.02 && u < 0.98) {
          const long = Math.min(d * q, cell * 2.6) * (1 - clamp((u - 0.86) / 0.12)), l = g.createLinearGradient(x, y, x - Math.cos(w) * long, y - Math.sin(w) * long), col = color === 'w' ? '255,246,226' : '194,208,234';
          l.addColorStop(0, `rgba(${col},.95)`); l.addColorStop(1, `rgba(${col},0)`); g.strokeStyle = l; g.lineCap = 'round'; g.lineWidth = Math.max(1.4, cell * 0.045); g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(w) * long, y - Math.sin(w) * long); g.stroke();
          this.star(g, x, y, Math.max(1.9, cell * 0.04), INK[color].light);
        }
      });
    } else {
      s.effect(T + D * 0.24, () => this.sound.nova());
      if (!brisk) this.wave(s, T + D * 0.24, 900, () => { const c = place(); return { x: c.x + this.place.cell / 2, y: c.y + this.place.cell / 2 }; }, 0.5, 0.42);
      const seeds = chips(`${beat.ply}nova`, 40);
      this.paint(s, T, D, (g, u) => inBox(g, () => {
        const swell = u < 0.12 ? 1 + 0.08 * (u / 0.12) : Math.max(0, 1.08 - 1.08 * clamp((u - 0.12) / 0.14) ** 2);
        if (swell > 0.03) { g.save(); g.translate(50, 50); g.scale(swell, swell); g.translate(-50, -50); body(g); g.restore(); }
        const q = clamp((u - 0.25) / 0.75);
        if (q <= 0) return;
        // A thin shell goes out; what it leaves behind comes to rest as wisps.
        const e = outCubic(q);
        g.strokeStyle = INK[color].light; g.globalAlpha = 0.8 * (1 - q) ** 1.4; g.lineWidth = 3.4 * (1 - q) + 0.6; g.beginPath(); g.arc(50, 50, 8 + e * 112, 0, 7); g.stroke();
        for (const c of seeds) { const long = 0.12 + c.tone * 0.3, d = (30 + (c.k - 0.9) * 70) * outCubic(clamp(q * 1.5)); g.strokeStyle = c.tone < 0.25 ? '#e09a68' : INK[color].light; g.globalAlpha = (0.15 + 0.5 * (1 - q)) * clamp(q * 8); g.lineWidth = 0.8 + c.r * 0.4; g.beginPath(); g.ellipse(50, 52, d, d * 0.94, 0, c.a, c.a + long); g.stroke(); }
        this.star(g, 50, 50, 5 * (1 - q) ** 2, '#fff6e2');
      }));
    }
    s.call(T + D * (fate === 'nova' ? 0.8 : 0.985), () => this.leaveTrace(beat));
    if (!brisk) this.swell(s, T + D, 400);
  }
  /** Where the small star of this capture will stand: as in paintRemains. */
  private spotOf(beat: Beat) { const r = rng(`${beat.ply}${beat.capture!.id}`); return { x: r() < 0.5 ? 17 : 83, y: r() < 0.5 ? 17 : 32 }; }
  protected flinch(s: Scene, square: Square, t: number, k = 1) {
    const [f] = fileRank(square);
    for (const o of this.near(square, 1)) { const x = sign(o.file - f); if (x) s.tween(t + 60, 420, (_, u) => { o.lean = u >= 1 ? 0 : x * 0.09 * k * Math.sin(Math.PI * u) * (1 - u * 0.4) * (this.place.flipped ? -1 : 1); }, linear); }
  }
  /** En passant: somebody walks by, and it gets dark behind him. */
  private covered(s: Scene, v: Actor, beat: Beat, t: number, brisk: boolean) {
    const D = brisk ? 340 : 1100, T = brisk ? t : t * 0.55, way = sign(fileRank(beat.to)[0] - fileRank(beat.from)[0]) * (this.place.flipped ? -1 : 1) || 1;
    let pic: HTMLCanvasElement | null = null;
    s.effect(T, () => this.sound.transit());
    s.call(T, () => { v.alpha = 0; });
    this.paint(s, T, D, (g, u) => {
      const c = this.corner(beat.capture!.square), k = this.place.cell / 100, r = 58, x = 50 - way * (r * 2.05) * (1 - inOut(u)), y = 48;
      g.translate(c.x, c.y); g.scale(k, k);
      g.save(); g.beginPath(); g.rect(-40, -40, 180, 180); g.moveTo(x + r, y); g.arc(x, y, r, 0, 7, true); g.clip('evenodd');
      g.drawImage((pic ??= this.portrait(v)), -30, -30, 160, 160); g.restore();
      g.strokeStyle = INK[v.color].light; g.lineWidth = 1.6; g.globalAlpha = 0.75 * Math.sin(Math.PI * u) ** 0.6; g.beginPath(); g.arc(x, y, r, way > 0 ? -0.75 : Math.PI - 0.75, way > 0 ? 0.75 : Math.PI + 0.75); g.stroke();
    }, true);
    s.call(T + D * 0.97, () => this.leaveTrace(beat));
    if (!brisk) this.swell(s, T + D, 400);
  }
  /** The one to remember. */
  private pulled(s: Scene, v: Actor, by: Actor, beat: Beat, t: number, pace: Pace) {
    const brisk = pace === 'brisk', queen = v.type === 'q', first = beat.facts.includes('firstBlood');
    const hold = brisk ? 0 : 130, tug = brisk ? 60 : 420, D = brisk ? 340 : queen ? 2150 : first ? 2150 : 1700, T = t + hold + tug, end = T + D;
    let pic: HTMLCanvasElement | null = null, way: ReturnType<typeof wayTo> | null = null;
    // First only a feeling: he leans, and so does everybody round him.
    if (!brisk) {
      for (const o of [v, ...this.near(beat.capture!.square, 1)]) {
        const x = sign(this.plan.hole.x - this.spot(o).x), k = o === v ? 0.2 : 0.075;
        s.tween(t + hold, tug, (u) => { o.lean = x * k * u; }, (u) => u * u);
        if (o !== v) s.tween(T + D * 0.35, 700, (_, u) => { o.lean = u >= 1 ? 0 : x * k * (1 - u) * Math.cos(u * 7); }, linear);
      }
      this.enter(s, by, beat.to, T + D * 0.36, 380);
    }
    s.effect(T - tug * 0.5, () => this.sound.fall((D + tug * 0.5) / 1000));
    s.call(T, () => { v.alpha = 0; v.lean = 0; });
    this.paint(s, T, D, (g, u) => {
      way ??= wayTo(this.feet(v), this.place.cell * 0.82, this.hole, this.plan.lean, brisk ? 0.8 : 1.6);
      paintThread(g, way, (pic ??= this.portrait(v)), this.place.cell, v.color, u);
    });
    s.effect(T + D * 0.4, () => this.stir(2.4));
    s.effect(T + D * 0.7, () => this.stir(2.4));
    s.effect(end - D * 0.06, () => { this.sound.swallow(brisk ? 0.4 : queen ? 1.15 : 0.9); this.stir(3); });
    s.call(end - 20, () => this.leaveTrace(beat));
    if (brisk) return;
    s.tween(end - D * 0.1, 1500, (_, u) => { this.heat = u >= 1 ? 1 : 1 + (queen ? 0.95 : 0.6) * Math.sin(Math.PI * Math.min(1, u * 1.6)) ** 2 * (u < 0.625 ? 1 : 0); }, linear);
    this.swell(s, end, 700);
    this.wave(s, end - 40, queen ? 1600 : 1600, () => this.hole, queen ? 1.55 : first ? 1.2 : 0.85);
    if (queen) this.wave(s, end + 280, 1250, () => this.hole, 0.8);
  }
}
