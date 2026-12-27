/** Everything that is heard: one brush, water, a seal, and now and then a plucked string. All made here. */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

/** A dark six-note row; phrases walk it in small steps and end where they may rest. */
const ROW = [73.42, 87.31, 98, 110, 130.81, 146.83, 174.61, 196, 220, 261.63, 293.66];

export class Sound {
  private bus?: { ctx: AudioContext; out: AudioNode; gain: GainNode; hiss: AudioBuffer; strings: Map<number, AudioBuffer> };
  private rest = 0;
  private step = 5;
  private chance = rng('strings');
  constructor(private readonly host: Host) {}

  private open() {
    const a = this.host.audio();
    if (!a) return null;
    if (this.bus?.ctx !== a.ctx || this.bus.out !== a.out) {
      this.dispose();
      const gain = a.ctx.createGain();
      gain.connect(a.out);
      const hiss = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate);
      const d = hiss.getChannelData(0);
      const r = rng('hiss');
      // White noise with the grain of paper in it: the level itself flickers.
      let tooth = 0.5;
      for (let i = 0; i < d.length; i++) {
        if (i % 90 === 0) tooth = tooth * 0.55 + r() * 0.45;
        d[i] = (r() * 2 - 1) * (0.35 + tooth);
      }
      this.bus = { ...a, gain, hiss, strings: new Map() };
      this.rest = a.ctx.currentTime + 5;
    }
    return this.bus!;
  }

  private noise(type: BiquadFilterType, from: number, to: number, q: number, level: number, attack: number, dur: number, wait = 0) {
    const b = this.open();
    if (!b) return;
    const t = b.ctx.currentTime + wait;
    const s = b.ctx.createBufferSource();
    s.buffer = b.hiss;
    s.loop = true;
    const f = b.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = b.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(b.gain);
    s.start(t, this.chance() * 1.5);
    s.stop(t + dur + 0.05);
  }
  private tone(type: OscillatorType, from: number, to: number, level: number, attack: number, dur: number, wait = 0) {
    const b = this.open();
    if (!b) return;
    const t = b.ctx.currentTime + wait;
    const o = b.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
    const g = b.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(b.gain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** A stroke on paper. weight 0 = one hair, 1 = the widest flat brush; ms = how long it takes. */
  brush(weight: number, ms: number, wait = 0) {
    const d = Math.max(0.07, ms / 1000);
    const high = 5200 - weight * 3300;
    this.noise('bandpass', high, high * 0.62, 0.8, 0.05 + weight * 0.1, d * 0.3, d, wait);
    if (weight > 0.5) this.noise('lowpass', 420, 180, 0.5, 0.12 * weight, d * 0.2, d * 1.1, wait);
  }
  /** A drop falls into water; size 0..1. */
  drop(size = 0.5, wait = 0) {
    const f = 1150 - size * 620 + this.chance() * 90;
    this.tone('sine', f, f * 2.1, 0.1 + size * 0.06, 0.004, 0.13 + size * 0.08, wait);
    this.tone('sine', f * 0.52, f * 0.8, 0.035, 0.01, 0.24, wait + 0.055);
  }
  /** Water creeping through paper. */
  bloom(size = 0.5) { this.noise('lowpass', 340 + size * 160, 130, 0.4, 0.05 + size * 0.05, 0.22, 1.1); }
  /** The scroll opens or closes. */
  roll(ms: number) {
    const d = ms / 1000;
    this.noise('bandpass', 700, 1500, 0.5, 0.075, d * 0.35, d);
    this.noise('lowpass', 190, 90, 0.6, 0.2, d * 0.3, d);
    this.knock(0.35, d);
  }
  knock(weight: number, wait = 0) {
    this.tone('sine', 150 - weight * 70, 52, 0.12 + weight * 0.26, 0.005, 0.16 + weight * 0.12, wait);
    this.noise('lowpass', 900, 200, 0.5, 0.05 + weight * 0.08, 0.004, 0.07, wait);
  }
  /** Stone on paper: a press, a held breath, the paste letting go. */
  seal(wait = 0) {
    this.knock(1, wait);
    this.noise('bandpass', 2400, 3600, 2, 0.05, 0.05, 0.16, wait + 0.34);
  }

  private string(freq: number, level: number, wait: number) {
    const b = this.open();
    if (!b) return;
    let buffer = b.strings.get(freq);
    if (!buffer) {
      // A struck string: noise going round in a loop that loses its edges.
      const rate = b.ctx.sampleRate;
      buffer = b.ctx.createBuffer(1, Math.floor(rate * 3.4), rate);
      const d = buffer.getChannelData(0);
      const n = Math.round(rate / freq);
      const r = rng(freq);
      let soft = 0;
      for (let i = 0; i < n; i++) d[i] = soft = soft * 0.62 + (r() * 2 - 1) * 0.38;
      for (let i = n; i < d.length; i++) d[i] = (d[i - n]! * 0.5 + d[i - n + 1]! * 0.5) * 0.9965;
      for (let i = 1; i <= 2000; i++) d[d.length - i]! *= i / 2000;
      b.strings.set(freq, buffer);
    }
    const s = b.ctx.createBufferSource();
    s.buffer = buffer;
    const f = b.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1500;
    const g = b.ctx.createGain();
    g.gain.value = level;
    s.connect(f).connect(g).connect(b.gain);
    s.start(b.ctx.currentTime + wait);
  }
  /** One long bowed note, far away. */
  bow(index: number, seconds: number, level = 0.035) {
    const f = ROW[index]!;
    for (const [m, l] of [[1, 1], [1.004, 0.8], [2.001, 0.22]] as const) this.tone('triangle', f * m, f * m, level * l, seconds * 0.45, seconds);
  }
  /** Music follows the tension by leaving shorter rests, never by getting louder. */
  phrase(tension: number, force = false) {
    const b = this.open();
    if (!b || (!force && b.ctx.currentTime < this.rest)) return;
    const n = force ? 3 : 1 + Math.floor(this.chance() * (1.6 + tension * 2.6));
    let at = 0.25;
    for (let i = 0; i < n; i++) {
      this.step = Math.max(1, Math.min(9, this.step + Math.round((this.chance() - 0.5) * 4)));
      this.string(ROW[this.step]!, 0.34 - i * 0.03, at);
      at += (0.42 + this.chance() * 0.9) * (1.3 - tension * 0.55);
    }
    if (tension > 0.45 && this.chance() < 0.55) this.bow(this.step > 5 ? 3 : 0, 4.5);
    this.rest = b.ctx.currentTime + at + 26 - tension * 15 + this.chance() * 9;
  }

  dispose() {
    this.bus?.gain.disconnect();
    this.bus = undefined;
  }
}
