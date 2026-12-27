/** Context, mix bus, reverb, voice management. Every public method is safe without WebAudio. */
import type { AudioEngine, CueName } from '../contract';
import { CUES, type CueContext } from './cues';
import { createKit, type Voice } from './kit';

const MAX_VOICES = 6;
const DEFAULT_VOLUME = 0.6;
/** +/- semitones. */
const JITTER = 2;
const FADE = 0.015;
/** How long after unlock() a still-suspended context is trusted to be starting. */
const RESUME_GRACE_MS = 500;

/** The dry and reverb inputs that voices feed. Thrown away by stopAll, taking any tail with it. */
type Session = { input: GainNode; reverb: ConvolverNode; wetOut: GainNode };
type Graph = {
  ctx: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  impulse: AudioBuffer;
  session: Session;
};

function defaultContext(): AudioContext | null {
  const Ctor =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  return Ctor ? new Ctor() : null;
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** A small stone hall: stereo noise with an exponential decay that darkens as it dies. */
function impulseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 0.9;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = Math.floor(ctx.sampleRate * 0.012); i < length; i++) {
      const t = i / length;
      low += (0.6 - 0.45 * t) * (Math.random() * 2 - 1 - low);
      data[i] = low * Math.exp(-6.5 * t) * (1 - t);
    }
  }
  return buffer;
}

function createSession(ctx: BaseAudioContext, impulse: AudioBuffer, master: GainNode): Session {
  const input = ctx.createGain();
  input.connect(master);
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  const wetOut = ctx.createGain();
  wetOut.gain.value = 0.7;
  reverb.connect(wetOut);
  wetOut.connect(input);
  return { input, reverb, wetOut };
}

function createGraph(ctx: AudioContext, level: number): Graph {
  const master = ctx.createGain();
  master.gain.value = level;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 10;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.2;
  // The browser's compressor adds its own make-up gain; this takes it back to leave headroom.
  const trim = ctx.createGain();
  trim.gain.value = 0.95;
  master.connect(compressor);
  compressor.connect(trim);
  trim.connect(ctx.destination);
  const impulse = impulseBuffer(ctx);
  return { ctx, master, noise: noiseBuffer(ctx), impulse, session: createSession(ctx, impulse, master) };
}

/** Each bag deals all three variants; a new bag never starts with the previous one. */
function createBags() {
  const bags = new Map<CueName, { left: number[]; last: number }>();
  return (cue: CueName): 0 | 1 | 2 => {
    const bag = bags.get(cue) ?? { left: [], last: -1 };
    bags.set(cue, bag);
    if (bag.left.length === 0) bag.left = [0, 1, 2];
    const choices = bag.left.filter((v) => v !== bag.last);
    const pick = choices[Math.floor(Math.random() * choices.length)] ?? bag.left[0]!;
    bag.left.splice(bag.left.indexOf(pick), 1);
    bag.last = pick;
    return pick as 0 | 1 | 2;
  };
}

export function createAudio(makeContext: () => AudioContext | null = defaultContext): AudioEngine {
  let graph: Graph | null = null;
  let voices: Voice[] = [];
  /** When the last scheduled sound, including its reverb, is over (context time). */
  let tailEnd = 0;
  let volume = DEFAULT_VOLUME;
  let muted = false;
  let resumeAskedAt = -Infinity;
  const nextVariant = createBags();

  const level = () => (muted ? 0 : volume);

  function applyLevel() {
    if (!graph) return;
    const { gain } = graph.master;
    gain.cancelScheduledValues(graph.ctx.currentTime);
    gain.setTargetAtTime(level(), graph.ctx.currentTime, 0.01);
  }

  function fadeOut(gain: AudioParam, now: number) {
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0, now + FADE);
  }

  function stopSources(voice: Voice, when: number) {
    for (const source of voice.sources) {
      try {
        source.stop(when);
      } catch {
        // already stopped
      }
    }
  }

  /** Removes finished voices and, at the cap, silences the oldest. */
  function makeRoom(now: number) {
    voices = voices.filter((v) => v.end > now);
    while (voices.length >= MAX_VOICES) {
      const old = voices.shift()!;
      fadeOut(old.out.gain, now);
      fadeOut(old.wet.gain, now);
      stopSources(old, now + FADE);
    }
  }

  function stopAll() {
    if (!graph) return;
    const { ctx, session, impulse, master } = graph;
    const now = ctx.currentTime;
    if (tailEnd <= now) return;
    try {
      fadeOut(session.input.gain, now);
      for (const voice of voices) stopSources(voice, now + FADE);
      graph.session = createSession(ctx, impulse, master);
      setTimeout(() => {
        session.input.disconnect();
        session.reverb.disconnect();
        session.wetOut.disconnect();
      }, 100);
    } catch {
      // audio must never break the game
    }
    voices = [];
    tailEnd = 0;
  }

  return {
    unlock() {
      try {
        if (!graph || graph.ctx.state === 'closed') {
          const ctx = makeContext();
          if (!ctx) return;
          graph = createGraph(ctx, level());
          voices = [];
          tailEnd = 0;
        }
        if (graph.ctx.state !== 'running') {
          resumeAskedAt = Date.now();
          graph.ctx.resume().catch(() => {});
        }
      } catch {
        graph = null;
      }
    },

    setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.min(Math.max(value, 0), 1);
      applyLevel();
    },

    setMuted(value) {
      muted = value;
      if (muted) stopAll();
      applyLevel();
    },

    play(cue, options) {
      if (!graph || level() === 0) return;
      const { ctx, noise, session } = graph;
      // Never queue on a stuck context: the backlog would burst out when it resumes.
      if (ctx.state !== 'running' && Date.now() - resumeAskedAt > RESUME_GRACE_MS) return;
      try {
        const now = ctx.currentTime;
        makeRoom(now);
        const voice: Voice = { out: ctx.createGain(), wet: ctx.createGain(), sources: [], end: now };
        voice.out.connect(session.input);
        voice.wet.connect(session.reverb);
        const context: CueContext = {
          army: options?.army ?? 'crown',
          piece: options?.piece ?? 'p',
          variant: nextVariant(cue),
        };
        const pitch = 2 ** (((Math.random() * 2 - 1) * JITTER) / 12);
        CUES[cue](createKit(ctx, voice, noise, now + 0.005, pitch), context);
        voices.push(voice);
        tailEnd = Math.max(tailEnd, voice.end + graph.impulse.duration);
      } catch {
        // audio must never break the game
      }
    },

    stopAll,
  };
}
