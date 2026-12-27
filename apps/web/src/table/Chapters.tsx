import type { WorldId } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAPTERS, type Chapter } from '../story/chapters';
import still from './scene/still-wide.webp?inline';
import './scene/table.css';

/** What hangs on the thread for each world: an egg in its cup, the paper crown, a brush stroke. */
const SIGNS: Partial<Record<WorldId, React.ReactNode>> = {
  breakfast: <><path d="M14 23C14 14 19 7 24 7s10 7 10 16z" fill="#d9a47c" /><path d="M12 23h24c0 8-5 12-10 12.6V38l5 2.5H17l5-2.5v-2.4C17 35 12 31 12 23z" fill="#f1ede2" /><path d="M13 26.5h22" stroke="#1b3a80" strokeWidth="2" /></>,
  paper: <path d="M9 35l-1.5-19 8.5 7 8-12 8 12 8.5-7L39 35z" fill="#e6bf62" />,
  ink: <><path d="M9 33c4-13 9-20 13-19 5 1 2 13 7 13 4 0 5-6 10-8" fill="none" stroke="#f3e6cc" strokeWidth="4.5" strokeLinecap="round" /><path d="M32 33h6v6h-6z" fill="#c4492c" /></>,
};

/** A smooth line through all points, slack like thread. */
function lay(p: [number, number][]) {
  let d = `M${p[0]}`;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[Math.max(0, i - 2)]!, [bx, by] = p[i - 1]!, [cx, cy] = p[i]!, [ex, ey] = p[Math.min(p.length - 1, i + 1)]!;
    d += `C${bx + (cx - ax) / 5.5},${by + (cy - ay) / 5.5} ${cx - (ex - bx) / 5.5},${cy - (ey - by) / 5.5} ${cx},${cy}`;
  }
  return d;
}

/** The journey: one red thread through the three worlds. Nothing is locked; a knot remembers where you have been. */
export function Chapters({ done, onOpen, onBack }: { done: string[]; onOpen(c: Chapter): void; onBack(): void }) {
  const next = CHAPTERS.find((c) => !done.includes(c.id));
  const here = useRef<HTMLButtonElement>(null);
  const road = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState({ w: 0, h: 0, all: '', told: '' });
  useEffect(() => here.current?.focus({ preventScroll: false }), []);

  // The thread follows the marks, wherever the words have pushed them.
  useLayoutEffect(() => {
    const el = road.current!;
    const measure = () => {
      const o = el.getBoundingClientRect(), points: [number, number][] = [];
      const marks = [...el.querySelectorAll('.quarrel-spool, .quarrel-mark')];
      let row = 0;
      marks.forEach((m, i) => {
        const r = m.getBoundingClientRect(), x = r.left - o.left + r.width / 2, y = r.top - o.top + r.height / 2, last = points.at(-1);
        // On a wide table the thread runs back under the first row before it starts the second.
        if (last && i > 1 && y - last[1] > 90 && last[0] - x > 200) { row++; points.push([o.width - 30, last[1] + 6], [o.width + 12, last[1] + 60], [o.width + 4, y - 96], [o.width - 130, y - 52], [x + 120, y - 50], [Math.max(6, x - 60), y - 22]); }
        else if (last && i) points.push([(last[0] + x) / 2 + (i % 2 ? 14 : -14) * +(Math.abs(y - last[1]) > 60), (last[1] + y) / 2 + (i % 2 ? 12 : -12) * +(Math.abs(y - last[1]) <= 60)]);
        points.push([x, y]);
        if (CHAPTERS[i - 1] === next) told = points.length;
      });
      setLine({ w: o.width, h: o.height, all: lay(points), told: lay(next ? points.slice(0, told) : points) });
    };
    let told = 1;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, [next]);

  return (
    <section className="chapters quarrel" aria-label="The Quarrel" style={{ '--still': `url(${still})` } as React.CSSProperties}>
      <button type="button" className="invitation-back" onClick={onBack}>Back to the table</button>
      <div className="quarrel-road" ref={road}>
        <svg className="quarrel-thread" width={line.w} height={line.h} aria-hidden="true">
          <path d={line.all} className="ahead" />
          <path d={line.told} className="told" pathLength={1} />
        </svg>
        <header>
          <svg className="quarrel-spool" viewBox="0 0 60 60" aria-hidden="true">
            <path d="M12 8h36l-4 7H16zM12 52h36l-4-7H16z" fill="#a87b48" /><path d="M16 15h28v30H16z" fill="#a32c18" />
            <path d="M16 19l28 3M16 24l28 3M16 29l28 3M16 34l28 3M16 39l28 3" stroke="#6f1a0d" strokeWidth="1.5" />
          </svg>
          <h1>The Quarrel</h1>
          <p>One old argument, in {CHAPTERS.length} chapters. Begin anywhere.</p>
        </header>
        <ol>
          {CHAPTERS.map((c, i) => {
            const told = done.includes(c.id);
            return (
              <li key={c.id} className={told ? 'done' : c === next ? 'next' : ''}>
                <button type="button" ref={c === next ? here : undefined} onClick={() => onOpen(c)}>
                  <svg className="quarrel-mark" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" />{SIGNS[c.world]}</svg>
                  {told && <svg className="quarrel-knot" viewBox="0 0 40 28" aria-hidden="true"><path d="M2 17c8-1 11-11 19-11 7 0 8 13 0 13S11 5 21 5s10 12 17 11M13 26c2-4 4-6 7-9M27 27c0-4-2-7-5-10" /></svg>}
                  <b>{i + 1}. {c.title}</b>
                  <span>{c.teaser}</span>
                  <small>{told ? <><em>Told.</em> {c.goal}</> : c.goal}</small>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
