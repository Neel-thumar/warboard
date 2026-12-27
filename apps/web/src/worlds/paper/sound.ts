/**
 * A paper theatre and its band, made of noise and sines. Effects are card, folds, tears and scissors; the
 * band is a music box, a toy piano and a bowed saw, who play a short phrase and then listen for a while.
 */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

export type Noise =
  | 'tap' | 'clop' | 'thud' | 'slap' | 'poke' | 'fold' | 'crumple' | 'tear' | 'snip' | 'slot' | 'flutter' | 'whoosh' | 'stamp' | 'boing' | 'knock'
  | 'splash' | 'pluck' | 'gasp' | 'alarm' | 'bell' | 'reveal' | 'pin' | 'tape' | 'page' | 'click' | 'squeak';

type Out = { ctx: AudioContext; out: AudioNode };
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  private bus: { ctx: AudioContext; out: AudioNode; fx: GainNode; band: GainNode; hall: ConvolverNode; hiss: AudioBuffer } | null = null;
  private readonly r = rng('sound');
  private next = 0;
  private phrase = -1;
  private playing = 0;
  constructor(private readonly host: Host) {}

  private open() {
    const a: Out | null = this.host.audio();
    if (!a) {
      this.close();
      return null;
    }
    if (this.bus && this.bus.ctx === a.ctx && this.bus.out === a.out) return this.bus;
    this.close();
    const { ctx, out } = a;
    const fx = ctx.createGain();
    const band = ctx.createGain();
    band.gain.value = 0.5;
    const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    const r = rng('hiss');
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    // A small wooden room.
    const room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.9), ctx.sampleRate);
    for (const c of [0, 1]) {
      const w = room.getChannelData(c);
      for (let i = 0; i < w.length; i++) w[i] = (r() * 2 - 1) * (1 - i / w.length) ** 4 * (i < 400 ? i / 400 : 1);
    }
    const hall = ctx.createConvolver();
    hall.buffer = room;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    fx.connect(out);
    band.connect(out);
    fx.connect(hall);
    band.connect(hall);
    hall.connect(wet).connect(out);
    this.bus = { ctx, out, fx, band, hall, hiss };
    this.next = ctx.currentTime + 2.5;
    return this.bus;
  }
  private close() {
    if (!this.bus) return;
    const { fx, band, hall } = this.bus;
    for (const n of [fx, band, hall]) n.disconnect();
    this.bus = null;
  }
  dispose() { this.close(); }

  // -------------------------------------------------------------------------------------------- effects
  /** x: -4 .. 4, where on the page it happens. */
  play(name: Noise, x = 0, level = 1) {
    const b = this.open();
    if (!b || b.ctx.state !== 'running') return;
    const { ctx } = b;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, x / 6));
    const g = ctx.createGain();
    g.gain.value = Math.min(1.5, level) * 0.8;
    pan.connect(g).connect(b.fx);
    const t0 = ctx.currentTime + 0.005;
    const v = 0.92 + this.r() * 0.16;
    /** Filtered noise: the voice of paper. */
    const hiss = (t: number, dur: number, f: number, f2: number, q: number, amp: number, attack = 0.003, type: BiquadFilterType = 'bandpass') => {
      const n = ctx.createBufferSource();
      n.buffer = b.hiss;
      const w = ctx.createBiquadFilter();
      w.type = type;
      w.Q.value = q;
      w.frequency.setValueAtTime(f * v, t0 + t);
      w.frequency.exponentialRampToValueAtTime(f2 * v, t0 + t + dur);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t0 + t);
      e.gain.linearRampToValueAtTime(amp, t0 + t + attack);
      e.gain.exponentialRampToValueAtTime(0.0004, t0 + t + dur);
      n.connect(w).connect(e).connect(pan);
      n.start(t0 + t, this.r() * 0.7, dur + 0.05);
    };
    const tone = (t: number, dur: number, f: number, f2: number, amp: number, type: OscillatorType = 'sine', attack = 0.002) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f * v, t0 + t);
      o.frequency.exponentialRampToValueAtTime(f2 * v, t0 + t + dur);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0.0001, t0 + t);
      e.gain.linearRampToValueAtTime(amp, t0 + t + attack);
      e.gain.exponentialRampToValueAtTime(0.0004, t0 + t + dur);
      o.connect(e).connect(pan);
      o.start(t0 + t);
      o.stop(t0 + t + dur + 0.02);
    };
    const grains = (from: number, dur: number, n: number, lo: number, hi: number, amp: number) => {
      for (let i = 0; i < n; i++) {
        const u = (i + this.r() * 0.8) / n;
        hiss(from + u * dur, 0.012 + this.r() * 0.02, lo + this.r() * (hi - lo), lo, 2.5, amp * (0.4 + this.r() * 0.6), 0.001);
      }
    };
    switch (name) {
      case 'tap': hiss(0, 0.05, 1500, 600, 1.2, 0.5); tone(0, 0.06, 240, 130, 0.28); break;
      case 'clop': tone(0, 0.07, 620, 420, 0.3, 'triangle'); hiss(0, 0.04, 1100, 700, 3, 0.4); tone(0.055, 0.06, 480, 330, 0.18, 'triangle'); break;
      case 'thud': tone(0, 0.2, 120, 46, 0.7); hiss(0, 0.12, 420, 120, 0.8, 0.6); hiss(0.02, 0.09, 2400, 900, 0.8, 0.12); break;
      case 'slap': hiss(0, 0.09, 2600, 500, 0.7, 0.85, 0.001); tone(0, 0.09, 190, 80, 0.4); break;
      case 'poke': hiss(0, 0.03, 3000, 1200, 1.5, 0.6, 0.001); tone(0, 0.05, 420, 200, 0.22, 'triangle'); break;
      case 'fold': hiss(0, 0.13, 1200, 5200, 1, 0.32, 0.05); hiss(0.12, 0.03, 4200, 2000, 1.4, 0.6, 0.001); break;
      case 'crumple': grains(0, 0.24, 15, 1400, 6500, 0.75); break;
      case 'tear': hiss(0, 0.12, 1800, 2400, 0.9, 0.16, 0.05); grains(0.02, 0.36, 24, 1800, 7000, 0.7); hiss(0.14, 0.26, 2200, 5200, 0.7, 0.42, 0.05); break;
      case 'snip': hiss(0, 0.07, 5200, 7600, 3, 0.4, 0.03); hiss(0.075, 0.02, 6500, 5000, 2, 0.7, 0.001); tone(0.075, 0.09, 3300, 3100, 0.07); break;
      case 'slot': hiss(0, 0.24, 700, 1700, 1.1, 0.3, 0.05); hiss(0.05, 0.2, 3600, 2200, 1, 0.1, 0.04); break;
      case 'flutter': for (let i = 0; i < 5; i++) hiss(i * 0.055, 0.05, 1500 + i * 160, 800, 1, 0.24 * (1 - i * 0.14), 0.014); break;
      case 'whoosh': hiss(0, 0.32, 380, 1600, 0.9, 0.42, 0.14); break;
      case 'stamp': tone(0, 0.16, 150, 62, 0.8); hiss(0, 0.06, 1200, 300, 0.8, 0.8, 0.001); hiss(0.16, 0.05, 900, 1800, 2, 0.16, 0.02); break;
      case 'boing': for (let i = 0; i < 5; i++) tone(i * 0.07, 0.11, 190 + i * 42, 330 + i * 52, 0.3 * (1 - i * 0.17), 'triangle', 0.008); break;
      case 'knock': tone(0, 0.08, 300, 190, 0.6); hiss(0, 0.03, 900, 500, 2, 0.5, 0.001); break;
      case 'splash': hiss(0, 0.3, 900, 2800, 0.8, 0.26, 0.06); hiss(0.24, 0.34, 2200, 700, 0.8, 0.18, 0.08); break;
      case 'pluck': for (const [i, n] of [81, 83, 86, 88].entries()) tone(i * 0.05, 0.16, hz(n), hz(n), 0.13, 'triangle'); break;
      case 'gasp': hiss(0, 0.2, 700, 2600, 1.6, 0.4, 0.13); this.bell(b, t0 + 0.14, 87, 0.13); this.bell(b, t0 + 0.24, 84, 0.13); break;
      case 'alarm': for (const [i, n] of [87, 84, 87, 84].entries()) this.bell(b, t0 + i * 0.12, n, 0.16); break;
      case 'bell': this.bell(b, t0, 55, 0.34 * level, 2.8); this.bell(b, t0 + 0.02, 62, 0.1 * level, 2); break;
      case 'reveal': for (const [i, n] of [67, 71, 74, 79, 83, 86, 91].entries()) this.bell(b, t0 + i * 0.075, n, 0.17, 1.8); break;
      case 'pin': tone(0, 0.05, 2600, 2300, 0.16); hiss(0, 0.02, 4000, 3000, 2, 0.4, 0.001); this.bell(b, t0 + 0.09, 91, 0.12); break;
      case 'tape': grains(0, 0.24, 30, 2600, 4200, 0.42); hiss(0.25, 0.04, 2400, 900, 1, 0.4, 0.001); break;
      case 'page': hiss(0, 0.75, 500, 2600, 0.7, 0.42, 0.4); hiss(0.6, 0.2, 3000, 700, 0.8, 0.4, 0.05); break;
      case 'click': hiss(0, 0.012, 3200, 2400, 3, 0.9, 0.001); tone(0, 0.03, 900, 700, 0.2); hiss(0.05, 0.012, 2200, 1800, 3, 0.4, 0.001); break;
      case 'squeak': tone(0, 0.07, 2300, 3100, 0.12, 'sine', 0.01); tone(0.1, 0.06, 2700, 3400, 0.1, 'sine', 0.01); break;
    }
  }
  /** One note for a touch: every tree in the margins has its own. */
  note(i: number) {
    const b = this.open();
    if (b?.ctx.state === 'running') this.bell(b, b.ctx.currentTime + 0.005, [67, 69, 71, 74, 76, 79, 81, 83][i % 8]!, 0.3, 1.8);
  }

  // ------------------------------------------------------------------------------------------- the band
  /** Music box: a comb tooth with its two bright partials. */
  private bell(b: NonNullable<Sound['bus']>, t: number, n: number, amp: number, dur = 1.4, out: AudioNode = b.fx) {
    const f = hz(n);
    for (const [k, a, d] of [[1, 1, 1], [2.01, 0.28, 0.6], [5.41, 0.12, 0.16]] as const) this.voice(b, t, dur * d, f * k, amp * a, 'sine', 0.002, out);
  }
  private piano(b: NonNullable<Sound['bus']>, t: number, n: number, amp: number) {
    const f = hz(n);
    for (const [k, a, d] of [[1, 1, 0.7], [2.76, 0.32, 0.22], [5.4, 0.16, 0.09]] as const) this.voice(b, t, d, f * k, amp * a, k === 1 ? 'triangle' : 'sine', 0.003, b.band);
  }
  private saw(b: NonNullable<Sound['bus']>, t: number, from: number, to: number, dur: number, amp: number) {
    const { ctx } = b;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(hz(from), t);
    o.frequency.setTargetAtTime(hz(to), t + dur * 0.12, 0.09);
    const wob = ctx.createOscillator();
    wob.frequency.value = 5.4;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(hz(to) * 0.013, t + dur * 0.5);
    wob.connect(depth).connect(o.frequency);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(amp, t + dur * 0.35);
    e.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(e).connect(b.band);
    o.start(t);
    wob.start(t);
    o.stop(t + dur + 0.05);
    wob.stop(t + dur + 0.05);
  }
  private voice(b: NonNullable<Sound['bus']>, t: number, dur: number, f: number, amp: number, type: OscillatorType, attack: number, out: AudioNode) {
    const o = b.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const e = b.ctx.createGain();
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(amp, t + attack);
    e.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    o.connect(e).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /**
   * Called from every frame of the world, at least once a second. Writes one phrase ahead of time and then
   * keeps quiet: for long when the game is quiet, for a bar or two when it is not. The ending has its own.
   */
  tick(tension: number, over: '' | 'won' | 'drawn') {
    const b = this.open();
    if (!b || b.ctx.state !== 'running') return;
    const now = b.ctx.currentTime;
    if (over && this.playing !== 2) {
      this.playing = 2;
      this.next = Math.max(now + 0.3, this.next - 2);
    }
    if (!over) this.playing = 1;
    if (now < this.next - 0.5) return;
    const start = Math.max(this.next, now + 0.1);
    const minor = over ? over === 'won' : tension > 0.42;
    const beat = over ? 0.52 : 0.46 - tension * 0.14;
    let i = Math.floor(this.r() * PHRASES.length);
    if (i === this.phrase) i = (i + 1) % PHRASES.length;
    this.phrase = i;
    const tune = over ? LULLABY : PHRASES[i]!;
    const flat = (n: number) => (minor && !over && (n % 12 === 11 || n % 12 === 4) ? n - 1 : n);
    let t = start;
    let k = 0;
    for (const [n, d] of tune) {
      // A cheap music box: some teeth are late, and it slows down when the spring runs out.
      const tired = 1 + 0.35 * Math.max(0, k / tune.length - 0.7) * (over ? 3 : 1);
      if (n) this.bell(b, t + this.r() * 0.018, flat(n + (tension > 0.7 ? 0 : 12)), 0.26, 1.7, b.band);
      t += d * beat * tired;
      k++;
    }
    const bars = Math.round((t - start) / (beat * 3));
    if (tension > 0.22 || over) for (let m = 0; m < bars; m++) {
      const root = [43, 48, 50, 43][m % 4]! + 12;
      this.piano(b, start + m * 3 * beat, root, 0.2);
      if (tension > 0.35) for (const o of [1, 2]) this.piano(b, start + (m * 3 + o) * beat, flat(root + (o === 1 ? 7 : 16)), 0.1);
    }
    if (tension > 0.5 || over) this.saw(b, start + beat * 3, flat(74), flat(over ? 79 : 71), beat * 6, 0.08);
    if (tension > 0.72 && !over) for (let m = 0; m < bars * 3; m++) this.piano(b, start + m * beat, m % 3 ? 91 : 86, 0.035);
    const rest = over ? 9 + this.r() * 8 : 5 + (1 - tension) * 13 + this.r() * 6;
    this.next = t + rest;
  }
}
type Tune = [note: number, beats: number][];
/** In G, in three. Written for this book. */
const PHRASES: Tune[] = [
  [[67, 1], [71, 1], [74, 1], [72, 2], [69, 1], [66, 1], [69, 1], [72, 1], [71, 3]],
  [[74, 1.5], [76, 0.5], [74, 1], [71, 2], [67, 1], [69, 1], [71, 1], [72, 1], [69, 2], [0, 1], [67, 3]],
  [[79, 1], [78, 1], [74, 1], [76, 2], [72, 1], [74, 1], [71, 1], [67, 1], [69, 3]],
  [[62, 1], [67, 1], [69, 1], [71, 1], [0, 1], [71, 1], [72, 1], [71, 0.5], [69, 0.5], [67, 1], [66, 2], [0, 1], [67, 3]],
  [[71, 1], [71, 1], [74, 1], [79, 2], [76, 1], [74, 1], [72, 1], [69, 1], [67, 3]],
];
const LULLABY: Tune = [[74, 2], [71, 1], [67, 2], [69, 1], [71, 1], [72, 1], [69, 1], [67, 3], [0, 1], [62, 1], [66, 1], [67, 3], [79, 3]];
