import {
  BATTLEFIELDS, checkFlag, getTimeline, newMatch, timeLeft,
  type BattlefieldId, type Match, type Color,
} from '@chess/core';
import { useEffect, useMemo, useState } from 'react';
import { load, save, type Settings } from './state/storage';

const fields = Object.keys(BATTLEFIELDS) as BattlefieldId[];
/** A different mood from the previous game. */
export function surprise(previous: BattlefieldId): BattlefieldId {
  const others = fields.filter((f) => f !== previous);
  return others[Math.floor(Math.random() * others.length)]!;
}

/** Saved state, the running clock, and the derived history. */
export function useGame() {
  const [saved] = useState(load);
  const [settings, setSettings] = useState<Settings>(saved.settings);
  const [match, setMatch] = useState<Match>(() => saved.match ?? newMatch(saved.settings.timeControl));
  const [field, setField] = useState<BattlefieldId>(() => (saved.match ? saved.field : surprise(saved.field)));
  const [flipped, setFlipped] = useState(saved.flipped);
  const [now, setNow] = useState(() => Date.now());
  const timeline = useMemo(() => getTimeline(match.game), [match.game]);

  const running = match.clock && !match.clock.paused ? match.clock.running : null;
  const low = running !== null && timeLeft(match.clock!, running, now) < 20_000;
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      setMatch((m) => checkFlag(m, time));
    };
    tick();
    const timer = setInterval(tick, low ? 100 : 250);
    return () => clearInterval(timer);
  }, [running, low]);

  useEffect(() => {
    const persist = () => save({ settings, match, field, flipped });
    persist();
    window.addEventListener('pagehide', persist);
    return () => window.removeEventListener('pagehide', persist);
  }, [settings, match, field, flipped]);

  const time = (color: Color) => (match.clock ? timeLeft(match.clock, color, now) : null);

  return { settings, setSettings, match, setMatch, field, setField, flipped, setFlipped, timeline, time, resumed: !!saved.match };
}
