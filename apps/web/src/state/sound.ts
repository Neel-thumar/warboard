/** One audio graph for the whole visit. It exists only after the first touch. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let volume = 0.7;

const level = () => (muted ? 0 : volume);

export const sound = {
  /** Call inside a user gesture. */
  unlock() {
    if (muted) return;
    if (!ctx) {
      try {
        ctx = new AudioContext();
      } catch {
        return;
      }
      master = ctx.createGain();
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10;
      limit.ratio.value = 8;
      master.gain.value = level();
      master.connect(limit).connect(ctx.destination);
    }
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume().catch(() => {});
  },
  set(settings: { sound: boolean; volume: number }) {
    muted = !settings.sound;
    volume = settings.volume;
    if (ctx && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.04);
  },
  /** Null when muted or before the first touch: then nothing is computed at all. */
  output: (): { ctx: AudioContext; out: AudioNode } | null =>
    ctx && master && !muted && ctx.state === 'running' ? { ctx, out: master } : null,
};

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
});
