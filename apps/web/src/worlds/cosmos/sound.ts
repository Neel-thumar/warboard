/** Glass and deep air. The planets have notes, whatever is pulled away sinks in pitch, and the hole is nearly too low to hear. */
import type { PieceSymbol } from '@chess/core';
import { rng } from '../kit/timeline';
import type { Host } from '../types';

/** The scale everything is taken from: fifths and fourths, as Kepler would have liked. */
const NOTES = [392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5];
const LOW: Record<PieceSymbol, number> = { p: 392, n: 330, b: 440, r: 98, q: 294, k: 147 };

export class Sound {
  private bus?: { ctx: AudioContext; out: AudioNode; gain: GainNode; hiss: AudioBuffer };
  private readonly chance = rng('spheres');
  constructor(private readonly host: Host) {}
  private open() {
    const a = this.host.audio();
    if (!a) return null;
    if (this.bus?.ctx !== a.ctx || this.bus.out !== a.out) {
      this.dispose();
      const gain = a.ctx.createGain(), hiss = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate), d = hiss.getChannelData(0);
      gain.gain.value = 0.8; gain.connect(a.out);
      for (let i = 0; i < d.length; i++) d[i] = this.chance() * 2 - 1;
      this.bus = { ...a, gain, hiss };
    }
    return this.bus!;
  }
  private note(hz: number, dur: number, level: number, { to = hz, wait = 0, soft = 0.006, wave = 'sine' as OscillatorType } = {}) {
    const b = this.open();
    if (!b) return;
    const t = b.ctx.currentTime + wait, o = b.ctx.createOscillator(), g = b.ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(18, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + Math.min(soft, dur * 0.7)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(b.gain); o.start(t); o.stop(t + dur + 0.03);
  }
  private air(hz: number, dur: number, level: number, { to = hz, wait = 0, q = 1.2, soft = 0.02 } = {}) {
    const b = this.open();
    if (!b) return;
    const t = b.ctx.currentTime + wait, s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), g = b.ctx.createGain();
    s.buffer = b.hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + Math.min(soft, dur * 0.8)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(b.gain); s.start(t, this.chance()); s.stop(t + dur + 0.03);
  }
  /** A struck glass: a tone and its uneven overtones. */
  private glass(hz: number, level: number, long = 0.9, wait = 0) { this.note(hz, long, level, { wait }); this.note(hz * 2.76, long * 0.55, level * 0.32, { wait }); this.note(hz * 5.4, long * 0.25, level * 0.12, { wait }); }

  /** Somebody arrives. Each kind has its own weight, each pawn its own note. */
  land(type: PieceSymbol, file = 0, brisk = false) {
    const k = brisk ? 0.55 : 1;
    if (type === 'p') this.glass(NOTES[file & 7]!, 0.09, 0.7 * k);
    else if (type === 'n') { this.glass(660, 0.07, 0.4 * k); this.glass(990, 0.06, 0.5 * k, 0.07 * k); }
    else if (type === 'b') { this.air(2600, 0.3 * k, 0.03, { to: 900 }); this.glass(880, 0.06, 0.6 * k); }
    else if (type === 'r') { this.note(74, 0.7 * k, 0.4, { to: 58, soft: 0.02 }); this.glass(196, 0.08, 0.5 * k); }
    else if (type === 'q') { this.glass(294, 0.09, 1.1 * k); this.glass(441, 0.06, 1.2 * k, 0.05); }
    else { this.note(98, 0.9 * k, 0.2, { soft: 0.05 }); this.glass(147, 0.12, 0.9 * k); }
  }
  touch(type: PieceSymbol, file = 0) { if (type === 'p') this.glass(NOTES[file & 7]! * 2, 0.06, 0.5); else this.glass(LOW[type] * 2, 0.07, 0.6); }
  star(i = 0, level = 0.07) { this.glass(NOTES[i & 7]! * 2, level, 1.1); }
  shrink() { this.note(700, 0.5, 0.09, { to: 1900, soft: 0.1 }); this.glass(1760, 0.07, 1, 0.5); }
  shatter() { for (let i = 0; i < 6; i++) this.glass(1100 + this.chance() * 1900, 0.035, 0.3, i * 0.035 + this.chance() * 0.03); this.air(3200, 0.2, 0.05, { to: 1400 }); }
  shoot() { this.air(900, 0.7, 0.07, { to: 4200, q: 2.2, soft: 0.2 }); this.note(500, 0.6, 0.05, { to: 1500, soft: 0.15 }); }
  nova() { this.note(120, 1.4, 0.26, { to: 44, soft: 0.03 }); this.air(500, 1.3, 0.09, { to: 160, q: 0.7, soft: 0.08 }); this.glass(523, 0.05, 1.6, 0.06); }
  transit() { this.note(330, 0.8, 0.08, { to: 247, soft: 0.2 }); this.note(333, 0.8, 0.06, { to: 246, soft: 0.2 }); }
  /** Pulled away: every tone sinks, as light does. */
  fall(dur: number) {
    for (const [hz, l] of [[784, 0.06], [587, 0.06], [392, 0.07]] as const) this.note(hz, dur, l, { to: hz / 7, soft: dur * 0.3 });
    this.air(1500, dur, 0.05, { to: 110, q: 2.4, soft: dur * 0.5 });
  }
  swallow(size = 1) { this.note(62, 1.9, 0.5 * size, { to: 31, soft: 0.05 }); this.note(93, 1.2, 0.2 * size, { to: 40, soft: 0.04 }); this.air(140, 1.4, 0.12 * size, { to: 60, q: 0.8, soft: 0.1 }); }
  tighten() { for (const [i, hz] of [440, 494, 554].entries()) this.note(hz, 0.34, 0.06, { wait: i * 0.13, to: hz * 1.04, soft: 0.05, wave: 'triangle' }); }
  pair() { this.note(196, 1, 0.1, { to: 294, soft: 0.3 }); this.note(294, 1, 0.1, { to: 196, soft: 0.3 }); }
  ignite(step: number) { this.glass([196, 262, 330, 392, 523][step] ?? 659, 0.1, 1.2); this.air(300 + step * 260, 0.5, 0.03, { q: 0.8, soft: 0.1 }); }
  open_() { this.note(49, 3.4, 0.4, { to: 36, soft: 1 }); this.air(90, 3, 0.1, { q: 0.8, soft: 1 }); }
  sheet(i: number) { this.air(700 - i * 14, 0.3, 0.035, { to: 200, soft: 0.05 }); this.note(170 - i * 3, 0.3, 0.05, { to: 70 }); }
  quiet() { this.glass(1046.5, 0.09, 2.6); this.glass(1568, 0.04, 2.2, 0.35); }
  cool() { this.note(220, 3, 0.1, { to: 92, soft: 0.6 }); this.note(330, 2.6, 0.06, { to: 110, soft: 0.6 }); }
  set() { for (const [i, hz] of [392, 330, 262, 196].entries()) this.note(hz, 1.4, 0.08, { wait: i * 0.36, soft: 0.2 }); }
  agree() { this.note(262, 2.2, 0.09, { soft: 0.5 }); this.note(393, 2.2, 0.09, { soft: 0.7 }); this.glass(784, 0.05, 1.4, 0.8); }
  whirl() { this.air(420, 0.6, 0.05, { to: 900, q: 3, soft: 0.15 }); }
  toss() { this.air(1400, 0.35, 0.05, { to: 500, q: 2 }); }
  gulp() { this.note(150, 0.35, 0.16, { to: 52, soft: 0.02 }); }
  gift() { this.note(60, 0.5, 0.25, { to: 240, soft: 0.2 }); this.glass(1318, 0.07, 1, 0.45); this.glass(1760, 0.05, 1, 0.6); }
  comet() { this.air(2200, 2.4, 0.03, { to: 1100, q: 4, soft: 1 }); this.glass(1318, 0.03, 2, 0.3); }
  dispose() { this.bus?.gain.disconnect(); delete this.bus; }
}
