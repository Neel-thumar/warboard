/** The rare things: arrival, check, castling, promotion, and the five ways it can end. */
import type { Beat, Color, PromotionPiece, Result, Square } from '@chess/core';
import { centre, fileRank, type Actor, type Place } from '../kit/flat';
import { clamp, inOut, linear, mix, outBack, outCubic, outQuad, type Scene } from '../kit/timeline';
import type { Marks, Pace } from '../types';
import { CosmosActs } from './acts';
import { DARK, LIGHT, isDark } from './board';
import { holeAhead, paintHole } from './hole';
import { INK } from './pieces';
import { dice, type G } from './sky';
import { paintThread, wayTo } from './thread';

/** Radius of the hole under a beaten king, in squares. */
const PIT = 0.86;
type P = { x: number; y: number };
/** The life of a star, from the first dull red on. */
const AGES = ['#6e2318', '#b8522c', '#e59a58', '#f8dfae', '#fdfaf2'];
/** Points of the horse that light up first, in a square of 100. */
const JOINTS: [number, number][] = [[24, 52], [36, 30], [44, 20], [57, 28], [66, 40], [68, 55], [60, 68], [30, 80], [74, 80]];

export abstract class CosmosRites extends CosmosActs {
  /** The pit under a beaten king: how far open, and how far the sheets round it have gone. */
  private pit: { square: Square; open: number; fall: number; size: number } | null = null;
  private beneath: HTMLCanvasElement | null = null; private table: HTMLCanvasElement | null = null;
  /** The new star, when all is quiet. */
  private born: { square: Square; u: number } | null = null;
  private bond = 0; private dim = 0;
  /** Check is shown when the orbit has closed, not before. */
  private closing = false;

  protected reset() {
    super.reset();
    this.pit = this.born = null; this.bond = this.dim = 0; this.closing = false;
    this.clear();
  }
  protected paintMarks(g: G, m: Marks, place: Place, box: (s: Square) => P) { super.paintMarks(g, this.closing ? { ...m, check: null } : m, place, box); }

  // ------------------------------------------------------------------ arrival
  protected arriveScene(s: Scene, actors: Actor[], pace: Pace) {
    const k = pace === 'brisk' ? 0.45 : 1;
    this.stir(1.4);
    for (const a of actors) {
      const back = a.color === 'w' ? a.rank : 7 - a.rank, t = (260 + Math.abs(a.file - 3.5) * 95 + back * 330) * k;
      a.alpha = 0; a.sx = a.sy = 0.05;
      s.tween(t, 520 * k, (v, u) => { a.alpha = clamp(u * 4); a.sx = u >= 1 ? 1 : 0.1 + 0.9 * v; a.sy = u >= 1 ? 1 : Math.max(0.1, 0.1 + 0.9 * v); }, outBack(1.1));
      if ((a.file + back) % 2 === 0) s.effect(t + 120, () => this.sound.star(a.file, 0.022));
    }
    // First there are only stars, then lines between them, then somebody stands there.
    for (const color of ['w', 'b'] as const) for (const row of [0, 1]) {
      const line = actors.filter((a) => a.color === color && (a.color === 'w' ? a.rank : 7 - a.rank) === row).sort((a, b) => a.file - b.file);
      if (line.length) this.paint(s, 40 * k + row * 300 * k, 1500 * k, (g, u) => this.figure(g, line.map((a) => ({ file: a.file, rank: a.rank })), clamp(u / 0.45), 0.8 * (1 - clamp((u - 0.55) / 0.45)), color), true);
    }
  }

  // ------------------------------------------------------------------ check and castling
  protected checkScene(s: Scene, king: Actor, beat: Beat, t: number, pace: Pace) {
    if (beat.end) { this.closing = true; s.call(t, () => { this.closing = false; }); return; }
    const brisk = pace === 'brisk', D = brisk ? 150 : 780, twice = beat.check!.from.length > 1;
    this.closing = true;
    s.call(t + (brisk ? 65 : D), () => { this.closing = false; });
    if (brisk) t = Math.max(0, t - 85);
    s.effect(t, () => this.sound.tighten());
    if (this.calm) return;
    const from = this.mid(beat.check!.from[0]!), at = () => this.spot(king);
    this.paint(s, t, D, (g, u) => {
      const p = at(), { cell } = this.place, a0 = Math.atan2(from.y - p.y, from.x - p.x), v = outCubic(u);
      for (const i of twice ? [0, 1, 2, 3] : [0, 1, 2]) {
        const r = cell * mix(2.4 + i * 0.5, 0.46, clamp(v * 1.12 - i * 0.04)), flat = mix(0.55, 0.93, v);
        g.strokeStyle = i ? `rgba(224,138,80,${0.5 * u})` : '#e08a50'; g.lineWidth = mix(1, cell * (i ? 0.02 : 0.055), v);
        g.beginPath(); g.ellipse(p.x, p.y, r, r * flat, i * (twice ? 1.1 : 0.5) * (1 - v), 0, 7); g.stroke();
        if (!i) { const a = a0 - v * 5.6; this.star(g, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * flat, cell * 0.06, '#ffd9b4'); }
      }
    }, true);
    if (!brisk) s.tween(t + D * 0.5, 420, (_, u) => { king.sx = u >= 1 ? 1 : 1 - 0.07 * Math.sin(Math.PI * u); king.sy = u >= 1 ? 1 : 1 + 0.05 * Math.sin(Math.PI * u); }, linear);
  }
  /** King and tower are two bodies about one point: he passes in front, it passes behind. */
  protected moveScene(s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }) {
    if (!beat.castle || pace === 'brisk' || this.calm || from.held) return super.moveScene(s, a, beat, pace, from);
    this.stir(1.4);
    this.swing(s, a, from, beat.to, 0, 1, 1250);
    s.effect(80, () => this.sound.pair());
    s.effect(1230, () => this.sound.land('k'));
    return 1250;
  }
  private swing(s: Scene, a: Actor, from: { file: number; rank: number }, to: Square, t: number, side: 1 | -1, dur: number) {
    const [f1, r1] = fileRank(to), c = (from.file + f1) / 2, w = (f1 - from.file) / 2, down = this.place.flipped ? 1 : -1, bow = 0.5 * side * down;
    s.tween(t, dur, (v, u) => { const x = Math.PI * v; a.file = u >= 1 ? f1 : c - w * Math.cos(x); a.rank = u >= 1 ? r1 : r1 + bow * Math.sin(x); a.lift = u >= 1 ? 0 : side * 0.14 * Math.sin(x) + 0.14 * Math.sin(x); const z = u >= 1 ? 1 : 1 + 0.1 * side * Math.sin(x); a.sx = a.sy = z; }, inOut);
    this.paint(s, t, dur * 1.35, (g, u) => {
      const p = centre(this.place, c, r1), { cell } = this.place;
      g.strokeStyle = INK[a.color].light; g.globalAlpha = 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.6; g.lineWidth = Math.max(1.2, cell * 0.026);
      g.beginPath(); g.ellipse(p.x, p.y + cell * 0.22, Math.abs(w) * cell, 0.5 * cell, 0, 0, 7); g.stroke();
    }, true);
  }
  protected castleScene(s: Scene, rook: Actor, beat: Beat, t: number, pace: Pace) {
    const to = beat.castle!.to;
    if (this.calm) { this.fade(s, rook, to, 0, pace === 'brisk' ? 180 : 420); return; }
    if (pace === 'brisk') { this.glide(s, rook, to, 40, 230, 0.4); s.effect(270, () => this.sound.land('r', 0, true)); return; }
    const at = t > 1000 ? 0 : t;
    this.swing(s, rook, { file: rook.file, rank: rook.rank }, to, at, -1, 1250);
    s.effect(at + 1240, () => this.sound.land('r'));
    this.sink(s, rook, at + 1240, 0.1);
  }

  // ------------------------------------------------------------------ promotion: a star is born, in the steps of its real life
  protected promoteScene(s: Scene, a: Actor, beat: Beat, t: number, pace: Pace) {
    const to = beat.promotion!, brisk = pace === 'brisk', D = brisk ? 430 : beat.capture ? 1450 : 3500, was = { ...a };
    if (this.calm) { s.tween(t, 300, (v) => { a.alpha = 1 - v; }, linear); s.call(t + 301, () => { a.type = to; }); s.tween(t + 302, 500, (v) => { a.alpha = v; }, linear); s.effect(t + 300, () => this.sound.ignite(4)); return; }
    this.stir(1);
    s.call(t, () => { a.alpha = 0; });
    s.call(t + D, () => { a.type = to; a.alpha = 1; });
    if (!brisk) { for (let i = 0; i < 5; i++) s.effect(t + D * (0.24 + i * 0.105), () => this.sound.ignite(i)); this.wave(s, t + D * 0.72, 1000, () => this.mid(beat.to), 0.6, 0.5); }
    else s.effect(t + 120, () => this.sound.ignite(4));
    s.effect(t + D * 0.97, () => this.sound.land(to));
    let old: HTMLCanvasElement | null = null, next: HTMLCanvasElement | null = null;
    const r = dice(beat.ply + 5), dust = Array.from({ length: 64 }, () => ({ a: r() * 6.28, d: 60 + r() * 90, w: r() * 0.35, s: 0.8 + r() * 1.8, warm: r() < 0.3 }));
    this.paint(s, t, D, (g, u) => {
      const c = this.corner(beat.to), k = this.place.cell / 100, light = INK[a.color].light;
      old ??= this.portrait({ ...was, type: 'p' }); next ??= this.portrait({ ...a, type: to });
      g.translate(c.x, c.y); g.scale(k, k);
      // Dust falls in on itself, and takes the pawn along.
      const inn = clamp(u / 0.3), glow = clamp((u - 0.2) / 0.5), show = inOut(clamp((u - 0.72) / 0.28));
      if (inn < 1) { const z = 1 - inOut(inn); g.save(); g.translate(50, 52); g.rotate(inn * inn * 1.2); g.scale(z, z); g.translate(-50, -52); g.drawImage(old, -30, -30, 160, 160); g.restore(); }
      if (u < 0.62) for (const q of dust) {
        const v = clamp((u / 0.52 - q.w) / (1 - q.w)), d = q.d * (1 - v) ** 1.4, an = q.a + v * v * 5;
        if (v <= 0 || v >= 1) continue;
        g.globalAlpha = Math.sin(Math.PI * v) ** 0.5 * 0.9; this.star(g, 50 + Math.cos(an) * d, 52 + Math.sin(an) * d * 0.62, q.s, q.warm ? '#d08a5a' : light);
      }
      g.globalAlpha = 1;
      const kind: PromotionPiece = to, full = kind === 'r' ? 40 : kind === 'q' ? 28 : kind === 'n' ? 11 : 18;
      if (glow > 0 && show < 1) {
        const age = Math.min(4, glow * 5), i = Math.floor(age), size = full * outQuad(glow) * (1 - show) * (1 + 0.025 * Math.sin(u * 60));
        // One age after the other. The giant ends red, as giants do.
        const col = kind === 'r' && glow > 0.75 ? AGES[1]! : AGES[i]!;
        // It lights the squares around it, as far as a small star can.
        const lit = g.createRadialGradient(50, 52, size, 50, 52, 60 + size * 4); lit.addColorStop(0, `${col}88`); lit.addColorStop(0.35, `${col}30`); lit.addColorStop(1, `${col}00`);
        g.globalAlpha = glow; g.fillStyle = lit; g.fillRect(-200, -200, 500, 500); g.globalAlpha = 1;
        const ball = g.createRadialGradient(50, 52, 0, 50, 52, Math.max(0.5, size));
        ball.addColorStop(0, AGES[Math.min(4, i + 1)]!); ball.addColorStop(0.72, col); ball.addColorStop(1, AGES[Math.max(0, i - 1)]!);
        g.fillStyle = ball; g.beginPath(); g.arc(50, 52, Math.max(0.5, size), 0, 7); g.fill();
        g.strokeStyle = col; g.lineWidth = 1.2; g.globalAlpha = 0.5; g.beginPath(); g.arc(50, 52, size * 1.22 + 2, 0, 7); g.stroke(); g.globalAlpha = 1;
        const late = clamp((glow - 0.55) / 0.45);
        if (late > 0) {
          g.strokeStyle = light; g.lineWidth = 2.4; g.globalAlpha = late;
          if (kind === 'q') { g.beginPath(); g.ellipse(50, 52, 50 * outCubic(late), 13 * outCubic(late), -0.25, 0, 7); g.stroke(); }
          if (kind === 'b') for (let j = 0; j < 9; j++) { const o = (j - 4) / 4; g.lineWidth = 1.8 - Math.abs(o); g.beginPath(); g.moveTo(50 + o * 9, 50); g.quadraticCurveTo(50 + o * 12, 20, 50 + o * 26, 52 - 78 * late * (1 - o * o * 0.5)); g.stroke(); }
          if (kind === 'n') { const n = JOINTS.length * late; g.beginPath(); JOINTS.forEach(([x, y], j) => { if (j < n) { if (j) g.lineTo(x, y); else g.moveTo(x, y); } }); g.stroke(); JOINTS.forEach(([x, y], j) => { if (j < n) this.star(g, x, y, 3, AGES[4]!); }); }
          g.globalAlpha = 1;
        }
      }
      if (show > 0) { g.save(); g.beginPath(); g.arc(50, 52, 8 + show * 90, 0, 7); g.clip(); g.globalAlpha = clamp(show * 1.6); g.drawImage(next, -30, -30, 160, 160); g.restore(); }
    });
  }

  // ------------------------------------------------------------------ endings
  protected endScene(s: Scene, result: Result, king: Actor | undefined, t: number, pace: Pace) {
    const k = pace === 'instant' ? 0.01 : pace === 'brisk' ? 0.43 : 1, loser = king?.color;
    if (!result.winner || !loser) {
      if (result.reason === 'timeout') return this.heatDeath(s, t, k);
      s.effect(t, () => this.sound.agree());
      this.stir(1);
      s.tween(t, 2400 * k, (v) => { this.bond = v; }, inOut);
      return;
    }
    if (result.reason === 'timeout') return this.heatDeath(s, t, k, loser);
    if (result.reason === 'resign') return this.sunset(s, t, k, loser);
    this.mate(s, t, k, loser, pace);
  }
  private heatDeath(s: Scene, t: number, k: number, loser?: Color) {
    s.effect(t, () => this.sound.cool());
    s.tween(t, 2800 * k, (v) => { this.cold = v; for (const a of this.actors.values()) if (!loser || a.color === loser) a.own.dark = v; }, inOut);
  }
  private sunset(s: Scene, t: number, k: number, loser: Color) {
    s.effect(t, () => this.sound.set());
    s.tween(t + 200 * k, 3000 * k, (v) => { const a = this.king(loser); if (a) a.own.set = v; }, inOut);
  }
  private mate(s: Scene, t: number, k: number, loser: Color, pace: Pace) {
    const he = () => this.king(loser);
    if (this.calm) {
      s.tween(t, 1600 * k, (v) => { const a = he(); if (a) a.alpha = 1 - v; }, linear);
      s.call(t + 1600 * k + 1, () => { const a = he(); if (a) { this.lost = new Set([a.square]); this.repaint(); this.born = { square: a.square, u: 0 }; } });
      s.tween(t + 1700 * k, 900 * k, (v) => { if (this.born) this.born.u = v; }, linear);
      s.effect(t + 1700 * k, () => this.sound.quiet());
      return;
    }
    // Nothing for a moment. The eye goes closer. Then the sheet under him gives way, and all of it leans in.
    const tall = this.plan.tall, zoom = tall ? 1.5 : 1.65, near = pace !== 'brisk' && pace !== 'instant', { top, right, bottom, left } = this.host.insets();
    const c0 = he() ? this.spot(he()!) : this.mid('e4'), m = this.place.cell * 4;
    // The king comes to the middle of what the interface leaves free, a little towards the board.
    if (near) this.look_(s, t + 150 * k, 1000 * k, { x: mix(c0.x, this.place.x + m, 0.18) + (right - left) / 2 / zoom, y: mix(c0.y, this.place.y + m, 0.18) + (bottom - top) / 2 / zoom }, zoom);
    const O = t + 1200 * k, open = 1500 * k, T = t + 4150 * k, D = 1950 * k, E = T + D;
    s.effect(t, () => { this.grown = holeAhead(this.place.cell * PIT, this.dpr * (near ? zoom : 1)); });
    s.call(O, () => { const a = he(); if (a) { this.pit = { square: a.square, open: 0, fall: 0, size: 1 }; this.vortex = { square: a.square, k: 0, hole: 0 }; } });
    s.effect(O, () => { this.stir(2.4); this.sound.open_(); });
    s.tween(O + 1, open, (v) => { const a = he(); if (this.pit) this.pit.open = v; if (a) a.lift = 0.1 * v; }, inOut);
    s.tween(O + 1, 2450 * k, (v) => { if (this.vortex) { this.vortex.k = v; this.vortex.hole = PIT * (this.pit?.open ?? 0); } }, inOut);
    s.tween(O + 500 * k, 1950 * k, (v) => { if (this.pit) this.pit.fall = v; }, linear);
    for (let i = 0; i < 8; i++) s.effect(O + (560 + i * 215) * k, () => this.sound.sheet(i));
    s.effect(O + 1100 * k, () => this.stir(2.6));
    // Everything has gone that could go. For half a second even the disc stands still.
    s.call(T - 480 * k, () => { this.flow = 0; });
    s.effect(T, () => { this.stir(3); this.sound.fall(D / 1000); });
    s.effect(T + D * 0.5, () => this.stir(3));
    let pic: HTMLCanvasElement | null = null, way: ReturnType<typeof wayTo> | null = null;
    s.call(T, () => { const a = he(); if (a) a.alpha = 0; });
    this.paint(s, T, D, (g, u) => {
      const a = he(), { cell } = this.place;
      if (!a) return;
      const c = this.spot(a), f = this.feet(a);
      pic ??= this.portrait(a);
      way ??= wayTo({ x: f.x, y: f.y - 0.1 * 0.32 * cell }, cell * 0.8, { x: c.x, y: c.y, R: cell * PIT }, -0.2, 3.1);
      paintThread(g, way, pic, cell * 1.12, a.color, u, 0.75);
    });
    // It closes. The sheet springs back, but not where it was torn.
    s.call(E, () => {
      const a = he();
      if (!a) return;
      this.lost = new Set([a.square, ...this.sheets(a.square)]); this.born = { square: a.square, u: 0 }; a.lift = 0;
      this.repaint();
    });
    s.effect(E, () => this.sound.swallow(1));
    s.tween(E + 1, 440 * k, (_, u) => {
      const q = 1 - inOut(clamp(u / 0.62));
      if (this.pit) { this.pit.size = q; if (u >= 1) this.pit = null; }
      if (this.vortex) { this.vortex.k = Math.cos(u * 7.8) * (1 - u) ** 1.6; this.vortex.hole = PIT * q; if (u >= 1) this.vortex = null; }
      if (u >= 1) this.clear();
    }, linear);
    s.tween(E + 220 * k, 640 * k, (v) => { if (this.born) this.born.u = v; }, linear);
    s.effect(E + 420 * k, () => this.sound.quiet());
    if (near) this.look_(s, E + 445 * k, 420 * k, null, 1);
  }
  private clear() { for (const c of [this.beneath, this.table]) if (c) c.width = 0; this.beneath = this.table = null; }
  private apart(a: Square, b: Square): [number, number] { const [f, r] = fileRank(a), [i, j] = fileRank(b); return [f - i, r - j]; }
  /** Squares that feel the pit, nearest first. */
  private sheets(q: Square): Square[] {
    const [f, r] = fileRank(q), out: [Square, number][] = [];
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const d = Math.hypot(i - f, j - r); if (d < 2.3) out.push([`${'abcdefgh'[i]}${j + 1}` as Square, d]); }
    return out.sort((a, b) => a[1] - b[1]).map((o) => o[0]);
  }
  protected paintUnder(g: G, place: Place) {
    super.paintUnder(g, place);
    if (this.cold) {
      const { sheet } = this.plan;
      g.fillStyle = `rgba(4,7,14,${0.66 * this.cold})`; g.beginPath(); g.rect(-this.W, -this.H, this.W * 3, this.H * 3); g.rect(sheet.x, sheet.y, sheet.w, sheet.h); g.fill('evenodd');
      g.fillStyle = `rgba(6,10,20,${0.3 * this.cold})`; g.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
    }
    for (const a of this.actors.values()) if (a.own.set) this.dusk(g, place, a, a.own.set);
    if (this.bond) this.orbitOfTwo(g, place);
    if (this.pit) this.paintPit(g, place, this.pit);
    if (this.born) this.newborn(g, place, this.born);
  }
  /** The last light: low over the sky, and along the rank where he stood. */
  private dusk(g: G, { cell }: Place, a: Actor, u: number) {
    const { sheet } = this.plan, y = this.spot(a).y + cell * 0.36, warm = Math.sin(Math.PI * Math.min(0.72, u * 0.72)) ** 0.8, sky = g.createLinearGradient(0, this.H * 0.45, 0, this.H);
    sky.addColorStop(0, 'rgba(196,104,58,0)'); sky.addColorStop(0.7, `rgba(196,104,58,${0.3 * warm})`); sky.addColorStop(1, `rgba(240,176,116,${0.55 * warm})`);
    g.fillStyle = sky; g.beginPath(); g.rect(0, this.H * 0.45, this.W, this.H); g.rect(sheet.x, sheet.y, sheet.w, sheet.h); g.fill('evenodd');
    const x = this.place.x, w = cell * 8, board = g.createLinearGradient(0, y - cell * 1.7, 0, y);
    board.addColorStop(0, 'rgba(224,138,80,0)'); board.addColorStop(1, `rgba(236,160,104,${0.42 * warm})`);
    g.fillStyle = board; const top = Math.max(this.place.y, y - cell * 1.7); g.fillRect(x, top, w, y - top);
    const c = this.spot(a).x, l = g.createLinearGradient(x, 0, x + w, 0), mid = clamp((c - x) / w, 0.02, 0.98);
    l.addColorStop(0, 'rgba(255,217,180,.12)'); l.addColorStop(mid, '#ffe3c4'); l.addColorStop(1, 'rgba(255,217,180,.12)');
    g.fillStyle = l; g.globalAlpha = warm; g.fillRect(x, y - 0.75, w, 1.5); g.globalAlpha = 1;
  }
  private paintPit(g: G, place: Place, pit: { square: Square; open: number; size: number }) {
    const c = this.mid(pit.square);
    paintHole(g, c.x, c.y, place.cell * PIT * pit.open * pit.size, -0.2, this.turned * 1.3, 0.95, this.dpr * this.cam.k, this.grown);
  }
  private grown = 0;
  protected stillKey() { return this.pit ? `${this.pit.open}|${this.pit.fall}|${this.lost.size}|` : `-${this.lost.size}|`; }
  /** The still picture with the torn sheets in it, so that the pull bends both alike. */
  protected still(): HTMLCanvasElement {
    const pit = this.pit, { width, height } = this.ground;
    if (!pit || this.lost.size) return this.ground;
    const make = () => Object.assign(document.createElement('canvas'), { width, height }), S = this.dpr * this.cam.k;
    const aim = (q: G) => q.setTransform(S, 0, 0, S, this.dpr * (this.W / 2 - this.cam.x * this.cam.k), this.dpr * (this.H / 2 - this.cam.y * this.cam.k));
    // The sky that has been under the board all along.
    if (!this.beneath) { this.beneath = make(); const q = this.beneath.getContext('2d')!; aim(q); this.paintSky(q); }
    this.table ??= make();
    const g = this.table.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, width, height); g.drawImage(this.ground, 0, 0); aim(g);
    this.tear(g, this.place, pit);
    return this.table;
  }
  private tear(g: G, place: Place, pit: { square: Square; open: number; fall: number }) {
    const { cell } = place, c = this.mid(pit.square), all = this.sheets(pit.square), r = dice(17), area = new Path2D();
    for (const s of all) { const b = this.corner(s); area.rect(b.x, b.y, cell, cell); }
    g.save(); g.clip(area); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.beneath!, 0, 0); g.restore();
    for (const s of [...all].reverse()) {
      const b = this.corner(s), d = Math.hypot(b.x + cell / 2 - c.x, b.y + cell / 2 - c.y) / cell, jit = r() * 0.1;
      // His own goes first, with the opening; the others one after the other, the far ones last.
      const q = d < 0.1 ? pit.open : clamp((pit.fall - (d - 1) * 0.36 - jit) / 0.34);
      if (q >= 1) continue;
      const pts: P[] = [], n = 5, dark = isDark(Math.round((b.x - place.x) / cell), Math.round((b.y - place.y) / cell));
      const add = (x: number, y: number) => {
        const dx = x - c.x, dy = y - c.y, far = Math.hypot(dx, dy) / cell, a = Math.atan2(dy, dx), lead = clamp(q * 1.45 - 0.45 * clamp(far / (d + 0.7)));
        const pull = 0.3 * pit.open * Math.exp(-far * 0.62) * Math.min(1, far * 2), e = Math.max(0, far - pull) * (1 - lead) ** 1.5, turn = a - lead * lead * (2.6 / (0.6 + far)) - pull * 0.3;
        pts.push({ x: c.x + Math.cos(turn) * e * cell, y: c.y + Math.sin(turn) * e * cell * (1 - 0.35 * lead) + lead * cell * 0.12 });
      };
      for (let i = 0; i < n; i++) add(b.x + (cell * i) / n, b.y);
      for (let i = 0; i < n; i++) add(b.x + cell, b.y + (cell * i) / n);
      for (let i = 0; i < n; i++) add(b.x + cell - (cell * i) / n, b.y + cell);
      for (let i = 0; i < n; i++) add(b.x, b.y + cell - (cell * i) / n);
      const p = new Path2D(); pts.forEach((o, i) => (i ? p.lineTo(o.x, o.y) : p.moveTo(o.x, o.y))); p.closePath();
      g.globalAlpha = 1 - clamp((q - 0.86) / 0.14);
      g.fillStyle = dark ? DARK : LIGHT; g.fill(p);
      g.fillStyle = `rgba(8,12,26,${0.6 * q})`; g.fill(p);
      g.strokeStyle = q ? 'rgba(222,232,250,.55)' : 'rgba(222,232,250,.18)'; g.lineWidth = 1; g.stroke(p);
      g.globalAlpha = 1;
    }
    g.restore();
  }
  /** Quiet. One more star than before. */
  private newborn(g: G, { cell }: Place, b: { square: Square; u: number }) {
    const c = this.mid(b.square), u = outCubic(b.u);
    this.star(g, c.x, c.y, cell * 0.062 * u, '#fff6e2');
    g.strokeStyle = '#c9d6ee'; g.lineWidth = Math.max(1, cell * 0.02); g.globalAlpha = 0.8 * u;
    g.beginPath(); g.arc(c.x, c.y, cell * mix(0.5, 0.17, u), 0, 7);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(c.x + Math.cos(a) * cell * 0.22, c.y + Math.sin(a) * cell * 0.22); g.lineTo(c.x + Math.cos(a) * cell * 0.3, c.y + Math.sin(a) * cell * 0.3); }
    g.stroke(); g.globalAlpha = 1;
  }
  /** A draw: two bodies that neither meet nor part. */
  private orbitOfTwo(g: G, { cell }: Place) {
    const w = this.king('w'), b = this.king('b');
    if (!w || !b) return;
    const p = this.spot(w), q = this.spot(b), m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, long = Math.hypot(p.x - q.x, p.y - q.y) / 2, a = Math.atan2(p.y - q.y, p.x - q.x), flat = Math.max(cell * 0.55, long * 0.46), u = this.bond;
    g.save(); g.translate(m.x, m.y); g.rotate(a); g.lineCap = 'round';
    for (const [color, from] of [['w', 0], ['b', Math.PI]] as const) {
      for (const [wide, c] of [[0.085, 'rgba(12,18,36,.55)'], [0.038, INK[color].light]] as const) { g.strokeStyle = c; g.lineWidth = cell * wide; g.beginPath(); g.ellipse(0, 0, long, flat, 0, from, from + Math.PI * u + 0.001); g.stroke(); }
      const e = from + Math.PI * u * 0.5; g.save(); this.star(g, Math.cos(e) * long, Math.sin(e) * flat, cell * 0.11, '#0c1224'); this.star(g, Math.cos(e) * long, Math.sin(e) * flat, cell * 0.08, INK[color].light); g.restore();
    }
    g.restore();
  }
  protected paintActor(g: G, place: Place, a: Actor) {
    const { set, dark } = a.own;
    if (set) {
      // He goes down behind a horizon of his own. The last light stands over it.
      const c = this.spot(a), { cell } = place, y = c.y + cell * 0.36, u = set;
      const warm = g.createLinearGradient(0, y - cell * 0.86, 0, y); warm.addColorStop(0, 'rgba(224,138,80,0)'); warm.addColorStop(1, `rgba(224,138,80,${0.5 * Math.sin(Math.PI * Math.min(0.8, u * 0.8 + 0.1))})`);
      g.fillStyle = warm; g.fillRect(c.x - cell / 2, y - cell * 0.86, cell, cell * 0.86);
      g.save(); g.beginPath(); g.rect(c.x - cell, y - cell * 2, cell * 2, cell * 2); g.clip(); g.translate(0, cell * 0.5 * u); super.paintActor(g, place, a); g.restore();
      const l = g.createLinearGradient(c.x - cell * 0.62, 0, c.x + cell * 0.62, 0); l.addColorStop(0, 'rgba(255,217,180,0)'); l.addColorStop(0.2, '#ffd9b4'); l.addColorStop(0.8, '#ffd9b4'); l.addColorStop(1, 'rgba(255,217,180,0)');
      g.strokeStyle = l; g.lineWidth = Math.max(1.5, cell * 0.035); g.globalAlpha = Math.min(1, u * 3); g.beginPath(); g.moveTo(c.x - cell * 0.62, y); g.lineTo(c.x + cell * 0.62, y); g.stroke();
      g.globalAlpha = 1;
      return;
    }
    // Who has lost the sheet under his feet floats, a little askew.
    const afloat = this.lost.has(a.square) ? 1 : this.pit ? clamp((this.pit.fall - (Math.hypot(...this.apart(a.square, this.pit.square)) - 1) * 0.36) / 0.4) : 0;
    if (afloat && a.square !== this.pit?.square) {
      const c = this.spot(a), lean = ((a.id.charCodeAt(0) * 7 + a.id.charCodeAt(1) * 13 + (a.id.charCodeAt(2) || 5) * 29) % 9 - 4) * 0.026 || 0.05;
      g.save(); g.translate(c.x, c.y); g.rotate(lean * inOut(afloat)); g.translate(-c.x, -c.y); super.paintActor(g, place, a); g.restore(); return;
    }
    if (dark) { g.save(); g.globalAlpha = 1 - 0.32 * dark; super.paintActor(g, place, a); g.restore(); return; }
    super.paintActor(g, place, a);
  }
  protected dressPoster(g: G, W: number, H: number) { g.strokeStyle = 'rgba(185,196,216,.55)'; g.lineWidth = 2; g.strokeRect(22, 22, W - 44, H - 44); g.lineWidth = 1; g.strokeRect(29, 29, W - 58, H - 58); this.paintOver(g, this.place); }
}
