/** Synthesis primitives. Every sound is one oscillator or noise burst with its own envelope. */

type Envelope = {
  /** Seconds after the cue starts. */
  at?: number;
  attack?: number;
  /** Seconds from the start of the attack to silence. */
  dur: number;
  peak: number;
  /** Reverb send, 0..1. */
  send?: number;
};
export type Tone = Envelope & {
  f: number;
  /** Glide target, reached after `glide` seconds (default: dur). */
  f2?: number;
  glide?: number;
  type?: OscillatorType;
  detune?: number;
  /** Low-pass cutoff, optionally sweeping from `lp` to `lp2`. */
  lp?: number;
  lp2?: number;
};
export type Noise = Envelope & {
  f: number;
  f2?: number;
  filter?: BiquadFilterType;
  q?: number;
};

export type Kit = {
  tone(t: Tone): void;
  noise(n: Noise): void;
};

/** A cue being scheduled: where it connects, when it starts, and what it created. */
export type Voice = {
  out: GainNode;
  wet: GainNode;
  sources: AudioScheduledSourceNode[];
  end: number;
};

const MIN_ATTACK = 0.005;

export function createKit(
  ctx: BaseAudioContext,
  voice: Voice,
  noiseBuffer: AudioBuffer,
  start: number,
  /** Pitch ratio applied to every frequency, so intervals are preserved. */
  pitch: number,
): Kit {
  const clampHz = (hz: number) => Math.min(Math.max(hz, 20), ctx.sampleRate * 0.45);

  function shape(source: AudioScheduledSourceNode, input: AudioNode, e: Envelope): [number, number] {
    const t = start + (e.at ?? 0);
    const attack = Math.max(e.attack ?? MIN_ATTACK, MIN_ATTACK);
    const stop = t + Math.max(e.dur, attack + 0.01);
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(e.peak, t + attack);
    env.gain.exponentialRampToValueAtTime(e.peak * 0.002, stop);
    env.gain.linearRampToValueAtTime(0, stop + 0.008);
    input.connect(env);
    env.connect(voice.out);
    if (e.send) {
      const send = ctx.createGain();
      send.gain.value = e.send;
      env.connect(send);
      send.connect(voice.wet);
    }
    voice.sources.push(source);
    voice.end = Math.max(voice.end, stop + 0.01);
    return [t, stop + 0.01];
  }

  function filter(type: BiquadFilterType, q: number): BiquadFilterNode {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.Q.value = q;
    return node;
  }

  return {
    tone(o) {
      const osc = ctx.createOscillator();
      osc.type = o.type ?? 'sine';
      let input: AudioNode = osc;
      let lp: BiquadFilterNode | null = null;
      if (o.lp) {
        // Q of a low-pass is in dB: 0 keeps the corner gentle.
        lp = filter('lowpass', 0);
        osc.connect(lp);
        input = lp;
      }
      const [t, stop] = shape(osc, input, o);
      osc.frequency.setValueAtTime(clampHz(o.f * pitch), t);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(clampHz(o.f2 * pitch), t + (o.glide ?? o.dur));
      if (o.detune) osc.detune.value = o.detune;
      if (lp) {
        lp.frequency.setValueAtTime(clampHz(o.lp!), t);
        if (o.lp2) lp.frequency.exponentialRampToValueAtTime(clampHz(o.lp2), t + o.dur);
      }
      osc.start(t);
      osc.stop(stop);
    },
    noise(o) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const band = filter(o.filter ?? 'lowpass', o.q ?? (o.filter === 'bandpass' ? 1 : 0));
      src.connect(band);
      const [t, stop] = shape(src, band, o);
      band.frequency.setValueAtTime(clampHz(o.f * pitch), t);
      if (o.f2) band.frequency.exponentialRampToValueAtTime(clampHz(o.f2 * pitch), t + o.dur);
      // Random read position so repeated bursts do not sound identical.
      src.start(t, Math.random() * noiseBuffer.duration);
      src.stop(stop);
    },
  };
}
