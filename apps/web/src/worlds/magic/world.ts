/** The great moments: how they come, castle, are promoted, are called upon, and how it ends. */
import type { Beat, Color, Result, Square } from '@chess/core';
import { centre, fileRank, type Actor } from '../kit/flat';
import { clamp, inCubic, inOut, linear, mix, outBack, outCubic, thereAndBack, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { CHALK, chalk, put, ring, star, type Line } from './chalk';
import { BODY, SIDE } from './pieces';
import { crowned } from './lore';
import { Spells } from './spells';
import { THING, pop, round } from './things';

export class MagicWorld extends Spells {
  constructor(host: ConstructorParameters<typeof Spells>[0]) {
    super(host);
    void document.fonts.load("700 16px 'Almendra'").then(() => this.repaint()).catch(() => {});
  }

  /** The apprentice draws them, one line each, and is as surprised as anybody when they step out of it. */
  protected arriveScene(s: Scene, actors: Actor[], pace: Pace) {
    const k = pace === 'brisk' ? 0.4 : 1, { cell } = this.place;
    for (const a of actors) {
      const y = centre(this.place, a.file, a.rank).y, row = Math.abs(y - this.place.y - cell * 4) / cell, t = ((4 - row) * 160 + a.file * 65) * k, dur = 460 * k;
      const o = round(BODY[a.type]), line: Line = [...o, o[0]!, o[1]!];
      a.alpha = 0;
      this.fx(s, t, dur + 200 * k, (g, u) => { const c = this.at(a), v = (u * (dur + 200 * k)) / dur; this.stand(g, c.x, c.y + cell * 0.36, cell, () => chalk(g, [line], 5, v, clamp((1.4 - v) * 3))); });
      s.tween(t + dur * 0.9, 240 * k, (v) => { a.alpha = 1; a.sx = a.sy = mix(0.6, 1, v); }, outBack(2));
      if ((a.file + a.rank) % 3 === 0) s.effect(t, () => this.sound.chalk(0.3, 0.05));
    }
    s.effect(1300 * k, () => this.sound.star());
  }

  protected castleScene(s: Scene, rook: Actor, beat: Beat, _t: number, pace: Pace) {
    const { from, to } = beat.castle!;
    if (this.calm) return this.fade(s, rook, to, 0, pace === 'brisk' ? 260 : 620);
    const k = pace === 'brisk' ? 0.42 : 1, [f, r] = fileRank(to), { cell } = this.place;
    // A door in the floor here, a door in the floor there. Towers know the cellar.
    const door = (sq: Square, t: number, dur: number) => this.fx(s, t, dur, (g, u) => {
      const [df, dr] = fileRank(sq), c = centre(this.place, df, dr), open = Math.min(1, u * 5, (1 - u) * 5), w = cell * 0.78;
      g.fillStyle = '#151c1b'; g.fillRect(c.x - w / 2, c.y + cell * 0.42 - cell * 0.34 * open, w, cell * 0.34 * open);
      chalk(g, [[c.x - w / 2, c.y + cell * 0.08, c.x + w / 2, c.y + cell * 0.08, c.x + w / 2, c.y + cell * 0.42, c.x - w / 2, c.y + cell * 0.42, c.x - w / 2, c.y + cell * 0.08]], cell * 0.05, u * 6, clamp((1 - u) * 6));
    });
    door(from, 0, 520 * k); door(to, 600 * k, 560 * k);
    s.tween(120 * k, 280 * k, (v) => { rook.own.sink = v; }, inCubic);
    s.call(402 * k, () => { rook.file = f; rook.rank = r; rook.own.sink = 1; });
    s.tween(740 * k, 300 * k, (v) => { rook.own.sink = Math.max(0, 1 - v); }, outBack(1.3));
    s.call(1042 * k, () => { delete rook.own.sink; });
    s.effect(100 * k, () => this.sound.slab(0.2)); s.effect(740 * k, () => this.sound.slab(0.16));
  }

  protected checkScene(s: Scene, king: Actor, beat: Beat, t: number, pace: Pace) {
    const at = Math.max(t, this.stood) * (pace === 'brisk' ? 0.8 : 1), { cell } = this.place, dur = pace === 'brisk' ? 220 : 620;
    if (beat.end?.kind === 'checkmate') return;
    // The circle was drawn much too large. It corrects itself.
    this.fx(s, at, dur, (g, u) => { const c = this.at(king), v = outCubic(u); chalk(g, [ring(c.x, c.y, cell * mix(this.calm ? 0.7 : 2.6, 0.485, v), u * 0.4)], cell * mix(0.05, 0.08, v), 1, clamp(u * 4), '#ffe2a6'); }, false);
    s.effect(at, () => this.sound.chalk(0.4, 0.14)); s.effect(at + dur * 0.8, () => this.sound.toll());
    if (!this.calm && pace !== 'brisk') s.tween(at + dur * 0.7, 360, (_, u) => { king.lift = 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.6)); king.lean = u >= 1 ? 0 : 0.08 * Math.sin(u * 19) * (1 - u); if (u >= 1) king.lift = 0; }, linear);
  }

  protected promoteScene(s: Scene, a: Actor, beat: Beat, t: number, pace: Pace) {
    const to = beat.promotion!, { cell } = this.place;
    t = Math.max(t, this.stood);
    if (this.calm) {
      s.tween(t, 260, (v) => { a.alpha = 1 - v; }, linear); s.call(t + 261, () => { a.type = to; }); s.tween(t + 262, 420, (v) => { a.alpha = v; }, linear);
      return;
    }
    const k = pace === 'brisk' ? 0.2 : 1, o = a.own;
    if (pace !== 'brisk') this.look_(s, t, 480, this.at(fileOf(beat.to)), 1.5);
    // The hat was always too small. It overdoes it.
    s.call(t, () => { o.hat = 1; });
    for (const [i, size] of [1.45, 2.1, 3.4].entries()) { s.tween(t + (240 + i * 240) * k, 200 * k, (v) => { o.hat = mix([1, 1.45, 2.1][i]!, size, v); }, outBack(2.4)); s.effect(t + (240 + i * 240) * k, () => this.sound.pop(i)); }
    let u = t + 960 * k;
    s.call(u, () => { a.type = to; });
    const bump = (at: number, turn: number, puff: number) => { s.tween(at, 170 * k, (v) => { o.tilt = turn * v; o.puff = puff * v; }, thereAndBack); s.effect(at, () => this.sound.tap(0.8, 0.3)); };
    if (to === 'r') { for (const i of [0, 1, 2]) bump(u + i * 230 * k, i % 2 ? -0.12 : 0.12, 0.1 + i * 0.05); u += 760 * k; }
    if (to === 'n') { s.tween(u, 700 * k, (v) => { o.tilt = Math.sin(v * 19) * 0.16; a.lift = 0.12 * Math.abs(Math.sin(v * 15)); }, linear); s.effect(u, () => this.sound.slab(0.1)); s.effect(u + 300 * k, () => this.sound.tap()); u += 720 * k; }
    if (to === 'q') {
      const c0 = beat.to;
      this.fx(s, u, 1500 * k, (g, v) => { const c = this.at(fileOf(c0)); for (let i = 0; i < 7; i++) { const w = (i / 7) * 6.283 + v * 5, r = cell * (0.35 + v * 1.5); g.globalAlpha = clamp((1 - v) * 3); this.stand(g, c.x + Math.cos(w) * r, c.y + Math.sin(w) * r + cell * 0.1, cell * 0.44, () => THING.moth.paint(g, SIDE[a.color], { jump: Math.abs(Math.sin(v * 44 + i)) }), Math.sin(w) * 0.4); } g.globalAlpha = 1; }, true);
      bump(u, 0, 0.16); s.effect(u, () => this.sound.wings(1.1)); u += 420 * k;
    }
    if (to === 'b') { s.tween(u, 520 * k, (v) => { o.puff = -0.34 * v; }, thereAndBack); s.effect(u, () => this.sound.leaf()); u += 480 * k; }
    // Off with it.
    s.tween(u, 520 * k, (v) => { o.up = v; }, outCubic);
    s.call(u + 521 * k, () => { delete o.hat; delete o.up; delete o.tilt; delete o.puff; });
    s.tween(u, 260 * k, (v) => { a.sy = 1 + 0.12 * v; a.sx = 1 - 0.06 * v; }, thereAndBack);
    this.fx(s, u, 520 * k, (g, v) => { const c = this.at(fileOf(beat.to)); this.stand(g, c.x, c.y + cell * 0.36, cell * 1.15, () => pop(g, v, CHALK)); }, true);
    s.effect(u, () => this.sound.star());
    if (pace !== 'brisk') this.look_(s, u + 620, 520, null);
  }

  protected endScene(s: Scene, result: Result, _king: Actor | undefined, t: number, pace: Pace) {
    const k = pace === 'brisk' ? 0.45 : 1, { reason, winner } = result, calm = this.calm, f = this.fin;
    if (pace === 'instant') this.flame = [1, 1, 1, 1];
    const out = (i: number, at: number) => { s.tween(at, calm ? 700 : 120, (v) => { this.flame[i] = Math.min(this.flame[i]!, 1 - v); }, linear); if (!calm) s.tween(at + 120, 1300, (_, u) => { this.smoke[i] = u; }, linear); s.effect(at, () => this.sound.puff()); };
    const close = (at: number, dur: number, zoom = 1.5) => { if (calm || pace === 'brisk' || pace === 'instant') return; s.call(at, () => { const king = this.king(f.color); if (king) this.look_(this.scenes.start(), 0, dur, this.at(king), zoom); }); };
    const home = (at: number) => { if (!calm && pace !== 'brisk' && pace !== 'instant') this.look_(s, at, 900, null); };
    if (!winner) {
      // Both had read to the end, and both had read the same.
      s.call(t, () => { f.how = 'even'; });
      s.tween(t + 1, 900 * k, (v) => { const [a, b] = [this.king('w'), this.king('b')]; if (a && b && !calm) { const d = Math.sign(this.at(b).x - this.at(a).x) || 1; a.lean = 0.2 * v * d; b.lean = -0.2 * v * d; } }, thereAndBack);
      this.fx(s, t, 1500 * k, (g, u) => {
        const [a, b] = [this.king('w'), this.king('b')]; if (!a || !b) return;
        const p = this.at(a), q = this.at(b), line: Line = []; for (let i = 0; i <= 40; i++) { const v = i / 40; line.push(mix(p.x, q.x, v) + Math.sin(v * Math.PI * 2) * this.place.cell * 0.5, mix(p.y, q.y, v)); }
        chalk(g, [line], this.place.cell * 0.06, u * 1.8, clamp((1 - u) * 3));
      });
      s.tween(t + 1000 * k, calm ? 700 : 340 * k, (v) => { f.even = v; }, calm ? linear : outBack(2.6));
      s.effect(t, () => this.sound.chalk(0.6)); s.effect(t + 1000 * k, () => this.sound.star());
      return;
    }
    const lost: Color = winner === 'w' ? 'b' : 'w';
    s.call(t, () => { f.color = lost; });
    if (reason === 'resign') {
      // He draws himself a door, and takes it. The crown he leaves here.
      s.call(t, () => { f.how = 'door'; });
      close(t, 700, 1.4);
      s.tween(t + 300 * k, 1500 * k, (v) => { f.door = v; }, inOut);
      s.tween(t + 2000 * k, 1900 * k, (v) => { f.away = v; }, inOut);
      s.effect(t + 300 * k, () => this.sound.chalk(0.5, 0.16)); s.effect(t + 1050 * k, () => this.sound.door()); s.effect(t + 3000 * k, () => this.sound.door());
      for (const n of [0, 1]) out(n === 0 ? 1 : 2, t + (3100 + n * 380) * k);
      home(t + 4100 * k);
      return;
    }
    if (reason === 'timeout') {
      s.call(t, () => { f.how = 'stone'; });
      close(t, 700, 1.4);
      if (calm) s.tween(t + 100, 1200, (v) => { f.stone = v; }, linear);
      else for (let i = 0; i < 5; i++) { s.tween(t + (500 + i * 430) * k, 260 * k, (v) => { f.stone = (i + v) / 5; }, outCubic); s.effect(t + (500 + i * 430) * k, () => this.sound.stone(i)); }
      out(0, t + 2700 * k);
      home(t + 3300 * k);
      return;
    }
    // Mate: the last spell works.
    const kind = crowned(this.past);
    s.call(t, () => { f.how = 'toad'; f.kind = kind; });
    s.tween(t + 200 * k, 1100 * k, (v) => { f.ring = v; }, inOut);
    s.effect(t + 200 * k, () => this.sound.chalk(0.9, 0.16));
    close(t + 100, 900, 1.6);
    for (let i = 0; i < 4; i++) out([0, 3, 1, 2][i]!, t + (1300 + i * 620) * k);
    if (calm) { s.tween(t + 700, 300, (v) => { const a = this.king(lost); if (a) a.alpha = 1 - v * 0.999; }, linear); s.call(t + 1001, () => { f.turn = 1; f.look = {}; }); s.tween(t + 1002, 600, (v) => { const a = this.king(lost); if (a) a.alpha = v; }, linear); return; }
    // First only the feet. He pretends not to notice.
    s.tween(t + 1450 * k, 240 * k, (v) => { f.look = { jump: v }; }, outBack(2.6));
    s.effect(t + 1450 * k, () => this.sound.pop(0));
    for (let i = 1; i <= 5; i++) {
      const at = t + (1750 + i * 370) * k;
      s.tween(at, 230 * k, (v, u) => { f.turn = u >= 1 ? i / 5 : (i - 1 + v) / 5; }, outBack(2.2));
      s.tween(at + 1, 330 * k, (v) => { f.sy = 1 + 0.14 * v; }, thereAndBack);
      s.effect(at, () => this.sound.pop(i * 0.8));
    }
    const at = t + 3900 * k;
    this.fx(s, at - 60, 560, (g, u) => { const a = this.king(lost); if (!a) return; const c = this.at(a); this.stand(g, c.x, c.y + this.place.cell * 0.36, this.place.cell * 1.15, () => pop(g, u, CHALK)); }, true);
    s.call(at, () => { f.look = { cross: true, dx: 0 }; });
    s.tween(at + 400 * k, 180 * k, (v) => { f.look = { cross: true, dx: -v }; });
    s.tween(at + 1000 * k, 260 * k, (v) => { f.look = { cross: true, dx: 2 * v - 1 }; });
    s.tween(at + 1700 * k, 180 * k, (v) => { f.look = { dx: 1 - v, shut: v < 1 ? v : 0 }; });
    s.tween(at + 2150 * k, 420 * k, (v, u) => { f.look = { dx: 0, mouth: u >= 1 ? 0 : v }; }, thereAndBack);
    s.effect(at + 2150 * k, () => { if (kind === 'frog') this.sound.croak(0.95, 0.24); else this.sound.cup(); });
    home(at + 2700 * k);
  }
  /** The room round the picture: a star for luck, and one for the apprentice. */
  protected dressPoster(g: CanvasRenderingContext2D, W: number, H: number) {
    chalk(g, put([star(0, 0, 1, 5, 2)], W - 46, H - 46, 20), 3.4, 1, 0.7);
  }
  async poster() { this.print(true); try { return await super.poster(); } finally { this.print(false); } }
}
const fileOf = (s: Square) => { const [file, rank] = fileRank(s); return { file, rank }; };
