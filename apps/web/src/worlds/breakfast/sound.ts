/**
 * Everything one hears in this kitchen, made from sines and noise. Struck things are "modes": a few partials that
 * are not in tune with each other, each dying in its own time; china is high and short, iron low and long.
 * The music is a radio in the next room: three players, one waltz, and long pauses between.
 */
import { rng } from '../kit/timeline';
import type { Host } from '../types';

type Bus = { ctx: AudioContext; dry: GainNode; wet: GainNode; music: GainNode; far: BiquadFilterNode; all: GainNode; noise: AudioBuffer };
type Strike = { f: number; r: readonly number[]; d: number; g: number };

/** Breath, cloth and cats need help against china. */
const SOFT: Record<string, number> = { purr: 3, snore: 2.6, sigh: 2.2, leaf: 2.2, slide: 2, brush: 1.9, shove: 1.9, hum: 2, ah: 1.8, whistle: 1.4, pour: 1.6, bird: 2 };
const CHINA = [1, 1.51, 2.17, 2.83, 3.92] as const, IRON = [1, 1.62, 2.31, 3.05, 4.4] as const, GLASS = [1, 2.74, 5.3] as const;

// The waltz: 16 bars, [beat in the bar, length, note]; notes are steps in D minor (or D major when it is morning).
const MINOR = [0, 2, 3, 5, 7, 8, 11], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const TUNE: [number, number, number][][] = [
  [[0, 2, 4], [2, 1, 5]], [[0, 1, 4], [1, 1, 3], [2, 1, 2]], [[0, 2, 1], [2, 0.5, 2], [2.5, 0.5, 3]], [[0, 3, 0]],
  [[0, 2, 5], [2, 1, 7]], [[0, 1, 5], [1, 1, 4], [2, 1, 3]], [[0, 1.5, 4], [1.5, 0.5, 3], [2, 1, 1]], [[0, 2, 2]],
  [[0, 1, 7], [1, 1, 7], [2, 1, 8]], [[0, 2, 9], [2, 1, 7]], [[0, 1, 8], [1, 1, 7], [2, 1, 5]], [[0, 3, 4]],
  [[0, 1, 5], [1, 0.5, 4], [1.5, 0.5, 3], [2, 1, 2]], [[0, 2, 3], [2, 1, 1]], [[0, 1, 2], [1, 1, 1], [2, 1, -1]], [[0, 3, 0]],
];
/** Root and the two upper notes of each bar. */
const CHORDS: [number, number, number][] = [[0, 2, 4], [0, 2, 4], [4, 6, 8], [0, 2, 4], [3, 5, 7], [3, 5, 7], [4, 6, 8], [0, 2, 4], [5, 7, 9], [2, 4, 6], [3, 5, 7], [0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8], [0, 2, 4]];

export class Sound {
  private bus: Bus | null = null;
  private owner: AudioNode | null = null;
  private tension = 0;
  private dawn = 0;
  private bar = 0;
  /** When the next bar is due; pauses are bars too. */
  private due = 0;
  private rest = 3;
  private bird = 0;
  private voices = 0;
  private readonly luck = rng('band');

  constructor(private readonly host: Host) {}

  get playing() { return !!this.host.audio(); }

  mood(tension: number, dawn: number, check: boolean, ply: number) {
    this.tension = Math.max(tension, check ? 0.6 : 0);
    this.dawn = dawn;
    // The band wakes up when the game does.
    if (ply === 6 && this.rest > 1) this.rest = 1;
  }

  private open(): Bus | null {
    const audio = this.host.audio();
    if (!audio) { this.close(); return null; }
    if (this.bus && this.owner === audio.out) return this.bus;
    this.close();
    const { ctx, out } = audio, r = rng('noise');
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    // A crash of ten things at once is rounded off here, so that a single one can be loud enough for a phone.
    // (A compressor node was tried: its attack swallowed exactly the knock that makes china china.)
    const lid = ctx.createWaveShaper(), bend = new Float32Array(1025);
    for (let i = 0; i < bend.length; i++) { const v = (i / 512 - 1), m = Math.abs(v); bend[i] = Math.sign(v) * (m < 0.5 ? m : 0.5 + 0.45 * Math.tanh((m - 0.5) / 0.45)); }
    lid.curve = bend;
    lid.connect(out);
    const all = gain(1.5, lid);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), n = noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = r() * 2 - 1;
    // A small room with tiles.
    const room = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate);
    for (const c of [0, 1]) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * Math.exp((-i / d.length) * 6.5) * (i < 300 ? i / 300 : 1); }
    room.buffer = ir;
    room.connect(gain(0.55, all));
    const dry = gain(1, all), wet = gain(0.32, room);
    dry.connect(wet);
    const far = ctx.createBiquadFilter();
    far.type = 'lowpass'; far.frequency.value = 900;
    far.connect(gain(0.5, all)); far.connect(room);
    // The next room: no treble, some wall.
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass'; wall.frequency.value = 2100;
    wall.connect(all); wall.connect(gain(0.6, room));
    const music = gain(0.075, wall);
    this.owner = out;
    this.due = ctx.currentTime + 1;
    this.bird = ctx.currentTime + 4;
    return (this.bus = { ctx, dry, wet, music, far, all, noise });
  }
  private close() {
    if (!this.bus) return;
    const { all, ctx } = this.bus;
    all.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    afterFade(ctx, () => all.disconnect());
    this.bus = null;
  }
  dispose() { this.close(); }

  // Tools ----------------------------------------------------------------------------------------------------

  private out(b: Bus, x: number, to: AudioNode = b.dry) {
    const p = b.ctx.createStereoPanner();
    p.pan.value = Math.max(-0.7, Math.min(0.7, x / 6));
    p.connect(to);
    return p;
  }
  private env(b: Bus, to: AudioNode, t: number, peak: number, attack: number, decay: number) {
    const g = b.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(to);
    return g;
  }
  private tone(b: Bus, to: AudioNode, t: number, type: OscillatorType, from: number, till: number, dur: number, peak: number, attack = 0.004) {
    const o = b.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    if (till !== from) o.frequency.exponentialRampToValueAtTime(till, t + dur);
    o.connect(this.env(b, to, t, peak, attack, dur));
    this.voices++;
    o.onended = () => { this.voices--; };
    o.start(t);
    o.stop(t + attack + dur + 0.02);
    return o;
  }
  private hiss(b: Bus, to: AudioNode, t: number, type: BiquadFilterType, from: number, till: number, q: number, dur: number, peak: number, attack = 0.003) {
    const s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter();
    s.buffer = b.noise;
    s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (till !== from) f.frequency.exponentialRampToValueAtTime(till, t + dur);
    s.connect(f).connect(this.env(b, to, t, peak, attack, dur));
    this.voices++;
    s.onended = () => { this.voices--; };
    s.start(t, Math.random() * 1.5);
    s.stop(t + attack + dur + 0.02);
  }
  /** Something hard is struck. */
  private strike(b: Bus, to: AudioNode, t: number, { f, r, d, g }: Strike) {
    r.forEach((k, i) => this.tone(b, to, t, 'sine', f * k * (1 + (Math.random() - 0.5) * 0.012), f * k * 0.998, d / (1 + i * 0.75), (g * 0.5) / (1 + i * 0.7), 0.002));
    this.hiss(b, to, t, 'bandpass', Math.min(9000, f * 2.4), Math.min(9000, f * 2.4), 0.8, 0.012, g * 0.35, 0.001);
  }

  // Cues -----------------------------------------------------------------------------------------------------

  cue(name: string, strength: number, x: number) {
    const b = this.open();
    if (!b || this.voices > 70) return;
    const t = b.ctx.currentTime + 0.004, v = Math.min(1, strength) * (SOFT[name] ?? 1), any = Math.random, o = this.out(b, x, name.startsWith('far') ? b.far : b.dry);
    const vary = (f: number, k = 0.08) => f * (1 + (any() - 0.5) * 2 * k);
    const grains = (n: number, span: number, make: (t: number, i: number) => void) => { for (let i = 0; i < n; i++) make(t + span * (i / n) ** 1.4 + any() * 0.02, i); };
    switch (name) {
      case 'china': return this.strike(b, o, t, { f: vary(1750), r: CHINA, d: 0.16 + v * 0.12, g: 0.2 * v });
      case 'iron': this.tone(b, o, t, 'sine', 150, 90, 0.07, 0.25 * v); return this.strike(b, o, t, { f: vary(430), r: IRON, d: 0.28 + v * 0.3, g: 0.17 * v });
      case 'clink': return this.strike(b, o, t, { f: vary(2700), r: GLASS, d: 0.35, g: 0.12 * v });
      case 'plate': this.strike(b, o, t, { f: vary(870), r: CHINA, d: 0.8, g: 0.2 * v }); return this.strike(b, o, t + 0.07, { f: vary(880), r: CHINA, d: 0.5, g: 0.09 * v });
      case 'gong': this.strike(b, o, t, { f: vary(236, 0.03), r: IRON, d: 1.9, g: 0.34 * v }); return this.strike(b, o, t, { f: 640, r: CHINA, d: 0.7, g: 0.1 * v });
      case 'tok': this.tone(b, o, t, 'triangle', vary(980), 620, 0.045, 0.34 * v, 0.001); return this.hiss(b, o, t, 'bandpass', 2300, 1500, 2, 0.025, 0.3 * v, 0.001);
      case 'crack': return grains(5, 0.09, (at) => { this.hiss(b, o, at, 'bandpass', vary(3600, 0.4), 2500, 3, 0.02, 0.4 * v, 0.001); });
      case 'tick': return this.strike(b, o, t, { f: vary(3300, 0.05), r: CHINA, d: 0.05, g: 0.16 * v });
      case 'smash': case 'far-china': {
        this.hiss(b, o, t, 'highpass', 2200, 3000, 0.5, 0.16, 0.4 * v);
        grains(9, 0.42, (at, i) => this.strike(b, o, at, { f: vary(2100 + (i % 4) * 520, 0.25), r: CHINA, d: 0.1 + any() * 0.18, g: 0.17 * v * (1 - i * 0.07) }));
        return;
      }
      case 'clang': case 'far-iron':
        this.tone(b, o, t, 'sine', 120, 60, 0.16, 0.4 * v);
        return grains(6, 0.4, (at, i) => this.strike(b, o, at, { f: vary(390 + (i % 3) * 170, 0.2), r: IRON, d: 0.22 + any() * 0.35, g: 0.18 * v * (1 - i * 0.1) }));
      case 'splat': this.hiss(b, o, t, 'lowpass', 1500, 260, 1.5, 0.17, 0.6 * v); return this.tone(b, o, t + 0.02, 'sine', 330, 110, 0.09, 0.3 * v);
      case 'jam': this.hiss(b, o, t, 'lowpass', 900, 240, 2, 0.12, 0.45 * v); return this.tone(b, o, t, 'sine', 210, 420, 0.07, 0.2 * v);
      case 'hop': return this.tone(b, o, t, 'triangle', 420, 860, 0.09, 0.2 * v);
      case 'pop': this.tone(b, o, t, 'square', 190, 620, 0.05, 0.12 * v); this.strike(b, o, t, { f: 940, r: IRON, d: 0.4, g: 0.16 * v }); return this.tone(b, o, t + 0.01, 'sawtooth', 116, 96, 0.22, 0.05 * v);
      case 'click': return this.strike(b, o, t, { f: vary(1250), r: IRON, d: 0.05, g: 0.26 * v });
      case 'lid': return grains(3, 0.13, (at) => this.strike(b, o, at, { f: vary(1480, 0.03), r: CHINA, d: 0.09, g: 0.12 * v }));
      case 'hum': this.tone(b, o, t, 'sawtooth', 100, 101, 0.55, 0.035 * v, 0.2); return this.hiss(b, o, t, 'bandpass', 3100, 3500, 8, 0.6, 0.02 * v, 0.2);
      case 'shake': return grains(6, 0.3, (at) => this.hiss(b, o, at, 'bandpass', vary(5600), 6500, 1.4, 0.05, 0.16 * v, 0.01));
      case 'sand': return this.hiss(b, o, t, 'bandpass', 4200, 3300, 0.8, 0.62, 0.2 * v, 0.07);
      case 'ah': this.hiss(b, o, t, 'bandpass', 900, 2100, 3, 0.17, 0.15 * v, 0.06); return this.tone(b, o, t, 'triangle', 420 + 160 * v, 700 + 200 * v, 0.14, 0.05 * v, 0.05);
      case 'sneeze': this.hiss(b, o, t, 'bandpass', 2700, 700, 0.9, 0.24, 0.6 * v, 0.004); this.tone(b, o, t, 'triangle', 880, 290, 0.15, 0.18 * v); return;
      case 'pour': this.hiss(b, o, t, 'bandpass', 1000, 1500, 1.4, 0.65, 0.13 * v, 0.06); return grains(13, 0.6, (at) => this.tone(b, o, at, 'sine', vary(620, 0.3), vary(1050, 0.2), 0.05, 0.07 * v));
      case 'boil': this.hiss(b, o, t, 'lowpass', 300, 900, 1, 0.6, 0.26 * v, 0.25); return grains(16, 0.6, (at) => this.tone(b, o, at, 'sine', vary(210, 0.35), vary(400, 0.3), 0.045, 0.12 * v));
      case 'whistle': { const w = this.tone(b, o, t, 'sine', 1500, 2350, 0.75, 0.07 * v, 0.2), l = b.ctx.createOscillator(), g = b.ctx.createGain(); l.frequency.value = 11; g.gain.value = 26; l.connect(g).connect(w.frequency); l.start(t); l.stop(t + 1); return this.hiss(b, o, t, 'bandpass', 2400, 3000, 5, 0.8, 0.07 * v, 0.2); }
      case 'grind': return grains(8, 0.23, (at) => this.hiss(b, o, at, 'bandpass', vary(880, 0.25), 620, 1.6, 0.035, 0.42 * v, 0.004));
      case 'crank': return grains(3, 0.11, (at) => this.strike(b, o, at, { f: vary(1050, 0.05), r: IRON, d: 0.03, g: 0.15 * v }));
      case 'crunch': return grains(9, 0.24, (at) => this.hiss(b, o, at, 'bandpass', vary(2100, 0.5), 1300, 2.5, 0.022, 0.4 * v, 0.001));
      case 'roll': return grains(9, 0.24, (at) => this.tone(b, o, at, 'triangle', vary(240, 0.1), 200, 0.03, 0.22 * v));
      case 'spin': { let at = t, gap = 0.1; for (let i = 0; i < 15; i++) { this.strike(b, o, at, { f: vary(1300, 0.02), r: CHINA, d: 0.05, g: 0.11 * v * (1 - i * 0.04) }); at += gap; gap *= 0.84; } return; }
      case 'shove': this.hiss(b, o, t, 'lowpass', 240, 520, 0.8, 0.3, 0.42 * v, 0.05); return this.hiss(b, o, t, 'bandpass', 1300, 900, 0.7, 0.26, 0.07 * v, 0.05);
      case 'slide': return this.hiss(b, o, t, 'bandpass', 1100, 700, 0.8, 0.32, 0.1 * v, 0.08);
      case 'thud': this.tone(b, o, t, 'sine', 105, 44, 0.2, 0.7 * v); this.hiss(b, o, t, 'lowpass', 420, 160, 0.7, 0.09, 0.4 * v); return this.strike(b, o, t + 0.01, { f: vary(700), r: IRON, d: 0.12, g: 0.07 * v });
      case 'pad': this.tone(b, o, t, 'sine', 130, 70, 0.08, 0.35 * v); return this.hiss(b, o, t, 'lowpass', 600, 260, 0.7, 0.06, 0.2 * v);
      case 'lamp': this.strike(b, o, t, { f: 1900, r: IRON, d: 0.02, g: 0.3 * v }); this.strike(b, o, t + 0.07, { f: 1300, r: IRON, d: 0.03, g: 0.2 * v }); return this.tone(b, o, t + 0.07, 'triangle', 100, 100, 0.5, 0.02 * v, 0.05);
      case 'neigh': { for (let i = 0; i < 7; i++) this.tone(b, o, t + i * 0.045, 'triangle', 1050 - i * 75, 930 - i * 75, 0.045, 0.09 * v); return; }
      case 'brush': return grains(5, 0.55, (at, i) => this.hiss(b, o, at, 'bandpass', i % 2 ? 3300 : 2600, 3000, 0.9, 0.1, 0.09 * v, 0.03));
      case 'cloth': this.hiss(b, o, t, 'lowpass', 1800, 420, 0.6, 0.35, 0.3 * v, 0.02); return this.tone(b, o, t, 'sine', 90, 60, 0.12, 0.2 * v);
      case 'purr': { for (let i = 0; i < 34; i++) this.hiss(b, o, t + i * 0.04, 'lowpass', 190, 130, 1.5, 0.028, 0.3 * v * Math.sin((Math.PI * (i + 1)) / 35), 0.006); return; }
      case 'snore': this.hiss(b, o, t, 'bandpass', 300, 520, 4, 0.45, 0.25 * v, 0.3); return this.tone(b, o, t + 0.75, 'sine', 900, 620, 0.3, 0.03 * v, 0.08);
      case 'sigh': return this.hiss(b, o, t, 'bandpass', 1100, 420, 1.6, 0.6, 0.14 * v, 0.1);
      case 'leaf': return grains(5, 0.3, (at) => this.hiss(b, o, at, 'bandpass', vary(4200, 0.3), 3500, 1.5, 0.05, 0.08 * v, 0.01));
      case 'timer': { for (let i = 0; i < 16; i++) this.strike(b, o, t + i * 0.062, { f: i % 2 ? 2480 : 2310, r: GLASS, d: 0.16, g: 0.16 * v * (1 - i / 22) }); return; }
      case 'bird': return this.chirp(b, t, v);
    }
  }
  private chirp(b: Bus, t: number, v: number) {
    const o = this.out(b, 3 + Math.random() * 3), base = 2600 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(b, o, t + i * 0.13, 'sine', base * (1 + 0.1 * (i % 2)), base * (i % 2 ? 0.82 : 1.3), 0.075, 0.025 * v, 0.012);
  }

  // Music ----------------------------------------------------------------------------------------------------

  /** Writes the next bars if they are due. Called from frame(). */
  tick() {
    const b = this.open();
    if (!b) return;
    const { ctx } = b, now = ctx.currentTime;
    if (this.dawn > 0.35 && now > this.bird) { this.chirp(b, now + 0.05, 0.3 + 0.7 * this.dawn); this.bird = now + 2.5 + Math.random() * 11 * (1.3 - this.dawn); }
    if (this.due < now - 1) this.due = now + 0.1;
    while (this.due < now + 0.5) {
      const beat = 60 / (92 + this.tension * 26);
      if (this.rest > 0) this.rest--;
      else {
        this.play(b, this.bar, this.due, beat);
        this.bar = (this.bar + 1) % 16;
        // After a verse they put their instruments down; sometimes they forget to pick them up.
        if (this.bar % 8 === 0) this.rest = this.tension > 0.6 ? 0 : 4 + Math.floor(this.luck() * 9);
      }
      this.due += beat * 3;
    }
  }
  private play(b: Bus, bar: number, t: number, beat: number) {
    const scale = this.dawn > 0.7 ? MAJOR : MINOR, { music } = b, k = this.tension;
    const hz = (step: number, octave: number) => 293.66 * 2 ** (octave + (scale[((step % 7) + 7) % 7]! + 12 * Math.floor(step / 7)) / 12);
    const swing = () => (this.luck() - 0.5) * 0.014 + 0.007;
    // Teaspoon on glasses: the tune.
    for (const [at, len, step] of TUNE[bar]!) {
      const f = hz(step, 1), when = t + at * beat + swing();
      [1, 2.76, 5.4].forEach((m, i) => this.tone(b, music, when, 'sine', f * m, f * m, (0.5 + len * 0.35) / (1 + i * 1.6), 0.34 / (1 + i * 3), 0.003));
    }
    const chord = CHORDS[bar]!;
    // Bass: one finger, first beat; with some trouble on the board also the third.
    for (const at of k > 0.55 ? [0, 2] : [0]) this.tone(b, music, t + at * beat + swing(), 'triangle', hz(chord[0], -1) * (at ? 1 : 0.5) * 1.004, hz(chord[0], -1) * (at ? 1 : 0.5), 0.55, 0.75, 0.008);
    // Accordion with a short breath on two and three, once things are moving.
    if (k > 0.2) for (const at of [1, 2]) for (const n of chord.slice(1)) for (const cents of [0.997, 1.003]) this.tone(b, music, t + at * beat + swing(), 'sawtooth', hz(n, 0) * cents, hz(n, 0) * cents, 0.17 + 0.1 * k, 0.07 + 0.05 * k, 0.03);
    // Brushes on a biscuit tin.
    if (k > 0.45) for (let i = 0; i < 6; i++) this.hiss(b, music, t + (i / 2) * beat + swing(), 'bandpass', 5200, 4300, 0.9, 0.05, (i % 2 ? 0.08 : 0.17) * k, 0.006);
  }
}
/** Runs once the fade is over, on the audio clock: no timers in a world. */
function afterFade(ctx: AudioContext, run: () => void) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  g.gain.value = 0;
  o.connect(g).connect(ctx.destination);
  o.onended = run;
  o.start();
  o.stop(ctx.currentTime + 0.15);
}
