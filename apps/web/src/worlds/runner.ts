/** Gives a world its time: draws only when needed, sleeps when hidden, and lowers quality on slow devices. */
import type { World } from './types';

const SLOW = 24; // ms per frame, about 42 fps
const WINDOW = 45;

export class Runner {
  private raf = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = 0;
  private slow = 0;
  private count = 0;
  private stopped = false;
  /** Smoothed milliseconds between animated frames. */
  pace = 16;

  constructor(private readonly world: Pick<World, 'frame'>, private readonly onSlow: () => void) {
    document.addEventListener('visibilitychange', this.visibility);
    this.wake();
  }

  wake = () => {
    if (this.stopped || this.raf || document.hidden) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.raf = requestAnimationFrame(this.tick);
  };

  private visibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      clearTimeout(this.timer);
      this.raf = 0;
      this.last = 0;
    } else this.wake();
  };

  private tick = (now: number) => {
    this.raf = 0;
    const gap = this.last ? now - this.last : 16;
    // After sleeping, the world continues where it was instead of jumping.
    const wait = this.world.frame(Math.min(gap, 50));
    if (wait === 0) {
      if (this.last) this.measure(gap);
      this.last = now;
      this.raf = requestAnimationFrame(this.tick);
    } else {
      this.last = wait < 100 ? now : 0;
      this.count = this.slow = 0;
      if (Number.isFinite(wait)) this.timer = setTimeout(this.wake, wait);
    }
  };

  private measure(gap: number) {
    if (gap > 250) return;
    this.pace += (gap - this.pace) * 0.1;
    this.count++;
    if (gap > SLOW) this.slow++;
    if (this.count < WINDOW) return;
    if (this.slow > WINDOW * 0.6) this.onSlow();
    this.count = this.slow = 0;
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.visibility);
  }
}
