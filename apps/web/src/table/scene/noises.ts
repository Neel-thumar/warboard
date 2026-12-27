/** Quiet sounds of things on a table, made on the spot. Silent before the first touch and when muted. */
import { sound } from '../../state/sound';

type Ring = [hz: number, level: number, seconds: number];
function strike(rings: Ring[], gain: number, noise = 0, tone = 1800, when = 0) {
  const o = sound.output();
  if (!o) return;
  const { ctx, out } = o, t = ctx.currentTime + when, bus = ctx.createGain();
  bus.gain.value = gain;
  bus.connect(out);
  for (const [hz, level, s] of rings) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = hz * (0.985 + Math.random() * 0.03);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + s);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + s);
  }
  if (noise) hiss(noise * gain, tone, 0.05, 0.001, when);
}
let grain: AudioBuffer | null = null;
function hiss(gain: number, tone: number, seconds: number, attack = 0.02, when = 0, q = 0.8) {
  const o = sound.output();
  if (!o) return;
  const { ctx, out } = o, t = ctx.currentTime + when;
  if (!grain || grain.sampleRate !== ctx.sampleRate) {
    grain = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = grain.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = grain;
  f.type = 'bandpass'; f.frequency.value = tone; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + seconds + 0.02);
}

export const noises = {
  clink: (k = 1) => strike([[2380, 0.5, 0.5], [3710, 0.3, 0.32], [5930, 0.16, 0.16], [410, 0.3, 0.05]], 0.07 * k, 0.8, 3200),
  knock: (when = 0, k = 1) => strike([[142, 1, 0.16], [221, 0.6, 0.1], [388, 0.25, 0.06]], 0.32 * k, 0.35, 700, when),
  thud: () => strike([[96, 1, 0.2], [170, 0.4, 0.12]], 0.26, 0.4, 420),
  paper: (k = 1) => { hiss(0.05 * k, 3400, 0.34, 0.09); hiss(0.03 * k, 5200, 0.2, 0.03, 0.16); },
  roll: () => { hiss(0.045, 1900, 0.7, 0.2); hiss(0.02, 4200, 0.5, 0.25, 0.1); },
  click: () => { strike([[1900, 0.4, 0.03], [860, 0.5, 0.04]], 0.12, 1, 2600); strike([[2300, 0.3, 0.03]], 0.09, 0.8, 3100, 0.07); },
  pluck: () => strike([[196, 1, 1.1], [392.6, 0.4, 0.7], [589, 0.2, 0.4], [98, 0.3, 0.8]], 0.09, 0.2, 1500),
  drag: () => hiss(0.07, 520, 0.6, 0.16, 0, 0.6),
  tick: () => strike([[3100, 0.3, 0.02]], 0.035, 0.6, 4200),
  flutter: () => { for (let i = 0; i < 4; i++) hiss(0.014, 900, 0.045, 0.01, i * 0.055); },
  /** A piece is set down on the board. */
  place: (k = 1) => strike([[318, 1, 0.07], [612, 0.6, 0.05], [1180, 0.2, 0.03]], 0.2 * k, 0.5, 1500),
  /** Hollow wood: a knot. */
  hollow: () => strike([[88, 1, 0.34], [131, 0.6, 0.26], [207, 0.3, 0.12]], 0.42, 0.3, 480),
  stamp: () => { strike([[120, 1, 0.12], [260, 0.4, 0.07]], 0.3, 0.7, 900); hiss(0.03, 2600, 0.16, 0.01, 0.34); },
  stroke: (s = 0.7) => { hiss(0.05, 2300, s, s * 0.3); hiss(0.025, 5200, s * 0.8, s * 0.4, 0.06); },
  /** The glass that stood here. */
  ping: () => strike([[1046.5, 0.6, 1.5], [2098, 0.22, 0.9], [3142, 0.08, 0.5]], 0.06, 0.3, 4200),
  chip: () => strike([[740, 0.7, 0.05], [1460, 0.3, 0.03]], 0.13, 1, 2900),
  dip: () => strike([[620, 0.5, 0.06], [930, 0.3, 0.05]], 0.05, 0.3, 900),
};

/** The rim of a glass that is no longer there. */
export function hum() {
  const o = sound.output();
  if (!o) return null;
  const { ctx, out } = o, g = ctx.createGain(), oscs = [523.3, 1049, 1571].map((hz, i) => {
    const osc = ctx.createOscillator(), l = ctx.createGain();
    osc.frequency.value = hz; l.gain.value = [0.7, 0.2, 0.06][i]!;
    osc.connect(l).connect(g); osc.start();
    return osc;
  });
  g.gain.value = 0;
  g.connect(out);
  return {
    level(v: number) { g.gain.setTargetAtTime(v * 0.05, ctx.currentTime, 0.12); },
    stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.25); for (const x of oscs) x.stop(ctx.currentTime + 1.4); },
  };
}
