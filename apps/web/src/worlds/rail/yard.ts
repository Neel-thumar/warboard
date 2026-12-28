/** The margin of the map between two moves: a clock, a compass, a ferry, a pigeon, a lever, a ticket. One small thing at a time. */
import type { G } from '../kit/flat';
import { clamp, inOut, linear, mix, outBack, outQuad, ring, rng, type Scene } from '../kit/timeline';
import { LEGEND } from './map';
import { ticket } from './finale';
import { Track, drawTrain } from './net';
import { INK, OCHRE, RED } from './pieces';
import { clockFace, compass, ferry, pigeon } from './things';
import { SAYS } from './voice';
import type { RailWorld } from './world';

export const SECRETS: Record<string, string> = {
  ontime: 'Touch nothing for one whole minute. Something will be punctual.',
  pigeon: 'Somebody small is walking to her train. She must not be hurried.',
  ticket: 'A ticket has room for more than one hole.',
  points: 'One lever on the map is not printed. Throw it, and wait for the small train.',
  oats: 'Even an iron horse is hungry, if one keeps asking.',
  compass: 'North is only a habit. Three turns will cure it.',
};
type Thing = 'clock' | 'compass' | 'ticket' | 'ferry' | 'pigeon' | 'points' | 'halt' | 'title' | `legend${number}`;
/** Walks the pigeon needs from one end of the platform to the other. */
const WALKS = 6;

export class Yard {
  private slept = 0;
  private left = 5000;
  /** ms without anybody touching anything. */
  private still = 0;
  private sec = 0;
  private stopped = false;
  private readonly r = rng('yard');
  private readonly counts = new Map<string, number>();
  private readonly told = new Set<string>();
  private needle = 0; private turns = 0;
  private holes: [number, number][] = [];
  private ferry = 0.5; private ferryWay = 1;
  private thrown = 0;
  private train: { d: number; into: boolean } | null = null;
  private pigeon = { at: 0, step: 0, fly: 0, gone: false };
  /** Extra minutes on the clock while its hands are being pushed. */
  private spin = 0;
  private due = 0;
  constructor(private readonly w: RailWorld) {}

  /** A new position: scenes are gone, but what somebody has done to the map stays. */
  reset() { this.train = null; this.stopped = false; this.spin = 0; this.pigeon.step = this.pigeon.fly = 0; }
  stop() { this.stopped = true; this.w.dirty = true; }
  count(id: string) { const n = (this.counts.get(id) ?? 0) + 1; this.counts.set(id, n); return n; }
  /** Said once only: the small train ends in the siding all evening. */
  find(secret: string, line: string) { if (this.told.has(secret)) return; this.told.add(secret); this.w.host.found(secret); this.w.host.say(line); }
  /** Woken before the sleep was over: it is not counted. */
  woken(touched = false) { this.slept = 0; if (touched) this.still = 0; }

  // ------------------------------------------------------------------ time
  live(dt: number, moving: boolean): number {
    const { w } = this, time = dt + this.slept;
    this.slept = 0;
    if (w.result || w.calm) return Infinity;
    if (w.busy()) { this.left = Math.max(this.left, 2500); return Infinity; }
    // The hand runs a little fast, and waits at the top for the minute to catch up.
    const before = this.sec;
    this.sec = (this.sec + time / 1000) % 60;
    this.still += time;
    if (this.sec < before && this.still > 60000) { this.onTime(); this.still = -120000; }
    if ((this.left -= time) <= 0) { this.left = 6000 + this.r() * 6000; this.idle(); }
    const wait = Math.max(40, Math.min(this.left, 1000 - (this.sec % 1) * 1000));
    // After a sleep the runner tells us only about its last moment, so the sleep is counted here.
    this.slept = moving ? 0 : wait;
    return wait;
  }
  private idle() {
    const { plan } = this.w, can: (() => void)[] = [() => this.fidget(), () => this.fidget()];
    if (plan.line) can.push(() => this.runTrain());
    if (plan.ferry) can.push(() => this.cross(3800));
    if (plan.pigeon && !this.pigeon.gone) can.push(() => this.walk(), () => this.walk());
    can[Math.floor(this.r() * can.length)]!();
  }
  /** One of them does something small, without leaving its place. */
  private fidget() {
    const all = [...this.w.actors.values()], a = all[Math.floor(this.r() * all.length)];
    if (!a) return;
    const s = this.w.ambient();
    if (a.type === 'p' || a.type === 'r' || a.type === 'q') { s.call(0, () => { a.own.act = 1; }); s.call(1100, () => { a.own.act = 0; }); }
    else if (a.type === 'b') { s.call(0, () => { a.own.act = 1; }); s.call(700, () => { a.own.act = 0; }); }
    else s.tween(0, 900, (v, u) => { a.lean = u >= 1 ? 0 : v * 0.045; }, ring(1.5, 1.5));
  }
  private walk() {
    const p = this.pigeon, from = p.at;
    if (p.fly) return;
    const s = this.w.ambient();
    s.tween(0, 1700, (_, u) => { const k = Math.floor(u * 6) + outQuad(u * 6 % 1); p.at = from + (Math.min(6, k) / 6) / WALKS; p.step = u >= 1 ? 0 : u * 6 % 1; }, linear);
    if (from + 1 / WALKS > 0.99) s.call(1750, () => this.boards(s));
  }
  /** Nobody hurried her. A train stops, just for her. */
  private boards(s: Scene) {
    this.pigeon.at = 1;
    s.tween(1760, 900, (v) => { this.pigeon.fly = v; }, inOut);
    s.call(2670, () => { this.pigeon.gone = true; this.pigeon.fly = 0; this.w.sound.whistle(0.3, 1.3); this.find('pigeon', SAYS.pigeon); this.runTrain(); });
  }
  private onTime() { this.w.sound.chime(); this.runTrain(); this.find('ontime', SAYS.ontime); }
  private cross(ms: number) { const f = this.ferry, to = f > 0.5 ? 0.06 : 0.94; this.ferryWay = to > f ? 1 : -1; this.w.ambient().tween(0, ms, (v) => { this.ferry = mix(f, to, v); }, inOut); }
  private runTrain() {
    const { line, siding } = this.w.plan;
    if (!line || this.train) return;
    const into = this.thrown > 0.5 && !!siding, cell = this.w.place.cell, s = this.w.ambient();
    const t: { d: number; into: boolean } = (this.train = { d: 0, into }), way = this.way(into), end = into ? way.length : way.length + cell * 1.6;
    s.tween(0, Math.max(2600, end * 5), (v) => { t.d = v * end; }, into ? outQuad : linear);
    if (into) { s.call(Math.max(2600, end * 5) + 60, () => this.find('points', SAYS.points)); s.tween(Math.max(2600, end * 5) + 1500, 500, () => {}, linear); }
    s.call(s.end + 1, () => { if (this.train === t) this.train = null; });
  }
  private way(into: boolean) {
    const { line, siding, points } = this.w.plan;
    if (!into || !siding) return line!;
    const pts = [];
    for (const p of line!.pts) { if (Math.hypot(p.x - points!.x, p.y - points!.y) < 1 || (this.w.plan.kind === 'tall' ? p.x > points!.x : p.y > points!.y)) break; pts.push(p); }
    return new Track([...pts, ...siding.pts]);
  }

  // ------------------------------------------------------------------ touch
  hit(x: number, y: number): Thing | null {
    const p = this.w.plan, near = (q: { x: number; y: number } | null, r: number) => !!q && Math.hypot(x - q.x, y - q.y) < Math.max(r, 20), inn = (b: { x: number; y: number; w: number; h: number } | null, m = 4) => !!b && x > b.x - m && y > b.y - m && x < b.x + b.w + m && y < b.y + b.h + m;
    if (p.pigeon && !this.pigeon.gone && near(this.bird(), p.pigeon.s)) return 'pigeon';
    if (near(p.clock, p.clock?.r ?? 0)) return 'clock';
    if (near(p.compass, p.compass?.r ?? 0)) return 'compass';
    if (inn(p.ticket)) return 'ticket';
    if (p.points && near(this.lever(), 22)) return 'points';
    if (p.ferry && near(this.ship(), this.w.place.cell * 0.4)) return 'ferry';
    if (p.legend && inn(p.legend)) { const i = Math.floor((y - p.legend.y) / p.legend.row); return p.legend.rows[i] === undefined ? null : `legend${p.legend.rows[i]}`; }
    if (p.halts.some((h) => h.name && near({ x: h.x + (h.below ? 0 : h.side * 26), y: h.y }, 24))) return 'halt';
    return inn(p.title) ? 'title' : null;
  }
  touch(x: number, y: number): boolean {
    const what = this.hit(x, y), { w } = this, snd = w.sound;
    if (!what) return false;
    const s = w.ambient(), calm = w.calm;
    w.dirty = true;
    if (what === 'clock') {
      snd.whirr();
      if (!this.stopped) s.tween(0, calm ? 1 : 1500, (v) => { this.spin = v >= 1 ? 0 : v * 720; }, inOut);
      s.effect(calm ? 10 : 1500, () => snd.bell(1, 0.4));
      if (this.count('clock') % 2) w.host.say(SAYS.clock);
    } else if (what === 'compass') {
      const from = this.needle, n = ++this.turns, to = n % 4 === 3 ? this.toKing() : from + 1.7 + this.r() * 2.6;
      snd.whirr(); s.tween(0, calm ? 1 : 1900, (v) => { this.needle = mix(from, to + (to < from ? Math.PI * 4 : 0), v); }, outBack(1.2));
      if (n % 4 === 3) s.call(calm ? 2 : 1910, () => this.find('compass', SAYS.compass));
    } else if (what === 'ticket') {
      const b = w.plan.ticket!, h: [number, number] = [clamp((x - b.x) / b.w, 0.1, 0.9), clamp((y - b.y) / b.h, 0.12, 0.88)];
      snd.punch();
      if (this.holes.length < 24) this.holes.push(h);
      s.tween(0, 160, (_, u) => { this.due = u >= 1 ? 0 : Math.sin(Math.PI * u); }, linear);
      const n = this.holes.length;
      if (n === 5) this.find('ticket', SAYS.ticket); else if (n === 1) w.host.say(SAYS.punched);
    } else if (what === 'points') {
      const from = this.thrown, to = from > 0.5 ? 0 : 1;
      snd.arm(); s.tween(0, calm ? 1 : 260, (v) => { this.thrown = mix(from, to, v); }, outBack(1.4));
      if (this.count('points') === 1) w.host.say(SAYS.lever);
      s.call(900, () => { if (!calm) this.runTrain(); });
    } else if (what === 'ferry') { snd.horn(); if (calm) { this.ferry = this.ferry > 0.5 ? 0.06 : 0.94; } else this.cross(2400); if (this.count('ferry') % 3 === 1) w.host.say(SAYS.ferry); }
    else if (what === 'pigeon') this.shoo(s);
    else if (what === 'halt') { snd.chime(); if (!calm) this.runTrain(); w.host.say(SAYS.halts[(this.count('halt') - 1) % SAYS.halts.length]!); }
    else if (what === 'title') { snd.flap(9); w.host.say(SAYS.title); }
    else {
      // One kind of line steps forward, the others wait in the paper.
      const i = Number(what.slice(6)), type = i < 6 ? LEGEND[i]![0] : i === 6 ? 'w' : i === 7 ? 'b' : null;
      snd.relay(0.6);
      if (!type) { w.host.say(SAYS.closed(w.past.filter((b) => b.capture).length)); return true; }
      s.call(0, () => { w.focus = { type, k: 0 }; });
      s.tween(1, 260, (v) => { if (w.focus?.type === type) w.focus.k = v; }, linear);
      s.tween(2600, 500, (v, u) => { if (w.focus?.type === type) { w.focus.k = 1 - v; if (u >= 1) w.focus = null; } }, linear);
    }
    return true;
  }
  /** She flies back to the beginning, and is offended. */
  private shoo(s: Scene) {
    const p = this.pigeon, from = p.at;
    this.w.sound.coo();
    if (this.w.calm) { p.at = 0; return; }
    s.tween(0, 1100, (v, u) => { p.fly = u >= 1 ? 0 : Math.sin(Math.PI * u); p.at = mix(from, 0, v); }, inOut);
    if (this.count('pigeon') % 2) this.w.host.say(SAYS.shoo);
  }
  private toKing() { const p = this.w.plan.compass!, last = this.w.past.at(-1), k = this.w.king(last?.color === 'w' ? 'b' : 'w'); if (!k) return 0; const c = this.w.at(k); return Math.atan2(c.y - p.y, c.x - p.x) + Math.PI / 2 + Math.PI * 4; }

  // ------------------------------------------------------------------ painting
  private bird() { const p = this.w.plan.pigeon!, { at, fly } = this.pigeon; return { x: mix(p.x0, p.x1, at), y: p.y - p.s * 0.5 - fly * p.s * 1.3 }; }
  private ship() { return this.w.plan.ferry!.at(this.w.plan.ferry!.length * this.ferry); }
  private lever() { const p = this.w.plan.points!; return this.w.plan.kind === 'tall' ? { x: p.x, y: p.y + 9 * this.w.plan.u } : { x: p.x - 15 * this.w.plan.u, y: p.y }; }

  paint(g: G) {
    const p = this.w.plan, { cell } = this.w.place, u = p.u;
    if (p.ferry) ferry(g, this.ship(), Math.min(cell, 60 * u) * 0.52, this.ferryWay);
    if (p.points) {
      const l = this.lever(), a = mix(-0.6, 0.6, this.thrown), h = 13 * u;
      g.save(); g.translate(l.x, l.y); g.fillStyle = INK; g.fillRect(-h * 0.45, -h * 0.12, h * 0.9, h * 0.3); g.rotate(a);
      g.strokeStyle = INK; g.lineWidth = 2.6 * u; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.stroke(); g.beginPath(); g.arc(0, -h, 3.2 * u, 0, 7); g.fillStyle = RED; g.fill(); g.lineWidth = 1.3; g.stroke(); g.restore();
    }
    if (this.train && p.line) { g.save(); g.beginPath(); g.rect(p.sheet.x, p.sheet.y, p.sheet.w, p.sheet.h); g.clip(); const t = this.way(this.train.into), size = Math.min(cell, 62 * u); if (this.train.d < t.length + size * 2) drawTrain(g, t, this.train.d, size, { n: 4, color: 'b', trim: OCHRE, long: 0.3, wide: 0.19, lamps: 'red' }, clamp((t.length + size * 1.4 - this.train.d) / (size * 0.4))); g.restore(); }
    if (p.ticket) {
      const b = p.ticket, d = this.due * 1.5;
      g.fillStyle = 'rgba(31,44,69,.16)'; g.beginPath(); g.roundRect(b.x + 2, b.y + 3, b.w, b.h, 4); g.fill();
      ticket(g, b.x, b.y + d, b.w, b.h, ['PLATFORM', 'ADMIT ONE', 'not transferable'], this.holes);
    }
    if (p.compass) compass(g, p.compass, this.needle);
    if (p.clock) {
      const { x, y, r } = p.clock;
      if (p.kind === 'wide') { g.strokeStyle = INK; g.lineWidth = Math.max(2, r * 0.09); for (const d of [-0.35, 0.35]) { g.beginPath(); g.moveTo(x + d * r, p.sheet.y - 5); g.lineTo(x + d * r, y - r * 0.9); g.stroke(); } }
      clockFace(g, x, y, r, Math.floor(this.minutes()) + this.spin, this.w.host.quality() > 0 && !this.w.calm ? this.sec : null);
    }
  }
  paintOver(g: G) { if (this.w.plan.pigeon && !this.pigeon.gone) pigeon(g, this.bird(), this.w.plan.pigeon.s, this.pigeon.step, this.pigeon.fly, this.w.time); }

  /** The evening passes with the game: from eight minutes to eleven, half a minute for every move. */
  minutes() { return 22 * 60 + 52 + Math.min(67, this.w.past.length / 2); }
}
