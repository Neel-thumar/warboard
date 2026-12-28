/** How each kind goes from square to square, and what happens to those who are in the way. */
import type { Beat, Square } from '@chess/core';
import { fileRank, type Actor } from '../kit/flat';
import { clamp, inOut, linear, mix, outBack, outCubic, inCubic, rng, thereAndBack, type Scene } from '../kit/timeline';
import type { Pace } from '../types';
import { CHALK, GRUMBLE, SIGIL, chalk, put } from './chalk';
import { KINDS } from './cellar';
import { Life } from './life';
import { becomes, rest, slip } from './lore';
import { SIDE } from './pieces';
import { LIGHT, DARK } from './room';
import { THING, pop, type Kind } from './things';

type At = { file: number; rank: number };
export abstract class Spells extends Life {
  /** When the one who moves stands on its square for good. */
  protected stood = 0;

  /** A sign on the floor: drawn, there for a while, gone. */
  protected sign(s: Scene, at: At, type: Actor['type'], t: number, draw: number, stay: number, k = 0.46) {
    const { cell } = this.place;
    this.fx(s, t, draw + stay + 260, (g, u) => {
      const ms = u * (draw + stay + 260), c = this.at(at);
      chalk(g, put(SIGIL[type], c.x, c.y, cell * k), cell * 0.055, ms / draw, clamp((draw + stay + 260 - ms) / 260));
    });
    s.effect(t, () => this.sound.chalk(draw / 1000));
  }

  /** The way of each kind. Returns when it has arrived. `quick`: against the clock. */
  protected travel(s: Scene, a: Actor, from: At, to: At, t: number, quick: boolean, short = false): number {
    const d = Math.max(Math.abs(to.file - from.file), Math.abs(to.rank - from.rank)), { cell } = this.place;
    const line = (at: number, dur: number, high = 0, ease = inOut) => s.tween(at, dur, (v, u) => { a.file = mix(from.file, to.file, v); a.rank = mix(from.rank, to.rank, v); a.lift = u >= 1 ? 0 : high * Math.sin(Math.PI * u); }, ease);
    const land = (at: number, by = 0.1) => { if (!quick) s.tween(at, 190, (v) => { a.sy = 1 - by * v; a.sx = 1 + by * 0.8 * v; }, thereAndBack); };
    switch (a.type) {
      case 'p': {
        // One hop for each square; the hat arrives a little later than the head.
        const hops = Math.max(1, Math.round(d)), one = quick ? 190 / hops : 270;
        for (let i = 0; i < hops; i++) {
          const f0 = mix(from.file, to.file, i / hops), r0 = mix(from.rank, to.rank, i / hops), f1 = mix(from.file, to.file, (i + 1) / hops), r1 = mix(from.rank, to.rank, (i + 1) / hops);
          s.tween(t + i * one, one, (v, u) => { a.file = mix(f0, f1, v); a.rank = mix(r0, r1, v); a.lift = u >= 1 ? 0 : 0.42 * Math.sin(Math.PI * u); a.lean = u >= 1 ? 0 : 0.13 * Math.sin(Math.PI * 2 * u) * (i % 2 ? -1 : 1); }, linear);
          s.effect(t + i * one + one, () => this.sound.tap(0.1, 0.24));
        }
        if (!quick && !short) this.sign(s, to, 'p', t, 220, 160, 0.4);
        land(t + hops * one, 0.12);
        return t + hops * one;
      }
      case 'n': {
        // It folds itself into one star and steps out of another. In between it is nowhere.
        const w = quick ? 0 : 170, fold = quick ? 110 : 190, gap = quick ? 10 : 80;
        this.sign(s, from, 'n', t, quick ? 90 : 170, fold); this.sign(s, to, 'n', t + w * 0.8, quick ? 120 : 200, fold + gap);
        s.call(t, () => { a.file = from.file; a.rank = from.rank; });
        s.tween(t + w, fold, (v) => { a.sx = Math.max(0.04, 1 - v); a.sy = 1 + 0.25 * v; a.lift = 0.5 * v; a.alpha = v > 0.96 ? 0 : 1; }, inCubic);
        s.call(t + w + fold + gap * 0.5, () => { a.file = to.file; a.rank = to.rank; });
        s.tween(t + w + fold + gap, fold * 1.15, (v) => { a.alpha = 1; a.sx = Math.max(0.04, v); a.sy = 1.25 - 0.25 * v; a.lift = 0.5 * (1 - Math.min(1, v)); }, outBack(1.6));
        s.effect(t + w, () => this.sound.star()); s.effect(t + w + fold * 2 + gap, () => this.sound.tap(0.4, 0.3));
        return t + w + fold * 2.15 + gap;
      }
      case 'b': {
        // First the line, then the one who trusts it. The line is used up behind him.
        const draw = quick ? 60 : 190 + d * 16, go = quick ? 180 : 240 + d * 36;
        this.fx(s, t, draw + go, (g, u) => {
          const ms = u * (draw + go), p = this.at(from), q = this.at(to), h = this.at(a), y = cell * 0.36;
          if (ms < draw) chalk(g, [[p.x, p.y + y, q.x, q.y + y]], cell * 0.06, ms / draw); else chalk(g, [[h.x, h.y + y, q.x, q.y + y]], cell * 0.06);
          chalk(g, put(SIGIL.b, q.x, q.y, cell * 0.42), cell * 0.045, ms / draw, 0.8);
        });
        s.effect(t, () => this.sound.chalk(draw / 1000 + 0.05));
        const way = Math.sign(to.file - from.file) * (this.place.flipped ? -1 : 1);
        line(t + draw, go, 0.05);
        s.tween(t + draw, go, (v) => { a.lean = way * 0.13 * v; }, thereAndBack);
        s.effect(t + draw + go, () => this.sound.tap(0.45, 0.26));
        land(t + draw + go, 0.05);
        return t + draw + go;
      }
      case 'r': {
        // Towers do not walk. The slab under it does.
        const wait = quick ? 0 : 150, go = quick ? 200 : 260 + d * 62;
        this.fx(s, t, wait + go + 160, (g, u) => {
          const c = this.at(a), k = cell * 0.94, ms = u * (wait + go + 160), dark = (Math.round(from.file) + Math.round(from.rank)) % 2 === 0;
          const f = this.at(from);
          g.globalAlpha = clamp((wait + go + 160 - ms) / 160); g.fillStyle = 'rgba(30,40,37,.72)'; g.fillRect(f.x - k / 2, f.y - k / 2, k, k); 
          g.fillStyle = dark ? DARK : LIGHT; g.fillRect(c.x - k / 2, c.y - k / 2, k, k); g.strokeStyle = 'rgba(22,30,29,.8)'; g.lineWidth = Math.max(1.5, cell * 0.03); g.strokeRect(c.x - k / 2, c.y - k / 2, k, k);
          chalk(g, put(SIGIL.r, c.x, c.y, k * 0.55), cell * 0.04, clamp(ms / Math.max(60, wait)), 0.7);
          g.globalAlpha = 1;
        });
        if (wait) s.tween(t, wait, (_, u) => { a.lean = u >= 1 ? 0 : 0.035 * Math.sin(u * 40); }, linear);
        line(t + wait, go, 0, (u) => inOut(u) * 0.4 + u * 0.6);
        s.effect(t + wait, () => this.sound.slab(go / 1000));
        if (!quick) {
          s.tween(t + wait + go, 230, (_, u) => { a.lean = u >= 1 ? 0 : 0.05 * Math.sin(u * 14) * (1 - u); }, linear);
          for (const o of this.near(`${'abcdefgh'[Math.round(to.file)]}${Math.round(to.rank) + 1}` as Square)) if (o !== a) s.tween(t + wait + go, 180, (v) => { if (o.own.kind === undefined) o.lift = 0.06 * v; }, thereAndBack);
        }
        return t + wait + go;
      }
      case 'q': {
        // She is not there any more; seven moths are. They know where to meet.
        const n = quick ? 5 : 7, out = quick ? 60 : 150, go = quick ? 170 : 330 + d * 34, col = SIDE[a.color], r = rng(`${from.file}${to.rank}${this.past.length}`);
        const paths = Array.from({ length: n }, () => ({ side: (r() - 0.5) * (0.9 + d * 0.35), wait: r() * 0.22, up: r() - 0.5, turn: r() * 9 }));
        s.call(t, () => { a.file = from.file; a.rank = from.rank; });
        s.tween(t, out, (v) => { a.sx = 1 - 0.8 * v; a.sy = 1 + 0.15 * v; a.alpha = v > 0.9 ? 0 : 1; }, inCubic);
        s.call(t + out + go * 0.6, () => { a.file = to.file; a.rank = to.rank; });
        s.tween(t + out + go, quick ? 60 : 210, (v) => { a.alpha = 1; a.sx = mix(0.2, 1, v); a.sy = mix(1.15, 1, v); }, outBack(1.8));
        this.fx(s, t + out * 0.6, out * 0.4 + go * 1.06, (g, u) => {
          const p = this.at(from), q = this.at(to), nx = -(q.y - p.y) / (Math.hypot(q.x - p.x, q.y - p.y) || 1), ny = (q.x - p.x) / (Math.hypot(q.x - p.x, q.y - p.y) || 1);
          for (const m of paths) {
            const v = inOut(clamp((u - m.wait * 0.6) / (1 - m.wait * 0.6 - 0.02))), b = Math.sin(v * Math.PI) * m.side * cell;
            this.stand(g, mix(p.x, q.x, v) + nx * b, mix(p.y, q.y, v) + ny * b + (m.up * 0.5 + 0.2) * cell, cell * 0.5, () => THING.moth.paint(g, col, { jump: Math.abs(Math.sin(u * 26 + m.turn)) }), Math.sin(u * 7 + m.turn) * 0.4);
          }
        }, true);
        if (!quick) this.sign(s, to, 'q', t + 40, 260, go - 60, 0.47);
        s.effect(t, () => this.sound.wings((out + go) / 1000)); s.effect(t + out + go, () => this.sound.star());
        return t + out + go + (quick ? 60 : 120);
      }
      default: {
        // He walks. It has always been his opinion that somebody has to.
        const steps = quick ? 2 : Math.max(2, Math.round(d * 2)), go = quick ? 220 : steps * 230;
        s.tween(t, go, (_, u) => { const v = quick ? inOut(u) : (Math.floor(u * steps) + inOut((u * steps) % 1)) / steps; const w = u >= 1 ? 1 : v; a.file = mix(from.file, to.file, w); a.rank = mix(from.rank, to.rank, w); a.lift = u >= 1 ? 0 : 0.09 * Math.abs(Math.sin(u * steps * Math.PI)); a.lean = u >= 1 ? 0 : 0.11 * Math.sin(u * steps * Math.PI); }, linear);
        for (let i = 1; i <= steps; i++) s.effect(t + (go * i) / steps, () => this.sound.tap(0.9, 0.24));
        if (!quick) { this.fx(s, t, go + 260, (g, u) => { const c = this.at(a); chalk(g, put(GRUMBLE, c.x + cell * 0.12, c.y - cell * 0.66, cell * 0.72), cell * 0.05, u * 2.2, clamp((1 - u) * 4)); }, true); s.effect(t + 60, () => this.sound.mutter()); }
        return t + go;
      }
    }
  }

  protected moveScene(s: Scene, a: Actor, beat: Beat, pace: Pace, from: { file: number; rank: number; held: boolean }): number {
    const [file, rank] = fileRank(beat.to), to = { file, rank }, quick = pace === 'brisk';
    s.call(0, () => { a.lean = 0; a.sx = a.sy = 1; delete a.own.kind; });
    if (this.calm) { this.sign(s, to, a.type, 0, quick ? 100 : 260, 200); this.fade(s, a, beat.to, 0, quick ? 260 : 620); return (this.stood = quick ? 260 : 620); }
    if (!beat.capture || beat.capture.enPassant || quick) {
      if (from.held) {
        // The hand has carried it. The sign is still owed.
        this.glide(s, a, beat.to, 0, 130, 0.2, from);
        this.sign(s, to, a.type, 0, 150, quick ? 0 : 120);
        s.effect(120, () => this.sound.tap(a.type === 'k' || a.type === 'r' ? 0.9 : 0.4, 0.3));
        return (this.stood = 130);
      }
      const end = this.travel(s, a, from, to, 0, quick);
      this.stood = end;
      return quick && beat.capture ? end * 0.62 : end;
    }
    // Spells are read from the square before: near enough to be heard, far enough to be safe.
    const [f0, r0] = fileRank(beat.from), spot = a.type === 'n' ? { file: f0, rank: r0 } : { file: file - Math.sign(file - f0), rank: rank - Math.sign(rank - r0) };
    let t = 0;
    if (from.held) { s.tween(0, 210, (v, u) => { a.file = mix(from.file, spot.file, v); a.rank = mix(from.rank, spot.rank, v); a.lift = 0.3 * Math.sin(Math.PI * u); }, inOut); t = 210; }
    else if (Math.abs(spot.file - f0) + Math.abs(spot.rank - r0) > 0) t = this.travel(s, a, from, spot, 0, true, true);
    return t;
  }

  /** Step by step, and one can count them. Returns when the new shape is complete. */
  protected morph(s: Scene, v: Actor, kind: Kind, t: number, gap: number, steps = 3): number {
    const o = v.own, { cell } = this.place, dur = Math.min(150, gap * 0.8);
    s.call(t, () => { o.kind = KINDS.indexOf(kind); o.turn = 0; o.first = 0; });
    s.tween(t + 1, dur * 1.2, (e) => { o.first = e; }, outBack(2.6));
    s.effect(t, () => this.sound.pop(0));
    for (let i = 1; i <= steps; i++) {
      const at = t + i * gap;
      s.tween(at, dur, (e, u) => { o.turn = u >= 1 ? i / steps : mix((i - 1) / steps, i / steps, e); }, outBack(2.2));
      s.tween(at + 0.5, dur * 1.5, (e) => { v.sy = 1 + 0.16 * e; v.sx = 1 - 0.1 * e; }, thereAndBack);
      s.effect(at, () => this.sound.pop(i));
    }
    this.fx(s, t + steps * gap, 420, (g, u) => { const c = this.at(v); this.stand(g, c.x, c.y + cell * 0.36, cell, () => pop(g, u, CHALK)); }, true);
    return t + steps * gap + dur;
  }
  private back(s: Scene, v: Actor, t: number, dur: number) {
    s.tween(t, dur, (e) => { v.own.turn = Math.max(0, 1 - e); v.own.first = 1 - e; }, inOut);
    s.call(t + dur + 1, () => { delete v.own.kind; delete v.own.turn; });
    s.effect(t, () => this.sound.pop(1));
  }

  protected captureScene(s: Scene, v: Actor, by: Actor, beat: Beat, t: number, pace: Pace) {
    const kind = becomes(beat), here = { file: v.file, rank: v.rank }, [file, rank] = fileRank(beat.to);
    if (this.calm) {
      const k = pace === 'brisk' ? 0.45 : 1, at = t * 0.3;
      s.tween(at, 260 * k, (u) => { v.alpha = 1 - u; }, linear);
      s.call(at + 261 * k, () => { v.own.kind = KINDS.indexOf(kind); v.own.turn = 1; this.leave_(s, v, beat, kind, 0, 0, 0); this.leaveTrace(beat); this.pose(beat.ply).alpha = 0; });
      s.tween(at + 262 * k, 420 * k, (u) => { this.pose(beat.ply).alpha = u; }, linear);
      s.effect(at, () => this.sound.pop(1));
      return;
    }
    if (pace === 'brisk') {
      // Two steps are enough: half of it, and all of it.
      s.call(t, () => { v.own.kind = KINDS.indexOf(kind); v.own.turn = 0.5; v.own.first = 1; });
      s.call(t + 75, () => { v.own.turn = 1; v.own.cross = 1; });
      s.effect(t, () => this.sound.pop(1)); s.effect(t + 75, () => this.sound.pop(3));
      this.leave_(s, v, beat, kind, t + 110, 330, 1);
      return;
    }
    const first = beat.firsts.includes('firstBlood'), queen = v.type === 'q', big = first || (queen && beat.firsts.includes('firstQueenFall')), { how, wrong } = slip(beat);
    const way = Math.sign(this.at(v).x - this.at(by).x), gap = queen ? 240 : big ? 190 : 135, film = pace === 'film';
    if (big || film) this.look_(s, 0, 520, this.at(here), film ? 1.7 : 1.35);
    if (first) t += 260;
    const read = (at: number, k = 1) => {
      // Back, forward, and the last word a little louder.
      s.tween(at, 150, (u) => { by.lean = -way * 0.12 * u; }, inOut);
      s.tween(at + 150, 90, (u) => { by.lean = mix(-way * 0.12, way * 0.2, u); by.lift = 0.12 * u; }, outCubic);
      s.tween(at + 330, 180, (u) => { by.lean = way * 0.2 * (1 - u); by.lift = 0.12 * (1 - u); }, inOut);
      this.sign(s, here, by.type, at, 200, 260 * k);
      return at + 240;
    };
    t = read(t);
    // En passant: the spell was meant for the empty square, and went past it.
    if (beat.capture!.enPassant) this.fx(s, t - 120, 320, (g, u) => { const p = this.at({ file, rank }), q = this.at(here); chalk(g, [[p.x, p.y, q.x, q.y]], this.place.cell * 0.05, u * 2, clamp((1 - u) * 3)); }, true);
    if (how === 'wrong' && !queen) {
      t = this.morph(s, v, wrong, t, 80, 2) + 300;
      s.effect(t - 60, () => this.sound.hiccup());
      s.call(t, () => { v.own.turn = 0; });
      read(t - 200, 0.4);
    } else if (how === 'back' && !queen) {
      // It comes out at the wrong end.
      s.call(t, () => { by.own.kind = KINDS.indexOf(kind); by.own.turn = 0; by.own.first = 0; });
      s.tween(t + 1, 160, (e) => { by.own.first = e; }, outBack(2.6));
      s.tween(t + 150, 330, (_, u) => { by.lean = u >= 1 ? 0 : 0.1 * Math.sin(u * 25); }, linear);
      s.effect(t, () => this.sound.hiccup());
      this.back(s, by, t + 480, 110);
      t = read(t + 440, 0.4);
    }
    t = this.morph(s, v, kind, t, gap, queen ? 4 : 3);
    // It looks at itself, then at everybody else.
    const o = v.own, wait = big ? 1000 : 360;
    s.call(t, () => { o.cross = 1; });
    s.tween(t + 40, wait * 0.22, (e) => { o.dx = -e; }); s.tween(t + wait * 0.46, wait * 0.22, (e) => { o.dx = -1 + 2 * e; });
    if (big && kind === 'frog') { s.tween(t + 700, 260, (e) => { o.mouth = e; }, thereAndBack); s.effect(t + 700, () => this.sound.croak(0.4)); }
    if (big) for (const n of this.near(v.square, 2)) if (n !== by && n !== v) { const d = Math.sign(this.at(v).x - this.at(n).x); s.tween(t + 60 + Math.abs(n.file - v.file) * 40, 340, (e) => { n.lean = 0.13 * d * e; }, outCubic); s.tween(t + wait + 320, 300, (e) => { n.lean = 0.13 * d * (1 - e); }); }
    t += wait;
    const away = this.leave_(s, v, beat, kind, t, queen ? 1100 : 640, 2);
    if (!beat.capture!.enPassant) this.stood = this.travel(s, by, this.spotOf(beat), { file, rank }, t + 170, true, true);
    if (big || film) this.look_(s, Math.max(away, this.stood) + 80, 520, null);
  }
  private spotOf(beat: Beat): At {
    const [f0, r0] = fileRank(beat.from), [f, r] = fileRank(beat.to);
    return beat.piece === 'n' ? { file: f0, rank: r0 } : { file: f - Math.sign(f - f0), rank: r - Math.sign(r - r0) };
  }

  /** The thing goes where it will be found for the rest of the game. Returns when it is there. */
  protected leave_(s: Scene, v: Actor, beat: Beat, kind: Kind, t: number, dur: number, fuss: 0 | 1 | 2): number {
    if (!fuss) return t;
    const o = v.own, { cell } = this.place;
    if (kind === 'frog' || kind === 'swan') {
      const seat = this.arrange().seat(v.color, this.folk.filter((f) => f.color === v.color).length), end = this.offBoard(seat.x, seat.y), size = (seat.k / cell) * (kind === 'swan' ? 1.12 : 1);
      const from = { file: v.file, rank: v.rank }, far = Math.hypot(end.file - from.file, end.rank - from.rank);
      if (kind === 'frog') {
        const hops = fuss === 1 ? 1 : Math.max(2, Math.min(4, Math.round(far / 1.7))), one = dur / hops;
        for (let i = 0; i < hops; i++) {
          s.tween(t + i * one, one, (_, u) => { const w = (i + inOut(clamp(u * 1.15))) / hops; v.file = mix(from.file, end.file, w); v.rank = mix(from.rank, end.rank, w); v.lift = u >= 1 ? 0 : 0.28 + (0.6 + far * 0.05) * Math.sin(Math.PI * u); o.jump = u > 0.1 && u < 0.85 ? 1 : 0; const k = mix(1, size, w) / (1 + v.lift * 0.2); v.sx = v.sy = k; o.dx = 0; }, linear);
          s.effect(t + i * one, () => this.sound.hop());
        }
      } else {
        // Over the slate as if it were water; two rings stay behind it for a moment.
        s.tween(t, dur, (e) => { v.file = mix(from.file, end.file, e); v.rank = mix(from.rank, end.rank, e); v.lift = 0.27; const k = mix(1, size, e) / 1.054; v.sx = v.sy = k; v.lean = 0.04 * Math.sin(e * 12); }, inOut);
        for (let i = 0; i < 3; i++) this.fx(s, t + i * dur * 0.24, 700, (g, u) => { const c = this.at({ file: mix(from.file, end.file, inOut(i * 0.24)), rank: mix(from.rank, end.rank, inOut(i * 0.24)) }); g.strokeStyle = CHALK; g.globalAlpha = 0.5 * (1 - u); g.lineWidth = cell * 0.035; g.beginPath(); g.ellipse(c.x, c.y + cell * 0.34, cell * (0.2 + u * 0.5), cell * (0.07 + u * 0.16), 0, 0, 7); g.stroke(); g.globalAlpha = 1; });
        s.effect(t, () => this.sound.wings(0.5));
      }
      s.call(t + dur + 1, () => { v.alpha = 0; this.leaveTrace(beat); });
      return t + dur;
    }
    const goal = rest(beat, kind), [f, r] = fileRank(v.square), k = this.place.flipped ? -1 : 1;
    const end = { file: f + (k * (goal.x - 50)) / 100, rank: r - (k * (goal.y - 86)) / 100 }, u0 = Math.min(dur, 520);
    const settle = (high: number, turn = goal.turn) => s.tween(t, u0, (e, u) => { v.file = mix(f, end.file, e); v.rank = mix(r, end.rank, e); v.lift = u >= 1 ? 0 : high * Math.sin(Math.PI * u); v.sx = v.sy = mix(1, goal.k, e); v.lean = turn * e; }, inOut);
    if (kind === 'cloud') {
      s.tween(t, u0 * 0.6, (_, u) => { o.jump = 0.2 + u; }, linear);
      s.tween(t + u0 * 0.6, u0 * 0.6, (e) => { v.rank = r + k * e * 0.7; v.lift = e; v.sx = 1 - 0.5 * e; v.sy = 1 - 0.7 * e; v.alpha = e > 0.92 ? 0 : 1; }, inCubic);
      s.effect(t, () => this.sound.drip(fuss * 3));
      s.call(t + u0 * 0.55, () => this.leaveTrace(beat));
      return t + u0 * 1.2;
    }
    if (kind === 'moth') {
      const spot = this.spot('candle', Math.floor(rng(`${beat.ply}moth`)() * 4)), q = this.offBoard(spot.x, spot.y - spot.k * 0.5);
      s.call(t, () => this.leaveTrace(beat));
      s.tween(t, u0 * 1.3, (e, u) => { v.file = mix(f, q.file, e) + Math.sin(u * 13) * 0.35 * (1 - u); v.rank = mix(r, q.rank, e) + Math.sin(u * 9) * 0.3 * (1 - u); v.lift = 0.3; o.jump = Math.abs(Math.sin(u * 30)); v.sx = v.sy = mix(0.94, 0.25, e); v.lean = Math.sin(u * 11) * 0.3; v.alpha = u > 0.97 ? 0 : 1; }, inOut);
      s.effect(t, () => this.sound.wings(u0 / 800));
      return t + u0 * 1.3;
    }
    if (kind === 'feather') s.tween(t, u0, (e, u) => { v.file = mix(f, end.file, e) + Math.sin(u * 10) * 0.2 * (1 - u); v.rank = mix(r, end.rank, e) + (u >= 1 ? 0 : Math.sin(u * Math.PI) * 0.3 * k); v.sx = v.sy = mix(1, goal.k, e); v.lean = mix(0, goal.turn, e) + Math.cos(u * 10) * 0.35 * (1 - u); }, linear);
    else if (kind === 'snail') { s.tween(t, u0 * 0.5, (e) => { o.shut = e; }, thereAndBack); settle(0); }
    else settle(kind === 'key' ? 0.7 : kind === 'teacup' ? 0.35 : 0.2);
    s.effect(t + u0, () => { if (kind === 'teacup') this.sound.cup(); else if (kind === 'key') this.sound.key(); else this.sound.tap(0.2, 0.2); });
    s.call(t + u0 + 1, () => { v.alpha = 0; this.leaveTrace(beat); });
    return t + u0;
  }
}
