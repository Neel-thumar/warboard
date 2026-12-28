/** What the world looks like when nothing happens, and the few things that bend it. Scenes are in acts.ts and rites.ts. */
import type { Beat, Square } from '@chess/core';
import { FlatWorld, centre, fileRank, type Actor, type Place, type Trace } from '../kit/flat';
import { inOut, type Ease, type Scene } from '../kit/timeline';
import type { Host, Marks } from '../types';
import { LINE, paintBoard } from './board';
import { FIGURES, galaxy, globe, rings } from './bodies';
import { fatesOf, paintRemains, type Fate } from './fates';
import { paintHole } from './hole';
import { INK, drawPiece, outline } from './pieces';
import { grow, planOf, type Plan } from './plan';
import { Sky, type G } from './sky';
import { Sound } from './sound';

type Fx = { draw(g: G, u: number): void; u: number; under: boolean };
type Wave = { x: number; y: number; u: number; far: number; high: number; wide: number };
type P = { x: number; y: number };
/** Reach of the pull at a mate, in squares. */
const FAR = 5.4;
export const EMBER = '#e08a50';

export abstract class CosmosBase extends FlatWorld {
  protected readonly frameRoom = 0.44;
  protected readonly sound: Sound;
  private readonly sky = new Sky();
  /** The disc turns only while somebody moves or touches: time passes when something happens. */
  protected turned = 60; protected flow = 0;
  protected heat = 1; protected cold = 0;
  /** Captures the hole has grown by, as seen now. */
  protected fed = 0; protected feeding = 0;
  protected fx = new Set<Fx>();
  protected waves = new Set<Wave>();
  /** A heavy body bends the sheet: where, how far, how deep (in squares). */
  protected dent: { file: number; rank: number; deep: number } | null = null;
  /** The great pull at a mate: everything round this square is drawn in and dragged round. `k` 0..1, below 0 on the way back. */
  protected vortex: { square: Square; k: number; hole: number } | null = null;
  protected fates: Fate[] = [];
  /** Squares that fell in at the end. */
  protected lost = new Set<Square>();
  /** What was joined in the sky: stays for the game. */
  protected joined = FIGURES.map(() => 0);
  protected spin: Record<string, number> = { ringed: 0.4, rust: 1.2, blue: 2 };
  protected moon = 0.9; protected loose = false;
  private planned: { key: string; plan: Plan } | null = null;

  constructor(host: Host) {
    super(host);
    this.sound = new Sound(host);
    void document.fonts.load("600 16px 'Josefin Sans Variable'").then(() => !this.gone && this.repaint()).catch(() => {});
  }
  dispose() { super.dispose(); this.sky.free(); this.sound.dispose(); }

  // ------------------------------------------------------------------ where things are
  get plan(): Plan {
    const { x, y, cell } = this.place, key = `${this.W}|${this.H}|${x}|${y}|${cell}`;
    if (this.planned?.key !== key) this.planned = { key, plan: planOf(this.W, this.H, this.place, this.frameRoom) };
    return this.planned.plan;
  }
  protected get hole() { const { hole } = this.plan; return { ...hole, R: hole.R * grow(this.fed) }; }
  resize(width: number, height: number, dpr: number) {
    super.resize(width, height, dpr);
    // On a phone the free room goes above the board: that is where the sky is.
    const { place } = this, { top, bottom } = this.host.insets(), size = place.cell * 8;
    if (place.x < place.cell * 0.9) {
      const free = height - top - bottom - size - this.frameRoom * place.cell * 2;
      if (free > 0) place.y = Math.round((height - bottom - size - this.frameRoom * place.cell - Math.min(46, free * 0.3)) * this.dpr) / this.dpr;
    }
  }
  protected spot(a: { file: number; rank: number }): P { return centre(this.place, a.file, a.rank); }
  protected mid(s: Square): P { return centre(this.place, ...fileRank(s)); }

  // ------------------------------------------------------------------ the still picture
  protected paintGround(g: G, _W: number, _H: number, place: Place) {
    const p = this.plan, fallen = new Set([...this.lost].map((s) => { const [f, r] = fileRank(s); return place.flipped ? 7 - f + r * 8 : f + (7 - r) * 8; }));
    this.paintSky(g);
    paintBoard(g, place, this.frameRoom, (place.x - p.sheet.x) / place.cell, fallen);
    // A new star for everybody who left as one.
    this.traces.forEach((t, i) => { if (this.fates[i] === 'shoot') { const s = this.newStar(i), c = INK[t.beat.capture!.id[0] as 'w' | 'b'].light; this.star(g, s.x, s.y, 1.9, c); g.strokeStyle = 'rgba(201,214,238,.45)'; g.lineWidth = 1; g.beginPath(); g.arc(s.x, s.y, 5, 0, 7); g.stroke(); } });
  }
  /** All of the sky, as if there were no board. */
  protected paintSky(g: G) {
    const p = this.plan;
    this.sky.paint(g, this.W, this.H, p.band, { ...p.hole, R: p.hole.R * grow(this.traces.length) }, p.hole, this.host.quality() ? 1 : 0.6);
    if (p.galaxy) galaxy(g, p.galaxy.x, p.galaxy.y, p.galaxy.r);
    this.chart(g, p);
  }
  /** Free places in the sky for those who left as shooting stars. */
  protected newStar(i: number): P {
    const { sheet, tall, right } = this.plan, k = (i * 0.618 + 0.21) % 1, j = (i * 0.387 + 0.13) % 1;
    if (tall) return { x: this.W * (0.05 + 0.5 * k), y: Math.max(12, sheet.y * (0.5 + 0.42 * j)) };
    return i % 2 ? { x: sheet.x * (0.12 + 0.76 * k), y: this.H * (0.42 + 0.3 * j) } : { x: sheet.x + sheet.w + (right - sheet.x - sheet.w) * (0.12 + 0.76 * k), y: this.H * (0.34 + 0.6 * j) };
  }
  protected star(g: G, x: number, y: number, r: number, c: string | CanvasGradient) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  /** Lines of the atlas in the margins, and the figures that wait to be joined. */
  private chart(g: G, p: Plan) {
    g.save();
    g.strokeStyle = 'rgba(170,188,222,.13)'; g.lineWidth = 1;
    const cx = this.W * 0.5, cy = -this.H * 0.55;
    for (let i = 1; i < 12; i++) { g.beginPath(); g.arc(cx, cy, this.H * (0.42 + i * 0.17), 0, Math.PI); g.stroke(); }
    g.beginPath(); for (let i = -9; i <= 9; i++) { const a = Math.PI / 2 + i * 0.12; g.moveTo(cx + Math.cos(a) * this.H * 0.5, cy + Math.sin(a) * this.H * 0.5); g.lineTo(cx + Math.cos(a) * this.H * 3, cy + Math.sin(a) * this.H * 3); } g.stroke();
    p.figures.forEach((at, i) => {
      const f = FIGURES[i]!, k = at.s / 100, to = (n: number) => ({ x: at.x + f.stars[n]![0] * k, y: at.y + f.stars[n]![1] * k }), done = this.joined[i]!, all = done >= f.stars.length;
      if (all) { g.save(); g.translate(at.x, at.y); g.scale(k, k); g.strokeStyle = 'rgba(214,226,248,.62)'; g.lineWidth = 1.3 / k; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(f.drawing)); g.restore(); }
      g.lineWidth = 1.2; g.strokeStyle = 'rgba(214,226,248,.75)'; g.beginPath();
      f.lines.forEach(([a, b]) => { if (all || (a < done && b < done)) { const q = to(a), r = to(b), d = Math.hypot(r.x - q.x, r.y - q.y), u = 5 / d; g.moveTo(q.x + (r.x - q.x) * u, q.y + (r.y - q.y) * u); g.lineTo(r.x - (r.x - q.x) * u, r.y - (r.y - q.y) * u); } });
      g.stroke();
      f.stars.forEach((_, n) => {
        const s = to(n);
        this.star(g, s.x, s.y, n < done || all ? 2.7 : 2.2, '#fff3da');
        if (!all && n >= done) { g.strokeStyle = 'rgba(201,214,238,.3)'; g.lineWidth = 1; g.beginPath(); g.arc(s.x, s.y, 6, 0, 7); g.stroke(); }
        if (at.s > 80) { g.fillStyle = 'rgba(201,214,238,.66)'; g.font = "italic 12px 'Alegreya Variable', serif"; g.textAlign = 'left'; g.fillText('αβγδεζ'[n]!, s.x + 8, s.y - 4); }
      });
    });
    g.restore();
  }
  piece(g: G, type: Actor['type'], color: Actor['color'], look: number) { drawPiece(g, type, color, look); }
  protected look(a: Actor) {
    const mine = this.past.reduce((n, b) => n + Number(b.id === a.id && !!b.capture), 0);
    return (a.type === 'p' && a.id[1] === 'p' ? a.id.charCodeAt(2) - 96 : 0) + (mine >= 3 ? 10 : 0);
  }
  protected paintTrace(g: G, t: Trace) { if (!this.lost.has(t.square)) paintRemains(g, this.fates[this.traces.indexOf(t)] ?? 'star', t, this.toward(t.square)); }
  /** Direction to the hole, for whatever was pulled that way. */
  protected toward(s: Square) { const m = this.mid(s), h = this.plan.hole; return Math.atan2(h.y - m.y, h.x - m.x); }
  protected remembered() { this.fates = fatesOf(this.traces.map((t) => t.beat)); this.feeding = this.traces.length; if (!this.scenes.busy()) this.fed = this.feeding; }
  protected reset() { this.fx.clear(); this.waves.clear(); this.dent = this.vortex = null; this.heat = 1; this.cold = 0; this.lost = new Set(); this.fed = this.feeding = 0; }

  // ------------------------------------------------------------------ what moves
  protected paintUnder(g: G, place: Place) {
    this.bend(g);
    this.sketch(g);
    for (const f of this.fx) if (f.under) { g.save(); f.draw(g, f.u); g.restore(); }
    void place;
  }
  /** Hole, planets and moon: they turn, so they are not in the still picture. The sheet lies in front of them. */
  private sketch(g: G) {
    const p = this.plan, { sheet } = p, h = this.hole, ratio = this.dpr * this.cam.k;
    g.save();
    const free = new Path2D(); free.rect(-this.W, -this.H, this.W * 3, this.H * 3); free.rect(sheet.x, sheet.y, sheet.w, sheet.h); g.clip(free, 'evenodd');
    if (this.cold) g.globalAlpha = 1 - this.cold * 0.75;
    // In a close view it keeps the map it has: a sharper one costs too much for something at the edge of the eye.
    const { x, y, k } = this.cam, seen = Math.abs(h.x - x) < this.W / 2 / k + h.R * 4.3 && Math.abs(h.y - y) < this.H / 2 / k + h.R * 3.6;
    if (seen) paintHole(g, h.x, h.y, h.R, p.lean, this.turned, this.heat * (1 - this.cold * 0.9), this.dpr);
    this.lingering(g, h, p.lean);
    for (const o of p.orbs) {
      const sun = Math.atan2(p.hole.y - o.y, p.hole.x - o.x), m = o.moon ? this.moonAt(o) : null;
      if (o.kind === 'ringed') rings(g, o.x, o.y, o.r, false);
      if (m?.far) this.paintMoon(g, m, o.r, sun);
      globe(g, o.id, o.kind, o.x, o.y, o.r, this.spin[o.id]!, this.dpr, sun);
      if (o.kind === 'ringed') rings(g, o.x, o.y, o.r, true);
      if (m && !m.far) this.paintMoon(g, m, o.r, sun);
    }
    g.restore();
  }
  protected moonAt(o: { x: number; y: number; r: number }) { const a = this.moon, u = Math.cos(a) * o.r * 3, v = Math.sin(a) * o.r * 1.05, l = -0.32; return { x: o.x + u * Math.cos(l) - v * Math.sin(l), y: o.y + u * Math.sin(l) + v * Math.cos(l), far: Math.sin(a) < 0 }; }
  private paintMoon(g: G, m: P, r: number, sun: number) {
    if (this.loose) return;
    const s = Math.max(2.2, r * 0.17);
    this.star(g, m.x, m.y, s, '#2c3042');
    g.save(); g.beginPath(); g.arc(m.x, m.y, s, 0, 7); g.clip(); this.star(g, m.x + Math.cos(sun) * s * 0.55, m.y + Math.sin(sun) * s * 0.55, s * 0.95, '#d9cfbd'); g.restore();
  }
  /** Nobody has ever been seen to fall in: seen from here they stand at the rim, small, red and slow, for ever. */
  protected shades() { return this.traces.filter((_, i) => this.fates[i] === 'hole').map((t, i) => ({ id: t.beat.capture!.id, type: t.beat.capture!.type, a: 2.5 + i * 1.13 })); }
  private lingering(g: G, h: { x: number; y: number; R: number }, lean: number) {
    for (const s of this.shades()) {
      const k = (h.R * 0.62) / 100, a = s.a + lean;
      g.save(); g.translate(h.x + Math.cos(a) * h.R * 0.86, h.y + Math.sin(a) * h.R * 0.86); g.rotate(a + Math.PI / 2); g.scale(k * 0.72, k); g.translate(-50, -84);
      g.fillStyle = '#c4532f'; g.globalAlpha = 0.85; g.fill(outline(s.type));
      g.restore();
    }
  }
  protected paintOver(g: G, _place: Place) { for (const f of this.fx) if (!f.under) { g.save(); f.draw(g, f.u); g.restore(); } }
  /** While time goes on in a scene, this draws; it is gone as soon as the scene ends or is skipped. */
  protected paint(s: Scene, t: number, dur: number, draw: (g: G, u: number) => void, under = false, ease: Ease = (u) => u) {
    const f: Fx = { draw, u: 0, under };
    s.tween(t, dur, (v, u) => { f.u = v; if (u >= 1) this.fx.delete(f); else this.fx.add(f); }, ease);
  }

  // ------------------------------------------------------------------ bending
  /** A ring runs out from a point, and everything it passes is moved a little: the picture itself, not a drawing on it. */
  protected wave(s: Scene, t: number, dur: number, from: () => P, high = 1, reach = 1) {
    if (this.calm) return;
    const w: Wave = { x: 0, y: 0, u: 0, far: 1, high: 0, wide: 1 };
    s.effect(t, () => { const { x, y } = from(); Object.assign(w, { x, y, far: Math.hypot(Math.max(x, this.W - x), Math.max(y, this.H - y)) * reach, high: this.place.cell * 0.14 * high, wide: this.place.cell * 1.8 }); });
    s.tween(t + 0.5, dur, (v, u) => { w.u = v; if (u >= 1 || !w.high) this.waves.delete(w); else this.waves.add(w); }, (u) => 1 - (1 - u) ** 1.35);
  }
  private shift(w: Wave, r: number) { const q = (r - w.u * (w.far + w.wide)) / w.wide; return Math.abs(q) >= 1 ? 0 : w.high * (1 - w.u) ** 0.55 * Math.sin(q * Math.PI) * Math.cos((q * Math.PI) / 2); }
  /** Where something at p is seen while waves pass. */
  protected carried(p: P): P {
    let { x, y } = p;
    for (const w of this.waves) { const dx = p.x - w.x, dy = p.y - w.y, r = Math.hypot(dx, dy) || 1, d = this.shift(w, r); x += (dx / r) * d; y += (dy / r) * d; }
    return { x, y };
  }
  /** How far something at `d` squares from the pit is drawn in (squares) and dragged round (radians). */
  private drag_(d: number, k: number) { const out = Math.max(0, 1 - d / FAR) ** 1.5; return { pull: 1.15 * k * Math.exp(-d / 2.6) * out, turn: -1.55 * k * Math.exp(-d / 1.7) * out }; }
  /** What is bent: the still picture; a scene may put something into it. */
  protected still(): HTMLCanvasElement { return this.ground; }
  protected stillKey() { return ''; }
  private bent: { pic: HTMLCanvasElement; key: string } | null = null;
  private bend(g: G) {
    const { waves, dent, vortex } = this;
    if (!waves.size && !dent && !vortex) return;
    const { k } = this.cam, S = this.dpr * k, X = (x: number) => this.dpr * (this.W / 2 + (x - this.cam.x) * k), Y = (y: number) => this.dpr * (this.H / 2 + (y - this.cam.y) * k), moved = vortex && Math.abs(vortex.k) > 0.002;
    if (this.ground.style.transform) return; // the camera travels: the still picture does not fit just now
    if (!vortex && this.bent) { this.bent.pic.width = 0; this.bent = null; }
    // In the held beat nothing changes: then the bent picture is kept.
    const key = moved ? this.stillKey() + [vortex.k, vortex.hole, this.cam.x, this.cam.y, k, this.ground.width].map((n) => n.toFixed(4)).join() : '';
    let pic = this.ground, to = g, f = 1;
    const fresh = moved && this.bent?.key !== key, held = !!vortex && vortex.k === 1;
    if (moved && fresh) {
      pic = this.still(); this.bent ??= { pic: document.createElement('canvas'), key };
      const b = this.bent; b.key = key;
      // While it moves a smaller picture will do; for the held beat it is made once, in full and in finer rings.
      f = held ? 1 : 0.55;
      const w = Math.ceil(pic.width * f), h = Math.ceil(pic.height * f);
      if (b.pic.width !== w || b.pic.height !== h) { b.pic.width = w; b.pic.height = h; }
      to = b.pic.getContext('2d')!; to.setTransform(f, 0, 0, f, 0, 0); to.drawImage(pic, 0, 0);
    }
    const ring = (cx: number, cy: number, r0: number, r1: number, by: number, turn = 0) => {
      const z = by, e = r1 / z + 2, sx = Math.max(0, cx - e), sy = Math.max(0, cy - e), sw = Math.min(pic.width, cx + e) - sx, sh = Math.min(pic.height, cy + e) - sy;
      if (sw <= 0 || sh <= 0) return;
      const g = to;
      g.save(); g.setTransform(f, 0, 0, f, 0, 0);
      g.beginPath(); g.arc(cx, cy, r1 + 0.6, 0, 7); if (r0 > 0.5) { g.moveTo(cx + r0, cy); g.arc(cx, cy, r0, 0, 7, true); } g.clip();
      if (turn) { g.translate(cx, cy); g.rotate(turn); g.translate(-cx, -cy); }
      g.drawImage(pic, sx, sy, sw, sh, cx + (sx - cx) * z, cy + (sy - cy) * z, sw * z, sh * z);
      g.restore();
    };
    for (const w of waves) {
      const mid = w.u * (w.far + w.wide), n = this.host.quality() ? (this.dpr > 2 ? 26 : 40) : 18;
      for (let i = 0; i < n; i++) {
        const r0 = mid + w.wide * ((i / n) * 2 - 1), r1 = mid + w.wide * (((i + 1) / n) * 2 - 1), r = (r0 + r1) / 2;
        if (r1 < 3 || r0 > w.far) continue;
        const d = this.shift(w, Math.max(1, r)), z = r / Math.max(1, r - d);
        if (Math.abs(d) > 0.15 && z > 0.5 && z < 2) ring(X(w.x), Y(w.y), Math.max(0, r0) * S, r1 * S, z);
      }
    }
    if (fresh && vortex) {
      const c = this.mid(vortex.square), { cell } = this.place, n = held ? 130 : this.host.quality() ? (this.dpr > 2 ? 44 : 84) : 30, from = vortex.hole * 0.9;
      // Thin rings where the picture is twisted most. Whole discs from the outside in: a round clip costs little, a ring costs a mask.
      for (let i = n - 1; i >= 0; i--) {
        const r0 = from + (FAR - from) * (i / n) ** 1.45, r1 = from + (FAR - from) * ((i + 1) / n) ** 1.45, d = (r0 + r1) / 2, { pull, turn } = this.drag_(d, vortex.k);
        ring(X(c.x), Y(c.y), 0, r1 * cell * S, d / Math.max(0.05, d + pull), turn);
      }
    }
    if (moved && this.bent) { to = g; f = 1; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.bent.pic, 0, 0, this.ground.width, this.ground.height); g.restore(); }
    if (dent && dent.deep > 0.004) {
      const c = this.spot(dent), far = this.place.cell * 1.75, n = 15;
      for (let i = n - 1; i >= 0; i--) { const r0 = (i / n) * far, r1 = ((i + 1) / n) * far, r = (r0 + r1) / 2, d = -dent.deep * this.place.cell * Math.sin((r / far) * Math.PI); ring(X(c.x), Y(c.y), r0 * S, r1 * S, r / (r - d)); }
    }
    // Marks are drawn before this and would be lost under the bent picture.
    if (this.marks && !this.result) this.paintMarks(g, this.marks, this.place, (s) => this.corner(s));
  }
  protected paintActor(g: G, place: Place, a: Actor) {
    const v = this.vortex;
    if (v && a.square !== v.square && Math.abs(v.k) > 0.002) {
      // Drawn along with the sheet, and out in length towards the hole.
      const c = this.mid(v.square), p = this.spot(a), { cell } = place, d = Math.hypot(p.x - c.x, p.y - c.y) / cell;
      if (d < FAR) {
        const { pull, turn } = this.drag_(d, v.k), at = Math.atan2(p.y - c.y, p.x - c.x) + turn, far = Math.max(Math.min(d, 1), d - pull) * cell, long = 0.42 * v.k * Math.exp(-d / 1.7);
        g.save(); g.translate(c.x + Math.cos(at) * far, c.y + Math.sin(at) * far); g.rotate(at); g.scale(1 + long, 1 - long * 0.55); g.rotate(-at + turn * 0.6); g.translate(-p.x, -p.y); super.paintActor(g, place, a); g.restore();
        return;
      }
    }
    if (!this.waves.size) return super.paintActor(g, place, a);
    const p = this.spot(a), q = this.carried(p);
    g.save(); g.translate(q.x - p.x, q.y - p.y); super.paintActor(g, place, a); g.restore();
  }

  // ------------------------------------------------------------------ marks: signs of the atlas
  protected paintMarks(g: G, m: Marks, { cell }: Place, box: (s: Square) => P) {
    const c = (s: Square) => { const b = box(s); return { x: b.x + cell / 2, y: b.y + cell / 2 }; };
    if (m.last) {
      g.fillStyle = 'rgba(244,214,158,.24)';
      for (const s of [m.last.from, m.last.to]) { const b = box(s); g.fillRect(b.x, b.y, cell, cell); }
      g.strokeStyle = 'rgba(250,226,180,.85)'; g.lineWidth = Math.max(1.2, cell * 0.024); g.lineCap = 'butt';
      const f = c(m.last.from); g.beginPath(); g.arc(f.x, f.y, cell * 0.13, 0, 7); g.stroke(); this.star(g, f.x, f.y, cell * 0.035, 'rgba(250,226,180,.9)');
      const b = box(m.last.to), i = cell * 0.04, l = cell * 0.2;
      g.beginPath(); for (const [x, y, sx, sy] of [[b.x + i, b.y + i, 1, 1], [b.x + cell - i, b.y + i, -1, 1], [b.x + i, b.y + cell - i, 1, -1], [b.x + cell - i, b.y + cell - i, -1, -1]] as const) { g.moveTo(x + sx * l, y); g.lineTo(x, y); g.lineTo(x, y + sy * l); } g.stroke();
    }
    if (m.selected) {
      const p = c(m.selected), b = box(m.selected);
      g.fillStyle = 'rgba(255,246,226,.2)'; g.fillRect(b.x, b.y, cell, cell);
      g.strokeStyle = '#fff6e2'; g.lineWidth = Math.max(1.6, cell * 0.036); g.beginPath(); g.arc(p.x, p.y, cell * 0.465, 0, 7); g.stroke();
      g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 36; i++) { const a = i * Math.PI / 18, k = i % 3 ? 0.435 : 0.41; g.moveTo(p.x + Math.cos(a) * cell * 0.45, p.y + Math.sin(a) * cell * 0.45); g.lineTo(p.x + Math.cos(a) * cell * k, p.y + Math.sin(a) * cell * k); } g.stroke();
    }
    for (const { square, capture } of m.targets) {
      const p = c(square);
      if (capture) {
        // The sign for a planetary nebula: a ring with four ticks.
        for (const [w, col] of [[0.1, 'rgba(12,18,36,.7)'], [0.05, '#fff6e2']] as const) {
          g.strokeStyle = col; g.lineWidth = cell * w; g.beginPath(); g.arc(p.x, p.y, cell * 0.41, 0, 7);
          for (const a of [0, 1, 2, 3]) { const x = Math.cos(a * Math.PI / 2), y = Math.sin(a * Math.PI / 2); g.moveTo(p.x + x * cell * 0.41, p.y + y * cell * 0.41); g.lineTo(p.x + x * cell * 0.49, p.y + y * cell * 0.49); }
          g.stroke();
        }
      } else { this.star(g, p.x, p.y, cell * 0.125, 'rgba(12,18,36,.6)'); this.star(g, p.x, p.y, cell * 0.09, '#fff6e2'); }
    }
    if (m.focus) { const b = box(m.focus); g.strokeStyle = LINE; g.lineWidth = Math.max(1.5, cell * 0.03); g.setLineDash([cell * 0.12, cell * 0.08]); g.strokeRect(b.x + 2, b.y + 2, cell - 4, cell - 4); g.setLineDash([]); }
    if (m.check) this.tight(g, c(m.check), 0.46);
  }
  /** The orbit that has closed round a king. */
  protected tight(g: G, p: P, k: number, light = 1) {
    const { cell } = this.place;
    for (const [w, c] of [[0.11, 'rgba(20,10,8,.75)'], [0.06, EMBER]] as const) {
      g.strokeStyle = c; g.lineWidth = cell * w; g.globalAlpha = light;
      g.beginPath(); g.ellipse(p.x, p.y, cell * k, cell * k * 0.93, 0, 0, 7); g.stroke();
    }
    g.lineWidth = 1.2; g.strokeStyle = '#ffd9b4'; g.beginPath(); g.ellipse(p.x, p.y, cell * k * 0.88, cell * k * 0.82, 0, 0, 7); g.stroke();
    g.globalAlpha = 1;
  }
  /** Lets time pass. */
  protected stir(k = 1) { if (!this.calm) this.flow = Math.max(this.flow, k); }
  protected fateOf(beat: Beat): Fate { return fatesOf([...this.traces.map((t) => t.beat).filter((b) => b.ply < beat.ply), beat]).at(-1)!; }
  protected swell(s: Scene, t: number, dur: number) { let from = 0; s.call(t, () => { from = this.fed; }); s.tween(t + 0.5, dur, (v) => { this.fed = from + (this.feeding - from) * v; }, inOut); }
}
