/** Everything that answers a touch, and the little that happens by itself. */
import type { Color, Gesture } from '@chess/core';
import { inSky } from './voice';
import type { Actor, Place } from '../kit/flat';
import { clamp, inOut, linear, mix, outCubic, ring } from '../kit/timeline';
import type { Host } from '../types';
import { FIGURES } from './bodies';
import { INK } from './pieces';
import { CosmosRites } from './rites';
import type { G } from './sky';

type P = { x: number; y: number };
type Pebble = P & { vx: number; vy: number; trail: P[]; moon: boolean; age: number };
type Hit = { what: 'hole' | 'moon' | 'gift' | 'comet' } | { what: 'orb'; id: string } | { what: 'star'; figure: number; star: number } | { what: 'sky' };
/** Real time without a touch before the comet comes, and how long it stays. */
const PATIENCE = 70_000, VISIT = 26_000;

export class CosmosWorld extends CosmosRites {
  private turning: Record<string, number> = {};
  private moonSpeed = 0; private kicks = 0;
  private pebbles: Pebble[] = [];
  private eaten = 0; private gift: (P & { u: number; from: P; wob: number }) | null = null;
  private comet: { from: number; caught: P | null } | null = null;
  private seen = false;
  private meteor: { a: P; b: P; age: number } | null = null;
  private idle = 0; private turn = 0; private asked = 0;
  private lastTouch = performance.now();
  private lastKing: Color | null = null;

  constructor(host: Host) { super(host); this.idle = performance.now() + 6000; }
  show(...a: Parameters<CosmosRites['show']>) { super.show(...a); if (!a[1].length) this.anew(); }
  /** A new game: what was joined, given and thrown is forgotten. */
  private anew() { this.joined = FIGURES.map(() => 0); this.gift = null; this.eaten = 0; this.pebbles = []; this.loose = false; this.kicks = 0; this.comet = null; this.seen = false; }
  play(...a: Parameters<CosmosRites['play']>) { this.lastTouch = performance.now(); super.play(...a); }

  // ------------------------------------------------------------------ by itself
  protected life(dt: number): number {
    let alive = false;
    const now = performance.now(), full = !this.calm;
    if (this.flow > 0.03) { this.turned += this.flow * dt * 0.017; this.flow *= Math.exp(-dt / 850); alive = true; } else this.flow = 0;
    for (const id in this.turning) { const v = this.turning[id]!; if (Math.abs(v) < 0.02) { delete this.turning[id]; continue; } this.spin[id] = this.spin[id]! + (v * dt) / 1000; this.turning[id] = v * Math.exp(-dt / 900); alive = true; }
    if (Math.abs(this.moonSpeed) > 0.05) { this.moon = (this.moon + (this.moonSpeed * dt) / 1000) % (Math.PI * 2); this.moonSpeed *= Math.exp(-dt / 1300); alive = true; } else { this.moonSpeed = 0; this.kicks = 0; }
    if (this.pebbles.length) { this.throwing(dt); alive = true; }
    if (this.gift && (this.gift.u < 1 || this.gift.wob > 0)) { this.gift.u = Math.min(1, this.gift.u + dt / 1500); this.gift.wob = Math.max(0, this.gift.wob - dt / 700); alive = true; }
    if (this.meteor) { this.meteor.age += dt; if (this.meteor.age > 750) this.meteor = null; alive = true; }
    if (this.comet && !this.comet.caught && now - this.comet.from > VISIT) this.comet = null;
    if (!this.seen && !this.comet && !this.result && now - this.lastTouch > PATIENCE) { this.comet = { from: now, caught: null }; this.sound.comet(); }
    if (alive) return 0;
    if (this.comet && !this.comet.caught && full) return 60; // it is slow: that is enough
    if (!full) return this.seen ? Infinity : Math.max(500, PATIENCE - (now - this.lastTouch));
    if (now >= this.idle) {
      this.idle = now + 5500 + ((this.turn * 2654435) % 6000);
      if (!this.busy() && !this.result) { this.happen(this.turn++); return 0; }
    }
    return Math.max(50, this.idle - now);
  }
  /** One small thing somewhere in the sky, never on the board. */
  private happen(n: number) {
    const { sheet, right, tall } = this.plan;
    switch (n % 4) {
      case 0: this.moonSpeed = 0.75; break;
      case 1: this.stir(0.5); break;
      case 2: { const k = ((n * 0.618) % 1) * 0.5 + 0.2, a = tall ? { x: this.W * k * 0.7, y: sheet.y * 0.52 } : { x: n % 8 < 4 ? sheet.x * k : sheet.x + sheet.w + (right - sheet.x - sheet.w) * k * 0.6, y: this.H * (0.1 + k * 0.7) }; this.meteor = { a, b: { x: a.x + this.place.cell * 1.1, y: a.y + this.place.cell * 0.38 }, age: 0 }; break; }
      default: this.turning[['ringed', 'rust', 'blue'][n % 3]!] = 0.5; this.turning.ringed ??= 0.35;
    }
  }
  /** Whatever is thrown goes round and in: a true pull, with a little loss. */
  private throwing(dt: number) {
    const h = this.hole, G = this.place.cell ** 3 * 0.000045;
    for (const p of this.pebbles) {
      p.age += dt;
      const n = Math.max(1, Math.round(dt / 5)), step = dt / n;
      for (let i = 0; i < n; i++) {
        const dx = h.x - p.x, dy = h.y - p.y, r = Math.max(h.R * 0.7, Math.hypot(dx, dy)), a = G / (r * r), drag = Math.exp(-step * (r < h.R * 5 ? 0.0011 : 0.0002));
        // From far away it is helped a little: nobody waits a million years.
        const help = 0.000075 * (this.place.cell / 60) * Math.min(3, p.age / 700);
        p.vx = (p.vx + (dx / r) * (a + help) * step) * drag; p.vy = (p.vy + (dy / r) * (a + help) * step) * drag;
        p.x += p.vx * step; p.y += p.vy * step;
      }
      p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > 26) p.trail.shift();
    }
    for (const p of [...this.pebbles]) if (Math.hypot(p.x - h.x, p.y - h.y) < h.R * 1.05 || p.age > 7000) {
      this.pebbles.splice(this.pebbles.indexOf(p), 1);
      this.stir(1.6); this.sound.gulp();
      if (p.moon) { this.host.say(inSky.moon); this.host.found('moon'); continue; }
      if (++this.eaten === 5 && !this.gift) {
        const { sheet, right, tall } = this.plan, b = tall ? { x: this.W * 0.42, y: Math.max(20, sheet.y - 20) } : right - sheet.x - sheet.w > 60 ? { x: sheet.x + sheet.w + (right - sheet.x - sheet.w) * 0.34, y: this.H * 0.66 } : { x: sheet.x * 0.75, y: this.H * 0.62 };
        this.gift = { ...b, from: { x: h.x, y: h.y }, u: 0, wob: 0 };
        this.sound.gift(); this.stir(3); this.host.say(inSky.gift); this.host.found('gift');
      } else if (this.eaten === 1) this.host.say(inSky.first);
    }
  }
  protected paintUnder(g: G, place: Place) {
    super.paintUnder(g, place);
    const { sheet } = this.plan;
    g.save(); g.beginPath(); g.rect(-this.W, -this.H, this.W * 3, this.H * 3); g.rect(sheet.x, sheet.y, sheet.w, sheet.h); g.clip('evenodd');
    if (this.meteor) {
      const { a, b, age } = this.meteor, u = age / 750, x = mix(a.x, b.x, u), y = mix(a.y, b.y, u), q = Math.max(0, u - 0.4), l = g.createLinearGradient(x, y, mix(a.x, b.x, q), mix(a.y, b.y, q));
      l.addColorStop(0, `rgba(255,246,226,${0.8 * Math.sin(Math.PI * u)})`); l.addColorStop(1, 'rgba(255,246,226,0)');
      g.strokeStyle = l; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(mix(a.x, b.x, q), mix(a.y, b.y, q)); g.stroke();
    }
    for (const p of this.pebbles) {
      g.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) { const a = p.trail[i - 1]!, b = p.trail[i]!, k = i / p.trail.length; g.strokeStyle = `rgba(255,236,204,${0.6 * k * k})`; g.lineWidth = 0.6 + 1.3 * k; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
      this.star(g, p.x, p.y, p.moon ? 3.4 : 2.2, p.moon ? '#d9cfbd' : '#fff6e2');
    }
    if (this.comet) this.paintComet(g);
    if (this.gift) this.paintGift(g, this.gift);
    g.restore();
  }
  // ------------------------------------------------------------------ the comet and the gift
  private cometAt(): P {
    const c = this.comet!, { sheet, tall } = this.plan;
    if (c.caught) return c.caught;
    const u = this.calm ? 0.4 : clamp((performance.now() - c.from) / VISIT);
    return tall ? { x: mix(-20, this.W * 0.62, u), y: sheet.y * (0.62 + 0.24 * Math.sin(u * 2.4)) } : { x: sheet.x * mix(0.94, 0.12, u), y: mix(-20, this.H * 0.98, u) };
  }
  private paintComet(g: G) {
    const p = this.cometAt(), h = this.hole, a = Math.atan2(p.y - h.y, p.x - h.x), k = clamp(this.place.cell / 60, 0.6, 1.2), long = 74 * k;
    // As every comet does, it turns its tail away from what pulls it.
    g.save(); g.translate(p.x, p.y); g.rotate(a); g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const o = (i - 4) / 4, l = long * (1 - o * o * 0.5), q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0, `rgba(226,236,255,${0.6 - Math.abs(o) * 0.25})`); q.addColorStop(1, 'rgba(226,236,255,0)'); g.strokeStyle = q; g.lineWidth = 1.3; g.beginPath(); g.moveTo(1, o * 2); g.quadraticCurveTo(l * 0.5, o * 5 * k, l, o * 15 * k + 5 * k); g.stroke(); }
    g.restore();
    this.star(g, p.x, p.y, 3.6 * k + 0.6, '#fdfaf2');
  }
  /** An egg cup, with an egg in it. It belongs to another war. */
  private paintGift(g: G, o: { x: number; y: number; u: number; from: P; wob: number }) {
    const v = outCubic(o.u), k = clamp(this.place.cell / 62, 0.65, 1.1) * mix(0.1, 1, v), x = mix(o.from.x, o.x, v), y = mix(o.from.y, o.y, v) - Math.sin(Math.PI * v) * 40;
    g.save(); g.translate(x, y); g.rotate((1 - v) * 9 + 0.2 + Math.sin(o.wob * 18) * 0.35 * o.wob); g.scale(k, k); g.lineJoin = 'round'; g.lineWidth = 1.5; g.strokeStyle = '#1c2c55';
    g.fillStyle = '#f0dfc2'; g.beginPath(); g.ellipse(0, -7, 7.5, 9.5, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#f7f6f1'; g.beginPath(); g.moveTo(-10, -5); g.lineTo(10, -5); g.quadraticCurveTo(9, 5, 2.5, 6.5); g.lineTo(3, 10); g.lineTo(7, 13); g.lineTo(-7, 13); g.lineTo(-3, 10); g.lineTo(-2.5, 6.5); g.quadraticCurveTo(-9, 5, -10, -5); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#3560ae'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-9, -1.5); g.quadraticCurveTo(0, 1.5, 9, -1.5); g.stroke();
    g.restore();
  }

  // ------------------------------------------------------------------ touch: the sky
  private hit(x: number, y: number): Hit | null {
    const p = this.plan, near = (a: P, r: number) => Math.hypot(a.x - x, a.y - y) < r;
    if (this.comet && !this.comet.caught && near(this.cometAt(), 34)) return { what: 'comet' };
    if (this.gift && this.gift.u >= 1 && near(this.gift, 24)) return { what: 'gift' };
    let best: Hit | null = null, d = p.tall ? 20 : 17;
    p.figures.forEach((at, figure) => FIGURES[figure]!.stars.forEach(([sx, sy], star) => { const q = Math.hypot(at.x + (sx * at.s) / 100 - x, at.y + (sy * at.s) / 100 - y); if (q < d) { d = q; best = { what: 'star', figure, star }; } }));
    if (best) return best;
    if (near(this.hole, Math.max(26, this.hole.R * 1.9))) return { what: 'hole' };
    for (const o of p.orbs) {
      if (o.moon && !this.loose && near(this.moonAt(o), Math.max(14, o.r * 0.45))) return { what: 'moon' };
      if (near(o, Math.max(20, o.r * 1.3))) return { what: 'orb', id: o.id };
    }
    const { sheet } = p;
    return x > sheet.x && y > sheet.y && x < sheet.x + sheet.w && y < sheet.y + sheet.h ? null : { what: 'sky' };
  }
  protected overScenery(x: number, y: number) { const h = this.hit(x, y); return !!h && h.what !== 'sky'; }
  protected touchScenery(x: number, y: number): boolean {
    const h = this.hit(x, y);
    this.lastTouch = performance.now();
    if (!h) return false;
    this.host.wake();
    switch (h.what) {
      case 'hole': {
        this.sound.whirl();
        this.stir(3);
        if (!this.busy() && !this.result) { const s = this.scenes.start(true); this.wave(s, 0, 900, () => this.hole, 0.5, 0.55); }
        const all = this.shades();
        if (all.length) { this.host.say(inSky.rim(all[this.asked++ % all.length]!.id)); this.host.found('rim'); } else this.host.say(inSky.hole[this.asked++ % inSky.hole.length]!);
        break;
      }
      case 'orb': this.turning[h.id] = 6.5; this.sound.whirl(); break;
      case 'moon': {
        this.sound.star(++this.kicks, 0.06);
        this.moonSpeed = Math.min(16, Math.abs(this.moonSpeed) + 5.2);
        if (this.kicks >= 4 && !this.calm) { const o = this.plan.orbs.find((q) => q.moon)!, m = this.moonAt(o); this.loose = true; this.pebbles.push({ x: m.x, y: m.y, vx: 0.12, vy: -0.16, trail: [], moon: true, age: 0 }); }
        break;
      }
      case 'gift': this.gift!.wob = 1; this.sound.star(6, 0.07); this.host.say(inSky.egg); break;
      case 'comet': this.comet!.caught = this.cometAt(); this.seen = true; this.sound.quiet(); this.host.say(inSky.comet); this.host.found('comet'); this.dirty = true; break;
      case 'star': this.join(h.figure, h.star); break;
      case 'sky':
        if (this.calm) { this.sound.star(3, 0.04); break; }
        if (this.pebbles.length > 7) return true;
        { const o = this.hole, dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1, v = 0.11 * (this.place.cell / 60); this.pebbles.push({ x, y, vx: (-dy / d) * -v, vy: (dx / d) * -v, trail: [], moon: false, age: 0 }); }
        this.sound.toss();
    }
    return true;
  }
  private join(figure: number, star: number) {
    const f = FIGURES[figure]!, n = this.joined[figure]!;
    if (n >= f.stars.length) { this.sound.star(star, 0.06); this.host.say(inSky.again(f.name)); return; }
    const next = star === n ? n + 1 : star < n && star !== 0 ? n : star === 0 ? 1 : n && star > n ? 0 : 0;
    this.sound.star(star, next ? 0.09 : 0.03);
    if (!next && !n && star) this.host.say(inSky.wrong);
    this.joined[figure] = next;
    if (next === f.stars.length) { this.sound.quiet(); this.host.say(inSky.figure(f.name)); this.host.found('figure'); }
    this.repaint();
  }

  // ------------------------------------------------------------------ touch: the people
  protected touchPiece(a: Actor): boolean {
    this.lastTouch = performance.now();
    this.sound.touch(a.type, a.id.charCodeAt(2) - 97);
    const s = this.scenes.start(true), at = () => this.spot(a), light = INK[a.color].light;
    if (a.type === 'k') {
      const other = this.lastKing && this.lastKing !== a.color;
      this.lastKing = a.color;
      if (other) { this.lastKing = null; this.eclipse(s); return true; }
    } else this.lastKing = null;
    if (this.calm) { this.paint(s, 0, 900, (g, u) => { const p = at(), { cell } = this.place; g.strokeStyle = light; g.globalAlpha = Math.sin(Math.PI * u); g.lineWidth = 1.6; g.beginPath(); g.arc(p.x, p.y, cell * 0.46, 0, 7); g.stroke(); }, true); return true; }
    const done = () => { a.lean = a.lift = 0; a.sx = a.sy = 1; };
    s.call(1000, done);
    switch (a.type) {
      case 'p': // turns once round itself, as moons do
        s.tween(0, 640, (v, u) => { a.sx = u >= 1 ? 1 : Math.cos(v * Math.PI * 2); a.lift = u >= 1 ? 0 : 0.34 * Math.sin(Math.PI * u); }, inOut); break;
      case 'r': { // the tower has found something
        const n = this.newStar(a.id.charCodeAt(2) + 3 + this.asked++);
        this.paint(s, 0, 1300, (g, u) => {
          const p = at(), { cell } = this.place, x = p.x, y = p.y - cell * 0.3, v = outCubic(clamp(u / 0.45)), fade = 1 - clamp((u - 0.7) / 0.3);
          g.globalAlpha = 0.75 * fade; g.strokeStyle = light; g.lineWidth = 1.2; g.setLineDash([cell * 0.1, cell * 0.09]); g.beginPath(); g.moveTo(x, y); g.lineTo(mix(x, n.x, v), mix(y, n.y, v)); g.stroke(); g.setLineDash([]);
          if (v > 0.9) { g.lineWidth = 1.6; g.beginPath(); g.arc(n.x, n.y, mix(14, 7, clamp((u - 0.35) / 0.25)), 0, 7); g.stroke(); this.star(g, n.x, n.y, 2, '#fff6e2'); }
        });
        s.tween(0, 500, (_, u) => { a.sy = u >= 1 ? 1 : 1 + 0.05 * ring(1.5, 2)(u); }, linear); break;
      }
      case 'n': // rears
        s.tween(0, 760, (_, u) => { a.lean = u >= 1 ? 0 : 0.24 * Math.sin(Math.PI * u) * (1 - 0.3 * Math.sin(u * 18)); a.lift = u >= 1 ? 0 : 0.16 * Math.sin(Math.PI * u); }, linear); break;
      case 'b':
        s.tween(0, 700, (_, u) => { a.lift = u >= 1 ? 0 : 0.42 * Math.sin(Math.PI * u); a.lean = u >= 1 ? 0 : -0.1 * Math.sin(Math.PI * 2 * u); }, linear);
        this.paint(s, 0, 900, (g, u) => { const p = at(), { cell } = this.place, l = cell * 0.9 * Math.sin(Math.PI * Math.min(1, u * 1.15)); if (l < 1) return; g.lineCap = 'round'; for (let i = -3; i <= 3; i++) { const q = g.createLinearGradient(0, p.y - cell * a.lift * 0.3, 0, p.y + l); q.addColorStop(0, `${light}cc`); q.addColorStop(1, `${light}00`); g.strokeStyle = q; g.lineWidth = 1.6; g.beginPath(); g.moveTo(p.x + i * cell * 0.03, p.y); g.lineTo(p.x + i * cell * 0.075, p.y + l * (1 - Math.abs(i) * 0.12)); g.stroke(); } }, true); break;
      case 'q': // her ring opens, and those beside her make room
        this.paint(s, 0, 1000, (g, u) => { const p = at(), { cell } = this.place, v = outCubic(u); g.globalAlpha = 0.9 * (1 - u) ** 0.7; g.strokeStyle = light; g.lineWidth = Math.max(1.2, cell * 0.04 * (1 - u) + 0.8); for (const k of [1, 0.82]) { g.beginPath(); g.ellipse(p.x, p.y - cell * 0.05, cell * (0.3 + 0.75 * v) * k, cell * (0.08 + 0.2 * v) * k, -0.25, 0, 7); g.stroke(); } }, true);
        s.tween(0, 600, (_, u) => { a.lean = u >= 1 ? 0 : 0.07 * ring(2, 2)(u); }, linear);
        this.flinch(s, a.square, 60, 0.8); break;
      default: // he only looks up, and everybody leans his way
        s.tween(0, 700, (_, u) => { a.sx = a.sy = u >= 1 ? 1 : 1 + 0.06 * Math.sin(Math.PI * u); }, linear);
        for (const o of this.near(a.square, 2)) { const x = Math.sign(this.spot(a).x - this.spot(o).x); s.tween(40, 900, (_, u) => { o.lean = u >= 1 ? 0 : x * 0.1 * Math.sin(Math.PI * u); }, linear); }
    }
    return true;
  }
  /** Both kings touched, one after the other: for a moment the dark one stands before the sun. */
  private eclipse(s: ReturnType<CosmosRites['scenes']['start']>) {
    this.sound.transit(); this.sound.quiet();
    this.host.say(inSky.eclipse); this.host.found('eclipse');
    const D = 3400;
    this.paint(s, 0, D, (g, u) => {
      const w = this.king('w'), b = this.king('b');
      if (!w || !b) return;
      const { cell } = this.place, p = this.spot(w), q = this.spot(b), m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, go = inOut(clamp(u / 0.4)), leave = inOut(clamp((u - 0.66) / 0.34)), r = cell * 0.62 * Math.sin(Math.PI * clamp(u * 0.94 + 0.03)) ** 0.35;
      const off = (1 - go) * -2.4 + leave * 2.4, near = clamp(1 - Math.abs(off) * 1.4);
if (near > 0) {
        // The corona: soft, and longer at the equator, with a few fine streamers.
        const c = g.createRadialGradient(m.x, m.y, r * 0.96, m.x, m.y, r * 2.1); c.addColorStop(0, `rgba(255,243,220,${0.85 * near})`); c.addColorStop(0.18, `rgba(255,232,198,${0.4 * near})`); c.addColorStop(1, 'rgba(255,226,190,0)');
        g.save(); g.translate(m.x, m.y); g.rotate(-0.35); g.scale(1.22, 0.92); g.translate(-m.x, -m.y); this.star(g, m.x, m.y, r * 2.1, c); g.restore();
        for (let i = 0; i < 60; i++) { const a = i * 2.39996, l = r * (1.1 + 0.9 * Math.abs(Math.cos(a + 0.35)) ** 3 * (0.4 + 0.6 * Math.abs(Math.sin(i * 5.1)))); g.strokeStyle = `rgba(255,246,230,${0.3 * near})`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r); g.quadraticCurveTo(m.x + Math.cos(a + 0.05) * l * 0.8, m.y + Math.sin(a + 0.05) * l * 0.8, m.x + Math.cos(a + 0.02) * l, m.y + Math.sin(a + 0.02) * l); g.stroke(); }
      }
      this.star(g, m.x, m.y, r, '#f8e6c0'); this.star(g, m.x + off * r, m.y, r * 0.985, '#0b1226');
      g.strokeStyle = INK.b.edge; g.lineWidth = 1.2; g.globalAlpha = 0.6; g.beginPath(); g.arc(m.x + off * r, m.y, r * 0.985, 0, 7); g.stroke();
    });
  }

  // ------------------------------------------------------------------ silent signs
  gesture(color: Color, gesture: Gesture) {
    const k = this.king(color), s = this.scenes.start(true);
    if (!k || this.result) return;
    const light = INK[color].light, side = this.place.flipped === (color === 'w') ? 1 : -1;
    if (gesture === 'salute' || this.calm) {
      this.sound.shoot();
      this.paint(s, 0, 1300, (g, u) => {
        const p = this.spot(k), { cell } = this.place, up = p.y + side * cell * 2.2 * outCubic(clamp(u / 0.5)), v = clamp((u - 0.45) / 0.55);
        if (this.calm) { g.globalAlpha = Math.sin(Math.PI * u); g.strokeStyle = light; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, cell * 0.5, 0, 7); g.stroke(); return; }
        if (!v) { g.strokeStyle = light; g.lineWidth = cell * 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, up); g.lineTo(p.x, up - side * cell * 0.4 * (1 - u)); g.stroke(); this.star(g, p.x, up, cell * 0.075, light); }
        else for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832 + 0.2, d = cell * 0.8 * outCubic(v); g.globalAlpha = 1 - v; this.star(g, p.x + Math.cos(a) * d, up + Math.sin(a) * d, cell * 0.06, light); }
      });
    } else if (gesture === 'laugh') {
      this.sound.star(2); this.sound.star(4);
      [...this.actors.values()].filter((a) => a.color === color && (a.type === 'p' || a === k)).forEach((a, i) => s.tween(i * 55, 520, (_, u) => { a.lift = u >= 1 ? 0 : 0.2 * Math.abs(Math.sin(Math.PI * 2 * u)); }, linear));
    } else if (gesture === 'gasp') {
      this.sound.whirl(); this.stir(1.5);
      s.tween(0, 900, (_, u) => { const v = Math.sin(Math.PI * u); k.sx = u >= 1 ? 1 : 1 - 0.2 * v; k.sy = u >= 1 ? 1 : 1 + 0.18 * v; }, linear);
    } else {
      this.sound.touch('k');
      s.tween(0, 1100, (_, u) => { k.lean = u >= 1 ? 0 : 0.26 * Math.sin(Math.PI * u) ** 1.4; }, linear);
      this.paint(s, 200, 900, (g, u) => { const p = this.spot(k), { cell } = this.place; g.globalAlpha = 1 - u; g.strokeStyle = light; g.lineWidth = 1.6; g.beginPath(); g.arc(p.x, p.y, cell * (0.4 + 0.5 * outCubic(u)), 0, 7); g.stroke(); }, true);
    }
  }
}
