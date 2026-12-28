/**
 * Focus mode: the whole screen is the board, with the two clocks and the few controls a game needs. It takes the place
 * of the world's interface, and asks the browser for the full screen where the browser can give it.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActionButton } from '../ui/ActionButton';
import { formatTime } from '../ui/format';
import { useWide } from '../ui/useWide';
import type { HudAction, HudSide } from '../worlds/types';

/** Outlives one game, so that "Again" stays in focus mode. */
let wanted = false;

export function useFocusMode() {
  const [on, set] = useState(wanted);
  const change = useCallback((next: boolean) => {
    wanted = next;
    set(next);
    // Not every phone can give a page the whole screen; the layout works without it.
    if (next && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
    if (!next && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  // The browser's own way out (Escape) ends focus mode too.
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement) change(false); };
    document.addEventListener('fullscreenchange', left);
    return () => document.removeEventListener('fullscreenchange', left);
  }, [change]);
  return [on, change] as const;
}

function Clock({ side }: { side: HudSide }) {
  return (
    <section className={`fc-side ${side.active ? 'active' : ''}`} aria-label={side.name}>
      <p className="fc-name"><i className={side.color} aria-hidden="true" /><span>{side.name}</span>{side.lead > 0 && <b className="lead">+{side.lead}</b>}{side.check && <b className="fc-check">Check</b>}</p>
      {side.time !== null && <p className={`fc-clock ${side.time < 20_000 ? 'low' : ''}`} role="timer">{formatTime(side.time)}</p>}
    </section>
  );
}

type Props = { top: HudSide; bottom: HudSide; actions: HudAction[]; walk: ReactNode; notice?: ReactNode };

export function FocusHud({ top, bottom, actions, walk, notice }: Props) {
  const wide = useWide();
  const buttons = <div className="fc-actions">{actions.map((a) => <ActionButton key={a.id} action={a} />)}</div>;
  if (wide) return (
    <aside className="fc fc-rail" data-edge="right">
      <Clock side={top} />
      <div className="fc-middle">{notice}{walk}{buttons}</div>
      <Clock side={bottom} />
    </aside>
  );
  return (
    <>
      <div className="fc fc-top" data-edge="top"><Clock side={top} /></div>
      <div className="fc fc-bottom" data-edge="bottom"><Clock side={bottom} />{notice}{walk}{buttons}</div>
    </>
  );
}
