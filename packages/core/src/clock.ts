import type { Color } from 'chess.js';

export type TimeControl = { minutes: number; increment: number };

/** Times are milliseconds. `now` is always passed in, so this stays pure. */
export type Clock = {
  remaining: Record<Color, number>;
  increment: number;
  running: Color | null;
  since: number;
  paused: boolean;
};

export const newClock = ({ minutes, increment }: TimeControl): Clock => ({
  remaining: { w: minutes * 60_000, b: minutes * 60_000 },
  increment: increment * 1000,
  running: null,
  since: 0,
  paused: false,
});

export function timeLeft(clock: Clock, color: Color, now: number): number {
  // A `now` from before the clock started (a stale UI tick) must not add time.
  const spent = clock.running === color && !clock.paused ? Math.max(0, now - clock.since) : 0;
  return Math.max(0, clock.remaining[color] - spent);
}

const settle = (clock: Clock, now: number): Clock => ({
  ...clock,
  remaining: { w: timeLeft(clock, 'w', now), b: timeLeft(clock, 'b', now) },
  since: now,
});

/** Call after `mover` has moved. The clocks first start when White has moved. */
export function pressClock(clock: Clock, mover: Color, now: number): Clock {
  const settled = settle(clock, now);
  return {
    ...settled,
    remaining: { ...settled.remaining, [mover]: settled.remaining[mover] + clock.increment },
    running: mover === 'w' ? 'b' : 'w',
  };
}

export const stopClock = (clock: Clock, now: number): Clock => ({ ...settle(clock, now), running: null });
export const pauseClock = (clock: Clock, now: number): Clock => ({ ...settle(clock, now), paused: true });
export const resumeClock = (clock: Clock, now: number): Clock => ({ ...clock, since: now, paused: false });
