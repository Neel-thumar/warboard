/** Wood on wood. Every sound is a short burst of noise and the few tones a small block of wood has. */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

export class Sound {
  private bus?: { ctx: AudioContext; out: AudioNode; gain: GainNode; hiss: AudioBuffer };
  private readonly chance = rng('wood');
  constructor(private readonly host: Host) {}
  private open() {
    const a = this.host.audio();
    if (!a) return null;
    if (this.bus?.ctx !== a.ctx || this.bus.out !== a.out) {
      this.dispose();
      const gain = a.ctx.createGain(), hiss = a.ctx.createBuffer(1, a.ctx.sampleRate / 2, a.ctx.sampleRate), d = hiss.getChannelData(0);
      gain.connect(a.out);
      for (let i = 0; i < d.length; i++) d[i] = this.chance() * 2 - 1;
      this.bus = { ...a, gain, hiss };
    }
    return this.bus!;
  }
  /** `size` 0 pawn .. 1 king: larger pieces sound lower. */
  private block(level: number, size: number, body: number, wait = 0) {
    const b = this.open();
    if (!b) return;
    const t = b.ctx.currentTime + wait, wob = 1 + (this.chance() - 0.5) * 0.09, s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), g = b.ctx.createGain();
    s.buffer = b.hiss;
    f.type = 'bandpass';
    f.frequency.value = (3100 - size * 1100) * wob;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(level * 0.75, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    s.connect(f).connect(g).connect(b.gain);
    s.start(t, this.chance() * 0.4, 0.05);
    for (const [hz, k, dur] of [[1480 - size * 420, 0.4, 0.034], [830 - size * 210, 0.5, 0.055], [body, 0.7, 0.1]] as const) {
      const o = b.ctx.createOscillator(), e = b.ctx.createGain();
      o.frequency.setValueAtTime(hz * wob, t);
      o.frequency.exponentialRampToValueAtTime(hz * wob * 0.93, t + dur);
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(level * k * 0.5, t + 0.0015);
      e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e).connect(b.gain);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }
  down(size: number, level = 0.5) { this.block(level, size, 215); }
  take(size: number) { this.block(0.32, 0.1, 260); this.block(0.55, size, 200, 0.045); }
  knock() { this.block(0.6, 1, 128); this.block(0.5, 1, 122, 0.13); }
  fall() { this.block(0.65, 1, 160); this.block(0.28, 0.6, 190, 0.09); this.block(0.13, 0.7, 185, 0.17); this.block(0.06, 0.7, 180, 0.24); }
  dispose() { this.bus?.gain.disconnect(); delete this.bus; }
}
