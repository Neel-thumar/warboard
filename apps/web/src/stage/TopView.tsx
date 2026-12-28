/**
 * The top view of a 3D world: its board from the first page, used for a real game. Canvas 2D, no three.js.
 * It only paints; touches, keyboard and screen readers stay with the 64 buttons of Board.tsx lying over it.
 */
import type { Beat, Color, PieceState, PieceSymbol, Square, WorldId } from '@chess/core';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { SKIN } from '../home/skins';
import { paperReady } from '../home/skins/paper';
import { clamp, mix, type Layout, type Mess } from '../home/skins/types';
import type { Marks } from '../worlds/types';

/** Worlds in the round, which have one. The others are flat already. */
export const hasTop = (id: WorldId) => id === 'bricks' || id === 'breakfast' || id === 'paper';
export type Ghost = { from: Square; /** Percent of the board. */ x: number; y: number } | null;
export type TopHandle = { drag(ghost: Ghost): void; poke(square: Square): void };
type Props = {
  ref: Ref<TopHandle>; id: WorldId; pieces: PieceState[]; marks: Marks; flipped: boolean;
  view: number; beat: Beat | undefined; still: boolean;
  /** Changes when the interface may have moved the board. */ place: string;
};

/** ms: a piece on its way, and a captured one coming apart (from, to). */
const MOVE = 270, BURST = [170, 640] as const, POKE = 850;
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
type Going = { t0: number; from: Map<string, { x: number; y: number }>; type: Map<string, PieceSymbol>; victim: PieceState | null; seed: number };

class Painter {
  private l: Layout | null = null;
  private dpr = 1;
  private ground: HTMLCanvasElement | null = null;
  private sprites = new Map<string, HTMLCanvasElement>();
  private raf = 0;
  private going: Going | null = null;
  private pokes = new Map<string, number>();
  private touched = new Map<string, number>();
  private ghost: Ghost = null;
  private dropped: { id: string; x: number; y: number } | null = null;
  private readonly mess: Mess = { day: 0, dayGoal: 0, blots: [], ripple: 9, touched: new Map(), own: {} };
  gone = false;
  constructor(private readonly canvas: HTMLCanvasElement, private p: Omit<Props, 'ref'>) {
    const again = () => { this.free(); this.wake(); };
    void document.fonts.load("600 16px 'Rubik Variable'").then(again, () => {});
    if (p.id === 'paper') void paperReady().then(again);
  }
  private get skin() { return SKIN[this.p.id]; }
  free() { for (const c of [this.ground, ...this.sprites.values()]) if (c) c.width = 0; this.ground = null; this.sprites.clear(); }
  private at(s: string) { const x = s.charCodeAt(0) - 97, y = 8 - Number(s[1]); return this.p.flipped ? { x: 7 - x, y: 7 - y } : { x, y }; }

  measure() {
    const shell = this.canvas.parentElement!, board = shell.querySelector('.board');
    if (!board) return;
    const a = shell.getBoundingClientRect(), b = board.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5.5e6 / Math.max(1, a.width * a.height)));
    if (!a.width || !b.width) return;
    const cell = Math.floor((b.width / 8) * dpr) / dpr, pad = (b.width - cell * 8) / 2, snap = (v: number) => Math.round(v * dpr) / dpr;
    const l: Layout = { w: a.width, h: a.height, x: snap(b.left - a.left + pad), y: snap(b.top - a.top + pad), cell, wide: a.width >= a.height, flipped: this.p.flipped };
    const old = this.l;
    if (!old || this.dpr !== dpr || (Object.keys(l) as (keyof Layout)[]).some((k) => l[k] !== old[k])) {
      this.free();
      this.l = l; this.dpr = dpr;
      this.canvas.width = Math.round(l.w * dpr); this.canvas.height = Math.round(l.h * dpr);
    }
    this.draw();
  }
  update(p: Omit<Props, 'ref'>) {
    const was = this.p, step = p.view - was.view;
    this.p = p;
    if (p.flipped !== was.flipped) { this.going = null; this.measure(); return; }
    if (p.pieces !== was.pieces) {
      this.going = null;
      if (!p.still && Math.abs(step) <= 1) {
        const from = new Map<string, { x: number; y: number }>(), type = new Map<string, PieceSymbol>();
        for (const q of p.pieces) {
          const o = was.pieces.find((k) => k.id === q.id);
          if (o && o.square !== q.square) from.set(q.id, this.dropped?.id === q.id ? this.dropped : this.at(o.square));
          if (o && o.type !== q.type) type.set(q.id, o.type);
        }
        const caught = step === 1 ? p.beat?.capture : undefined, victim = (caught && was.pieces.find((k) => k.id === caught.id)) || null;
        if (from.size) this.going = { t0: performance.now(), from, type, victim, seed: p.view };
      }
      this.dropped = null;
    }
    this.wake();
  }
  drag(ghost: Ghost) {
    if (!ghost && this.ghost) {
      const from = this.ghost.from, piece = this.p.pieces.find((q) => q.square === from);
      // The move goes on from where the hand let go.
      if (piece) this.dropped = { id: piece.id, x: this.ghost.x * 0.08 - 0.5, y: this.ghost.y * 0.08 - 0.6 };
      setTimeout(() => { this.dropped = null; }, 60);
    }
    this.ghost = ghost;
    this.wake();
  }
  poke(square: Square) {
    const q = this.p.pieces.find((k) => k.square === square);
    if (!q || this.p.still) return;
    this.pokes.set(q.id, performance.now());
    this.touched.set(q.id, (this.touched.get(q.id) ?? 0) + 1);
    this.wake();
  }
  wake() { if (!this.raf && !this.gone) this.raf = requestAnimationFrame(() => { this.raf = 0; if (!this.gone && this.draw()) this.wake(); }); }
  stop() { this.gone = true; cancelAnimationFrame(this.raf); this.free(); }

  private look(type: PieceSymbol, color: Color, hurt: number) {
    const key = `${type}${color}${hurt}`;
    let c = this.sprites.get(key);
    if (!c) {
      // 160 by 160 units around the square, so that tall ones fit.
      const px = Math.ceil(this.l!.cell * this.dpr * 1.6), g = (c = Object.assign(document.createElement('canvas'), { width: px, height: px })).getContext('2d')!;
      g.scale(px / 160, px / 160); g.translate(30, 30); g.imageSmoothingQuality = 'high';
      this.skin.piece(g, type, color, 0, hurt);
      this.sprites.set(key, c);
    }
    return c;
  }
  /** True while something still moves. */
  private draw(): boolean {
    const { l, dpr, skin, p } = this, g = this.canvas.getContext('2d', { alpha: false })!;
    if (!l) return false;
    if (!this.ground) {
      this.ground = Object.assign(document.createElement('canvas'), { width: this.canvas.width, height: this.canvas.height });
      const q = this.ground.getContext('2d', { alpha: false })!;
      q.scale(dpr, dpr);
      skin.ground(q, l);
      // Only the breakfast table keeps its things: elsewhere they would lie over the board or under the panel.
      if (this.p.id === 'breakfast') skin.life(q, l, 0, this.mess, 0);
    }
    const now = performance.now(), { cell } = l, go = this.going, ms = go ? now - go.t0 : 1e9, t = inOut(clamp(ms / MOVE));
    const boom = clamp((ms - BURST[0]) / (BURST[1] - BURST[0])), busy = !!go && ms < (go.victim ? BURST[1] : MOVE);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.drawImage(this.ground, 0, 0, l.w, l.h);
    const corner = (s: string) => { const q = this.at(s); return { x: l.x + q.x * cell, y: l.y + q.y * cell }; };
    const inSquare = (s: string, fn: () => void) => { const q = corner(s); g.save(); g.translate(q.x, q.y); g.scale(cell / 100, cell / 100); fn(); g.restore(); };
    const { marks } = p;
    if (marks.last) { g.fillStyle = skin.last; for (const s of [marks.last.from, marks.last.to]) { const q = corner(s); g.fillRect(q.x, q.y, cell, cell); } }
    if (marks.check) { const q = corner(marks.check); g.fillStyle = 'rgba(178,44,28,.34)'; g.fillRect(q.x, q.y, cell, cell); g.strokeStyle = '#a5281a'; g.lineWidth = cell * 0.07; g.strokeRect(q.x + cell * 0.035, q.y + cell * 0.035, cell * 0.93, cell * 0.93); }
    // What the last capture left. The next move clears it away, so the board stays easy to read.
    const taken = p.beat?.capture;
    if (taken && !busy) inSquare(taken.square, () => skin.trace(g, p.view, p.beat!.color === 'w' ? 'b' : 'w'));
    if (marks.selected) { const q = corner(marks.selected); g.strokeStyle = skin.mark; g.lineWidth = cell * 0.07; g.strokeRect(q.x + cell * 0.035, q.y + cell * 0.035, cell * 0.93, cell * 0.93); }

    let more = busy;
    const all = p.pieces.map((q) => {
      const to = this.at(q.square), from = busy || ms < MOVE ? go?.from.get(q.id) : undefined, held = this.ghost?.from === q.square ? this.ghost : null;
      let { x, y } = to, up = 0, lean = 0;
      if (held) { x = held.x * 0.08 - 0.5; y = held.y * 0.08 - 0.6; up = 0.08; }
      else if (from) { x = mix(from.x, to.x, t); y = mix(from.y, to.y, t); up = Math.sin(t * Math.PI) * (q.type === 'n' ? 0.4 : 0.1); lean = Math.sin(t * Math.PI * 2) * 0.07 * Math.sign(to.x - from.x || 1); }
      return { q, x, y, up, lean, top: held ? 2 : from ? 1 : 0, type: (t < 0.95 && go?.type.get(q.id)) || q.type };
    }).sort((a, b) => a.top - b.top || a.y - b.y);
    const stand = (type: PieceSymbol, color: Color, id: string, x0: number, y0: number, up: number, lean: number, alpha = 1) => {
      const since = now - (this.pokes.get(id) ?? -1e9), k = clamp(since / POKE), lively = k < 1, hurt = p.id === 'paper' ? 0 : (this.touched.get(id) ?? 0) % (skin.faces ?? 4);
      if (lively) more = true;
      const jump = lively && !skin.lively ? Math.sin(clamp(k / 0.55) * Math.PI) * 0.24 : 0, act = !lively ? 0 : p.id === 'breakfast' && type !== 'k' ? Math.sin(k * Math.PI) : p.id === 'paper' ? 1 : k;
      const x = l.x + (x0 + 0.5) * cell, y = l.y + (y0 + 0.88 - up - jump) * cell, s = 1 - Math.min(0.5, up + jump);
      g.save(); g.globalAlpha = alpha;
      g.fillStyle = skin.shadow ?? 'rgba(40,52,74,.25)'; g.beginPath(); g.ellipse(x + cell * 0.07, l.y + (y0 + 0.89) * cell, cell * 0.3 * s, cell * 0.075 * s, 0, 0, 7); g.fill();
      g.translate(x, y); g.rotate(lean);
      if (act > 0.02) { g.scale(cell / 100, cell / 100); g.translate(-50, -88); skin.piece(g, type, color, act, hurt); }
      else g.drawImage(this.look(type, color, hurt), -0.8 * cell, -1.18 * cell, 1.6 * cell, 1.6 * cell);
      g.restore();
    };
    const v = busy ? go!.victim : null, spot = v && this.at(v.square);
    if (v && (!skin.burst || boom <= 0)) stand(v.type, v.color, v.id, spot!.x, spot!.y, skin.burst ? 0 : boom * 0.25, skin.burst ? 0 : boom * 0.9, skin.burst ? 1 : 1 - boom);
    for (const a of all) stand(a.type, a.q.color, a.q.id, a.x, a.y, a.up, a.lean);
    if (v && skin.burst && boom > 0) inSquare(v.square, () => skin.burst!(g, v.type, v.color, boom, go!.seed));
    // Over the pieces, so that a target behind a tall one is still seen.
    for (const m of marks.targets) {
      const q = corner(m.square), draw = (color: string, w: number) => { g.strokeStyle = g.fillStyle = color; g.lineWidth = w; g.beginPath(); if (m.capture) { g.arc(q.x + cell / 2, q.y + cell / 2, cell * 0.43, 0, 7); g.stroke(); } else { g.arc(q.x + cell / 2, q.y + cell / 2, cell * 0.1 + w / 2, 0, 7); g.fill(); } };
      draw('rgba(255,252,240,.8)', cell * 0.11); draw('rgba(36,34,40,.82)', cell * (m.capture ? 0.065 : 0.05));
    }
    return more;
  }
}

export function TopView({ ref, ...p }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null), painter = useRef<Painter | null>(null), now = useRef(p);
  now.current = p;
  useLayoutEffect(() => {
    const me = (painter.current = new Painter(canvas.current!, now.current)), seen = new ResizeObserver(() => me.measure());
    seen.observe(canvas.current!.parentElement!);
    me.measure();
    return () => { seen.disconnect(); me.stop(); painter.current = null; };
  }, [p.id]);
  useEffect(() => painter.current?.update(now.current), [p.pieces, p.marks, p.flipped, p.view, p.still]);
  useLayoutEffect(() => painter.current?.measure(), [p.place]);
  useImperativeHandle(ref, () => ({ drag: (g) => painter.current?.drag(g), poke: (s) => painter.current?.poke(s) }), []);
  return <canvas ref={canvas} className="top-view" aria-hidden="true" />;
}
