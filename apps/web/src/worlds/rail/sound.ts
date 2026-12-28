/** Rails, bells, paper and steam. Every sound is a short burst of noise and a few struck tones. */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

type Tone = { hz: number; level: number; dur: number; at?: number; to?: number; wave?: OscillatorType; soft?: number };
export class Sound {
  private bus?: { ctx: AudioContext; out: AudioNode; gain: GainNode; hiss: AudioBuffer };
  private readonly chance = rng('rails');
  constructor(private readonly host: Host) {}
  private open() {
    const a = this.host.audio();
    if (!a) return null;
    if (this.bus?.ctx !== a.ctx || this.bus.out !== a.out) {
      this.dispose();
      const gain = a.ctx.createGain(), hiss = a.ctx.createBuffer(1, a.ctx.sampleRate, a.ctx.sampleRate), d = hiss.getChannelData(0);
      gain.gain.value = 0.8; gain.connect(a.out);
      for (let i = 0; i < d.length; i++) d[i] = this.chance() * 2 - 1;
      this.bus = { ...a, gain, hiss };
    }
    return this.bus!;
  }
  private tone({ hz, level, dur, at = 0, to = hz, wave = 'sine', soft = 0.003 }: Tone) {
    const b = this.open(); if (!b || level <= 0) return;
    const t = b.ctx.currentTime + at, o = b.ctx.createOscillator(), g = b.ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, soft * 2));
    o.connect(g).connect(b.gain); o.start(t); o.stop(t + Math.max(dur, soft * 2) + 0.02);
  }
  private noise(hz: number, level: number, dur: number, at = 0, q = 0.9, to = hz, soft = 0.003) {
    const b = this.open(); if (!b || level <= 0) return;
    const t = b.ctx.currentTime + at, s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), g = b.ctx.createGain();
    s.buffer = b.hiss; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + soft); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, soft * 2));
    s.loop = true; s.connect(f).connect(g).connect(b.gain); s.start(t, this.chance() * 0.6); s.stop(t + Math.max(dur, soft * 2) + 0.02);
  }
  /** A coupling closes. */
  clack(level: number, at = 0) { this.noise(1500, 0.3 * level, 0.035, at); this.tone({ hz: 210, to: 150, level: 0.34 * level, dur: 0.09, at }); this.tone({ hz: 940, level: 0.06 * level, dur: 0.05, at }); }
  /** Two axles over a joint. */
  rail(level: number) { for (const at of [0, 0.07]) { this.noise(900, 0.4 * level, 0.03, at, 1.4); this.tone({ hz: 165, to: 120, level: 0.4 * level, dur: 0.06, at }); } }
  bell(n: number, level: number) { for (let i = 0; i < n; i++) for (const [m, l, d] of [[1, 0.5, 0.8], [2.42, 0.22, 0.4], [4.1, 0.1, 0.18]] as const) this.tone({ hz: 1180 * m, level: level * l * 0.5, dur: d, at: i * 0.15 }); }
  /** Two notes that do not quite agree. */
  whistle(level: number, pitch = 1) { for (const [hz, l] of [[622, 0.16], [784, 0.13], [932, 0.07]] as const) this.tone({ hz: hz * pitch * 0.97, to: hz * pitch, level: level * l, dur: 0.42, soft: 0.05, wave: 'triangle' }); this.noise(2400 * pitch, 0.05 * level, 0.36, 0, 1.5, 2400 * pitch, 0.04); }
  steam(level: number) { this.noise(3600, 0.22 * level, 0.4, 0, 0.5, 1800, 0.02); this.noise(3000, 0.12 * level, 0.3, 0.22, 0.5, 1700, 0.02); }
  hoof() { this.tone({ hz: 520, to: 330, level: 0.2, dur: 0.05 }); this.noise(1200, 0.1, 0.02); this.tone({ hz: 430, to: 290, level: 0.13, dur: 0.05, at: 0.07 }); }
  arm() { this.noise(2100, 0.2, 0.03); this.tone({ hz: 380, to: 260, level: 0.17, dur: 0.07 }); this.tone({ hz: 1700, level: 0.03, dur: 0.12, at: 0.01 }); }
  squeak() { this.tone({ hz: 1250, to: 1500, level: 0.028, dur: 0.07, soft: 0.02, wave: 'triangle' }); this.noise(700, 0.12, 0.03, 0.06); }
  ratchet() { for (let i = 0; i < 5; i++) this.noise(2700 + i * 90, 0.12, 0.012, i * 0.038, 3); }
  ping() { this.tone({ hz: 3100, level: 0.05, dur: 0.22 }); this.tone({ hz: 4720, level: 0.025, dur: 0.14 }); this.tone({ hz: 2900, level: 0.022, dur: 0.12, at: 0.16 }); }
  thud() { this.tone({ hz: 130, to: 78, level: 0.42, dur: 0.14 }); this.noise(420, 0.2, 0.05); }
  paper() { this.noise(3400, 0.13, 0.13, 0, 0.6, 2200); this.noise(2500, 0.08, 0.1, 0.12, 0.6); }
  brush() { this.noise(1500, 0.1, 0.3, 0, 0.7, 900, 0.09); }
  flap(n: number) { for (let i = 0; i < n; i++) this.noise(1900 + this.chance() * 900, 0.13, 0.014, i * 0.032 + this.chance() * 0.01, 1.6); }
  punch() { this.noise(2300, 0.28, 0.02); this.tone({ hz: 300, to: 180, level: 0.25, dur: 0.05 }); this.noise(3300, 0.12, 0.02, 0.075); }
  buffers() { this.clack(1); this.tone({ hz: 520, to: 505, level: 0.09, dur: 0.4 }); this.tone({ hz: 1290, level: 0.04, dur: 0.26 }); this.clack(0.5, 0.11); this.clack(0.3, 0.2); }
  grind(seconds: number) { this.noise(420, 0.12, seconds, 0, 2.5, 620, 0.1); for (let i = 0; i < 7; i++) this.noise(1500, 0.06, 0.012, (seconds * i) / 7, 3); }
  water(seconds: number) { this.noise(900, 0.16, seconds, 0, 0.6, 420, 0.05); for (let i = 0; i < 4; i++) this.tone({ hz: 420 + this.chance() * 300, to: 260, level: 0.05, dur: 0.08, at: 0.2 + i * 0.13 }); }
  motor(level: number) { this.tone({ hz: 62, to: 96, level: 0.12 * level, dur: 0.44, wave: 'sawtooth', soft: 0.05 }); this.noise(240, 0.1 * level, 0.42, 0, 1, 330, 0.05); }
  tick() { this.noise(3200, 0.07, 0.01, 0, 4); this.tone({ hz: 1900, level: 0.025, dur: 0.02 }); }
  relay(k: number) { this.noise(1700, 0.14, 0.014, 0, 2); this.tone({ hz: 180 + 160 * k, to: 90 + 60 * k, level: 0.13, dur: 0.12 }); }
  /** The three notes before every announcement. */
  chime() { [587, 740, 880].forEach((hz, i) => { this.tone({ hz, level: 0.12, dur: 0.75, at: i * 0.17 }); this.tone({ hz: hz * 2, level: 0.025, dur: 0.4, at: i * 0.17 }); }); }
  coo() { for (const at of [0, 0.2]) this.tone({ hz: 330, to: 270, level: 0.07, dur: 0.16, at, soft: 0.03 }); }
  horn() { this.tone({ hz: 196, to: 192, level: 0.13, dur: 0.5, soft: 0.05, wave: 'triangle' }); this.tone({ hz: 247, to: 243, level: 0.07, dur: 0.5, soft: 0.05, wave: 'triangle' }); }
  whirr() { for (let i = 0; i < 12; i++) this.noise(2600, 0.05, 0.01, 0.0045 * i * i, 4); }
  dispose() { this.bus?.gain.disconnect(); delete this.bus; }
}
