/** Chalk, slate, small wooden bells and frogs. Everything is made here, from noise and a few bent tones. */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

type Bus = { ctx: AudioContext; out: AudioNode; gain: GainNode; hiss: AudioBuffer };
export class Sound {
  private bus?: Bus;
  private readonly chance = rng('chalk');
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
  private tone(from: number, to: number, dur: number, level: number, wave: OscillatorType = 'sine', wait = 0) {
    const b = this.open(); if (!b) return;
    const t = b.ctx.currentTime + wait, o = b.ctx.createOscillator(), e = b.ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(level, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e).connect(b.gain); o.start(t); o.stop(t + dur + 0.02);
  }
  private noise(hz: number, q: number, dur: number, level: number, wait = 0, to = hz) {
    const b = this.open(); if (!b) return;
    const t = b.ctx.currentTime + wait, s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), e = b.ctx.createGain();
    s.buffer = b.hiss; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(level, t + Math.min(0.02, dur * 0.3)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(e).connect(b.gain); s.start(t, this.chance() * 0.5, dur + 0.02);
  }
  /** A stroke of chalk: dry, with a small tap where it lands. */
  chalk(dur = 0.18, level = 0.12) { this.noise(3400 + this.chance() * 900, 1.6, dur, level, 0, 2600); this.noise(1900, 3, 0.03, level * 1.3); }
  tap(size = 0.3, level = 0.3) { this.noise(1500 - size * 700, 1.4, 0.045, level); this.tone(260 - size * 110, 170 - size * 60, 0.09, level * 0.7); }
  slab(dur = 0.3) { this.noise(420, 1.1, dur, 0.22, 0, 260); this.noise(1300, 1.2, dur * 0.8, 0.05); this.tone(120, 76, 0.16, 0.34, 'sine', dur); }
  /** A small shape gives way: higher with every step. */
  pop(step = 0) { this.tone(300 * 1.26 ** step, 520 * 1.26 ** step, 0.085, 0.17, 'triangle'); this.noise(2400, 1.2, 0.05, 0.07); }
  hiccup() { this.tone(520, 880, 0.07, 0.15, 'triangle'); this.tone(420, 200, 0.12, 0.1, 'sine', 0.08); }
  croak(size = 0.4, level = 0.16) {
    const b = this.open(); if (!b) return;
    for (const [wait, dur] of [[0, 0.11], [0.15, 0.2]] as const) {
      const t = b.ctx.currentTime + wait, o = b.ctx.createOscillator(), m = b.ctx.createOscillator(), d = b.ctx.createGain(), e = b.ctx.createGain(), f = b.ctx.createBiquadFilter(), hz = 240 - size * 130 + this.chance() * 24;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t); o.frequency.linearRampToValueAtTime(hz * 1.2, t + dur);
      m.type = 'square'; m.frequency.value = 34 - size * 9; d.gain.value = level * 0.45; m.connect(d).connect(e.gain);
      f.type = 'bandpass'; f.frequency.value = 900 - size * 350; f.Q.value = 2.2;
      e.gain.setValueAtTime(level * 0.55, t); e.gain.setValueAtTime(level * 0.55, t + dur - 0.02); e.gain.linearRampToValueAtTime(0, t + dur);
      const cut = b.ctx.createGain(); cut.gain.setValueAtTime(1, t); cut.gain.setValueAtTime(1, t + dur - 0.02); cut.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(e).connect(cut).connect(b.gain); o.start(t); m.start(t); o.stop(t + dur); m.stop(t + dur);
    }
  }
  hop() { this.tone(170, 300, 0.07, 0.12); this.noise(700, 1, 0.05, 0.08, 0.02); }
  star() { for (const [i, hz] of [1180, 1570, 2090].entries()) this.tone(hz, hz * 0.995, 0.32, 0.045, 'sine', i * 0.045); }
  wings(dur = 0.4) { for (let t = 0; t < dur; t += 0.05) this.noise(1100 + this.chance() * 500, 1.5, 0.035, 0.05, t); }
  puff() { this.noise(900, 0.7, 0.16, 0.16, 0, 400); }
  match() { this.noise(3800, 0.8, 0.2, 0.13, 0, 1800); }
  jar() { for (const [i, hz] of [2300, 2480, 2210, 2390].entries()) this.tone(hz, hz * 0.99, 0.06, 0.05, 'triangle', i * 0.055); }
  leaf() { this.noise(2900, 0.8, 0.13, 0.1); this.noise(1900, 0.8, 0.18, 0.09, 0.12); }
  hoot(low = 0) { this.tone(390 - low, 350 - low, 0.16, 0.13); this.tone(395 - low, 330 - low, 0.36, 0.14, 'sine', 0.24); }
  cup() { this.tone(2050, 2040, 0.24, 0.07); this.tone(3390, 3380, 0.14, 0.03); }
  key() { this.tone(2700, 2690, 0.2, 0.05); this.tone(4100, 4080, 0.12, 0.03, 'sine', 0.05); }
  drip(n = 5) { for (let i = 0; i < n; i++) this.tone(900 + this.chance() * 700, 1500, 0.04, 0.05, 'sine', i * 0.07); }
  mutter() { for (let i = 0; i < 3; i++) this.tone(150 + this.chance() * 36, 118, 0.08, 0.07, 'triangle', i * 0.1); }
  door() { this.noise(320, 4, 0.5, 0.14, 0, 520); this.tone(92, 60, 0.18, 0.3, 'sine', 0.52); }
  stone(step = 0) { this.noise(560 - step * 60, 1.6, 0.2, 0.2, 0, 240); this.tone(110 - step * 8, 70, 0.14, 0.24); }
  toll() { this.tone(196, 195, 1.5, 0.14); this.tone(311, 309, 1, 0.05); this.tone(523, 520, 0.6, 0.03); }
  dispose() { this.bus?.gain.disconnect(); delete this.bus; }
}
