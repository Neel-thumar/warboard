import { checkFlag, getTimeline, tellStory, timeLeft, type Color, type Match, type WorldId } from '@chess/core';
import { useEffect, useMemo, useState } from 'react';
import type { Mode } from '../state/storage';

/** One game at the table. A new `key` means a new game. */
export type Session = {
  key: string;
  match: Match;
  world: WorldId;
  mode: Mode;
  flipped: boolean;
  names: Record<Color, string>;
  /** True when it begins now, so the armies enter. */
  fresh: boolean;
};

/** The running clock and everything derived from the moves. */
export function useMatch(match: Match, online: boolean, change: (f: (m: Match) => Match) => void) {
  const timeline = useMemo(() => getTimeline(match.game), [match.game]);
  const beats = useMemo(() => tellStory(timeline), [timeline]);
  const [now, setNow] = useState(() => Date.now());
  const running = match.clock && !match.clock.paused && !match.result ? match.clock.running : null;
  const low = running !== null && timeLeft(match.clock!, running, now) < 20_000;
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      // Online, only the server may end a game on time.
      if (!online) change((m) => checkFlag(m, time));
    };
    tick();
    const timer = setInterval(tick, low ? 100 : 250);
    return () => clearInterval(timer);
  }, [running, low, online]);
  const time = (color: Color) => (match.clock ? timeLeft(match.clock, color, now) : null);
  return { pieces: timeline.pieces, beats, time };
}
