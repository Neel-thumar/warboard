import {
  BATTLEFIELDS, checkFlag, getTimeline, newMatch, timeLeft,
  type BattlefieldId, type Match, type Color,
} from '@chess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Net } from './online/useRoom';
import { load, save, type Settings } from './state/storage';

const fields = Object.keys(BATTLEFIELDS) as BattlefieldId[];
/** A different mood from the previous game. */
export function surprise(previous: BattlefieldId): BattlefieldId {
  const others = fields.filter((f) => f !== previous);
  return others[Math.floor(Math.random() * others.length)]!;
}

/** Saved state, the running clock, and the derived history. */
export function useGame(net?: Net) {
  const [saved] = useState(load);
  const [settings, setSettings] = useState<Settings>(saved.settings);
  const [local, setMatch] = useState<Match>(() => saved.match ?? newMatch(saved.settings.timeControl));
  const match = net?.state.match ?? local;
  const [field, setField] = useState<BattlefieldId>(() => {
    // Both players of an online game see the same battlefield.
    if (net) return fields[[...net.code].reduce((n, c) => n + c.charCodeAt(0), net.state.round) % fields.length]!;
    return saved.match ? saved.field : surprise(saved.field);
  });
  const [flipped, setFlipped] = useState(net ? net.you === 'b' : saved.flipped);
  const [now, setNow] = useState(() => Date.now());
  const timeline = useMemo(() => getTimeline(match.game), [match.game]);

  const running = match.clock && !match.clock.paused ? match.clock.running : null;
  const low = running !== null && timeLeft(match.clock!, running, now) < 20_000;
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      // Online, only the server may end a game on time.
      if (!net) setMatch((m) => checkFlag(m, time));
    };
    tick();
    const timer = setInterval(tick, low ? 100 : 250);
    return () => clearInterval(timer);
  }, [running, low]);

  // An online game must not overwrite the saved game on this device.
  const stored = (next: Settings) =>
    net ? { ...saved, settings: next } : { settings: next, match, field, flipped };
  const current = useRef(settings);
  current.current = settings;
  useEffect(() => {
    const persist = () => save(stored(current.current));
    persist();
    window.addEventListener('pagehide', persist);
    return () => window.removeEventListener('pagehide', persist);
  }, [settings, match, field, flipped]);

  /** Saves at once, for choices made just before leaving the page. */
  function remember(next: Settings) {
    current.current = next;
    setSettings(next);
    save(stored(next));
  }

  const time = (color: Color) => (match.clock ? timeLeft(match.clock, color, now) : null);

  return { settings, setSettings, remember, match, setMatch, field, setField, flipped, setFlipped, timeline, time, resumed: net ? net.state.match.game.moves.length > 0 : !!saved.match };
}
