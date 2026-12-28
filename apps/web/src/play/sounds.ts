/** The only sounds of a game: a move, a capture, a check and a clock running low. Silent until the page is touched. */
import { sound } from '../state/sound';

/** One wooden block set down: a short click and the body of the wood under it. */
function knock(level: number, body: number, wait = 0) {
  const a = sound.output();
  if (!a) return;
  const t = a.ctx.currentTime + wait;
  const click = a.ctx.createBuffer(1, Math.ceil(a.ctx.sampleRate * 0.02), a.ctx.sampleRate), d = click.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.ctx.createBufferSource(), f = a.ctx.createBiquadFilter(), g = a.ctx.createGain();
  s.buffer = click;
  f.type = 'bandpass';
  f.frequency.value = body * 9;
  g.gain.value = level;
  s.connect(f).connect(g).connect(a.out);
  s.start(t);
  for (const [hz, k, dur] of [[body, 0.9, 0.11], [body * 3.9, 0.4, 0.05], [body * 6.8, 0.25, 0.03]] as const) tone(hz, level * k, dur, wait);
}
function tone(hz: number, level: number, seconds: number, wait = 0) {
  const a = sound.output();
  if (!a) return;
  const t = a.ctx.currentTime + wait, o = a.ctx.createOscillator(), g = a.ctx.createGain();
  o.frequency.value = hz;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  o.connect(g).connect(a.out);
  o.start(t);
  o.stop(t + seconds + 0.02);
}

export const sounds = {
  move() { knock(0.45, 210); },
  /** Two pieces meeting: a harder, double knock. */
  capture() { knock(0.6, 300); knock(0.55, 160, 0.06); },
  /** A move, then two rising notes. */
  check() { knock(0.45, 210); tone(880, 0.22, 0.16, 0.04); tone(1320, 0.2, 0.28, 0.14); },
  lowTime() { for (const wait of [0, 0.18, 0.36]) tone(1040, 0.25, 0.1, wait); },
};
/** Check is told before a capture: it is the one that must not be missed. */
export const soundOf = (beat: { check?: unknown; capture?: unknown }) => (beat.check ? sounds.check() : beat.capture ? sounds.capture() : sounds.move());
