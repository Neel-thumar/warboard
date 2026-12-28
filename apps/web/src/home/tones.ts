/** Small sounds for touches on the first page: wood, china, paper and water. Silent until sound is on and somebody has touched the page. */
import { sound } from '../state/sound';

function hiss(ctx: AudioContext, seconds: number) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(); s.buffer = b; return s;
}
function ring(hz: number, level: number, seconds: number, wait = 0, to = hz) {
  const a = sound.output(); if (!a) return;
  const t = a.ctx.currentTime + wait, o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(a.out); o.start(t); o.stop(t + seconds + 0.02);
}
/** One plain note, for skins. */
export function tone(hz: number, seconds: number, level: number, wave: OscillatorType = 'sine', to = hz) {
  const a = sound.output(); if (!a) return;
  const t = a.ctx.currentTime, o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.type = wave; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.4), t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(a.out); o.start(t); o.stop(t + seconds + 0.02);
}
function rustle(hz: number, level: number, seconds: number, wait = 0) {
  const a = sound.output(); if (!a) return;
  const t = a.ctx.currentTime + wait, s = hiss(a.ctx, seconds), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 0.9;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  s.connect(f).connect(g).connect(a.out); s.start(t);
}
export const tones = {
  classic(size = 0.5) { ring(300 - size * 90, 0.3, 0.09); rustle(2600 - size * 900, 0.2, 0.03); },
  breakfast(size = 0.5) { const hz = 2300 - size * 900; ring(hz, 0.1, 0.5); ring(hz * 2.71, 0.045, 0.3); ring(hz * 4.1, 0.02, 0.16); },
  paper() { rustle(3800, 0.13, 0.12); rustle(2400, 0.11, 0.16, 0.09); },
  ink() { ring(720, 0.13, 0.12, 0, 260); ring(1100, 0.05, 0.08, 0.1, 520); },
  toast() { rustle(1500, 0.2, 0.05); ring(1650, 0.12, 0.7, 0.05); },
};
