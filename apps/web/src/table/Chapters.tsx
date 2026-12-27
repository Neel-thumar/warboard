import { useEffect, useRef } from 'react';
import { CHAPTERS, type Chapter } from '../story/chapters';

/** The journey: one road through the three worlds. Nothing is locked; the road only remembers where you have been. */
export function Chapters({ done, onOpen, onBack }: { done: string[]; onOpen(c: Chapter): void; onBack(): void }) {
  const next = CHAPTERS.find((c) => !done.includes(c.id));
  const here = useRef<HTMLButtonElement>(null);
  useEffect(() => here.current?.focus({ preventScroll: false }), []);
  return (
    <section className="chapters" aria-label="A longer story">
      <button type="button" className="invitation-back" onClick={onBack}>Back to the table</button>
      <h1>The Quarrel</h1>
      <p>One old argument, in {CHAPTERS.length} chapters. Begin anywhere.</p>
      <ol>
        {CHAPTERS.map((c, i) => (
          <li key={c.id} className={`${c.world} ${done.includes(c.id) ? 'done' : ''}`}>
            <button type="button" ref={c === next ? here : undefined} onClick={() => onOpen(c)}>
              <i>{i + 1}</i>
              <b>{c.title}</b>
              <span>{c.teaser}</span>
              <small>{done.includes(c.id) ? 'told' : c.goal}</small>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
