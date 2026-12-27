import type { MoveEvent } from '@chess/core';
import { useEffect, useRef, useState } from 'react';
import { chronicleLine } from '../chronicle';

type Props = { events: MoveEvent[]; view: number; onView: (ply: number) => void };

export function SidePanel({ events, view, onView }: Props) {
  const [tab, setTab] = useState<'chronicle' | 'moves'>('chronicle');
  const list = useRef<HTMLDivElement>(null);
  const lines = events.flatMap((e) => {
    const text = chronicleLine(e);
    return text ? [{ ply: e.ply, text }] : [];
  });

  useEffect(() => {
    if (view === events.length) list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [events.length, view, tab]);

  return (
    <section className="side-panel">
      <div className="tabs">
        {(['chronicle', 'moves'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === 'chronicle' ? 'Chronicle' : 'Moves'}
          </button>
        ))}
      </div>
      <div className="list" ref={list}>
        {tab === 'chronicle' ? (
          <>
            <p className="quiet">The armies take the field.</p>
            {lines.map((l) => (
              <p key={l.ply}>{l.text}</p>
            ))}
          </>
        ) : (
          <div className="moves">
            {events.map((e, i) => (
              <button key={e.ply} type="button" aria-current={view === e.ply} onClick={() => onView(e.ply)}>
                {i % 2 === 0 && <span>{i / 2 + 1}.</span>}
                {e.san}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="review">
        {[
          ['⏮', 'First position', 0],
          ['◀', 'Previous move', Math.max(0, view - 1)],
          ['▶', 'Next move', Math.min(events.length, view + 1)],
          ['⏭', 'Latest position', events.length],
        ].map(([icon, label, ply]) => (
          <button key={label} type="button" aria-label={String(label)} onClick={() => onView(Number(ply))}>
            {icon}
          </button>
        ))}
      </div>
    </section>
  );
}
