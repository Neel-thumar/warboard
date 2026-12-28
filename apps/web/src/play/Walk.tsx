/** Whose turn it is, and the way through the game: back to the start, one step, forward, to now, or let it run by itself. */
import type { Color } from '@chess/core';
import { useEffect, useRef, useState } from 'react';

const STEP_MS = 1500;
type Props = {
  /** What the sign says, and the colour of the side it speaks about; null = nobody is to move. */
  sign: string;
  color: Color | null;
  /** The person at this screen is asked to move. */
  yours: boolean;
  low: boolean;
  view: number;
  total: number;
  /** Waits until the scene on stage is over. */
  idle(): Promise<void>;
  onView(ply: number): void;
};
const PATH = {
  first: 'M6.500 5.500v13M18 5.500L9 12l9 6.500z', back: 'M16 5.500L7 12l9 6.500z', on: 'M8 5.500L17 12l-9 6.500z', last: 'M17.500 5.500v13M6 5.500L15 12l-9 6.500z',
  play: 'M4.500 12a7.500 7.500 0 1 0 2.300-5.400M7 3v4h4M10.500 9l4.500 3-4.500 3z', pause: 'M9 6v12M15 6v12',
};
const Sign = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function Walk({ sign, color, yours, low, view, total, idle, onView }: Props) {
  const [running, setRunning] = useState(false);
  const now = useRef({ view, total, idle, onView });
  now.current = { view, total, idle, onView };
  /** The step it made itself; any other change of the view means that somebody took over. */
  const mine = useRef(view);
  useEffect(() => {
    if (!running) return;
    if (view !== mine.current) { setRunning(false); return; }
    let gone = false;
    const timer = setTimeout(() => void now.current.idle().then(() => {
      if (gone) return;
      const { view: v, total: t } = now.current;
      if (v >= t) { setRunning(false); return; }
      mine.current = v + 1;
      now.current.onView(v + 1);
      if (v + 1 >= t) setRunning(false);
    }), view ? STEP_MS : 500);
    return () => { gone = true; clearTimeout(timer); };
  }, [running, view]);
  const go = (ply: number) => { setRunning(false); onView(ply); };
  const start = () => {
    if (running) return setRunning(false);
    mine.current = view >= total ? 0 : view;
    if (view >= total) onView(0);
    setRunning(true);
  };
  return (
    <div className="walk" role="group" aria-label="Turn and moves">
      <p className={`walk-turn ${yours ? 'yours' : ''} ${low ? 'low' : ''}`}>{color && <i className={color} aria-hidden="true" />}<span key={sign}>{sign}</span></p>
      <div className="walk-steps">
        <button type="button" aria-label="First position" title="First position" disabled={!view} onClick={() => go(0)}><Sign d={PATH.first} /></button>
        <button type="button" aria-label="One move back" title="One move back" disabled={!view} onClick={() => go(view - 1)}><Sign d={PATH.back} /></button>
        <button type="button" aria-label="One move on" title="One move on" disabled={view >= total} onClick={() => go(view + 1)}><Sign d={PATH.on} /></button>
        <button type="button" aria-label="Latest position" title="Latest position" disabled={view >= total} onClick={() => go(total)}><Sign d={PATH.last} /></button>
        <button type="button" aria-label={running ? 'Stop the replay' : 'Replay the moves'} title={running ? 'Stop the replay' : 'Replay the moves'} aria-pressed={running} disabled={!total} onClick={start}><Sign d={running ? PATH.pause : PATH.play} /></button>
      </div>
    </div>
  );
}
