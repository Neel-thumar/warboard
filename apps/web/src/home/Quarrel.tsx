/** The story in seven chapters, each shown as the position it begins with, in the clothes of its world. */
import { getTimeline, newGame, restoreGame, type WorldId } from '@chess/core';
import { useEffect, useRef } from 'react';
import { CHAPTERS, type Chapter } from '../story/chapters';
import { SKIN } from './skins';
import { paperReady } from './skins/paper';

const DRESS: Record<WorldId, { light: string; dark: string }> = {
  classic: { light: '#e8cfa0', dark: '#a87246' },
  breakfast: { light: '#fbf6e8', dark: '#8fabd2' },
  paper: { light: '#f8f1df', dark: '#93b3ad' },
  ink: { light: '#ece7da', dark: '#b3b2ab' },
  magic: { light: '#7d8a86', dark: '#4f5d5b' },
  rail: { light: '#f4efe2', dark: '#cfd6d2' },
  bricks: { light: '#e2d9c2', dark: '#7d9c94' },
  cosmos: { light: '#778ab1', dark: '#495c84' },
};

function Position({ chapter }: { chapter: Chapter }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, { light, dark } = DRESS[chapter.world], skin = SKIN[chapter.world];
    const draw = () => {
      const px = Math.round(c.clientWidth * 2);
      if (!px) return;
      c.width = c.height = px;
      const g = c.getContext('2d')!, s = px / 8;
      for (let i = 0; i < 64; i++) { g.fillStyle = (i + (i >> 3)) % 2 ? dark : light; g.fillRect(Math.floor((i % 8) * s), Math.floor((i >> 3) * s), Math.ceil(s), Math.ceil(s)); }
      const game = chapter.start ? restoreGame([], chapter.start) : newGame();
      for (const p of getTimeline(game ?? newGame()).pieces[0]!) {
        g.save(); g.translate((p.square.charCodeAt(0) - 97) * s, (8 - Number(p.square[1])) * s); g.scale(s / 100, s / 100); g.imageSmoothingQuality = 'high';
        skin.piece(g, p.type, p.color, 0, 0);
        g.restore();
      }
    };
    let off = false, stop = () => {};
    // Painted when it comes near, and again when its size changes.
    const sight = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return;
      sight.disconnect();
      void (chapter.world === 'paper' ? paperReady() : Promise.resolve()).then(() => { if (off) return; const size = new ResizeObserver(draw); size.observe(c); stop = () => size.disconnect(); });
    }, { rootMargin: '60% 0px' });
    sight.observe(c);
    return () => { off = true; sight.disconnect(); stop(); };
  }, [chapter]);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function Quarrel({ done, onOpen }: { done: string[]; onOpen(c: Chapter): void }) {
  const next = CHAPTERS.find((c) => !done.includes(c.id));
  return (
    <section className="quarrels" data-part="story" data-tone="pale" aria-label="The Quarrel">
      <header>
        <h2>The Quarrel</h2>
        <p>One old argument in {CHAPTERS.length === 7 ? 'seven' : CHAPTERS.length} chapters. Each one is a real position with a reason to fight. Begin anywhere.</p>
      </header>
      <ol>
        {CHAPTERS.map((c, i) => (
          <li key={c.id}>
            <button type="button" className={`tale ${done.includes(c.id) ? 'told' : c === next ? 'next' : ''}`} onClick={() => onOpen(c)}>
              <span className="tale-pin" aria-hidden="true" />
              <Position chapter={c} />
              <b>{i + 1}. {c.title}</b>
              <span className="tale-goal">{done.includes(c.id) ? 'Told. ' : ''}{c.goal}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
