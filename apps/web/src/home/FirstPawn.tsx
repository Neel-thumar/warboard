/** The last thing on the page is the first move of a game: push a pawn, and it has begun. */
import type { Move, Square, WorldId } from '@chess/core';
import { useEffect, useRef, useState } from 'react';
import { drawPiece } from '../worlds/classic/set';
import { sound } from '../state/sound';
import type { Motion } from '../worlds/types';
import { tones } from './tones';

const FILES = ['c', 'd', 'e', 'f'] as const;

function Pawn() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, draw = () => { const px = Math.round(c.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!px) return; c.width = c.height = px; const g = c.getContext('2d')!; g.scale(px / 100, px / 100); drawPiece(g, 'p', 'w'); };
    const size = new ResizeObserver(draw);
    size.observe(c);
    return () => size.disconnect();
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function FirstPawn({ motion, unfinished, onMove }: { motion: Motion | 'off'; unfinished: { world: WorldId; resume(): void } | null; onMove(move: Move): void }) {
  const [gone, setGone] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const push = (file: string) => {
    if (gone) return;
    sound.unlock();
    setGone(file);
    timer.current = setTimeout(() => { tones.classic(0); onMove({ from: `${file}2` as Square, to: `${file}4` as Square }); }, motion === 'full' ? 560 : 0);
  };
  return (
    <section className="first-pawn" data-tone="pale" aria-label="Your move">
      <div className="first-words">
        <h2>Your move.</h2>
        <p>Push a pawn. The game begins with it, and somebody will answer.</p>
        {unfinished && <button type="button" className="enter" onClick={unfinished.resume}>Or go on with your last game</button>}
        <small>Free, no account, nothing to install.</small>
      </div>
      <div className="first-board">
        {[4, 3, 2].flatMap((rank) => FILES.map((file, i) => <i key={`${file}${rank}`} className={(i + rank) % 2 ? 'dark' : 'light'} />))}
        {FILES.map((file, i) => (
          <button key={file} type="button" className={`first-man ${gone === file ? 'go' : ''}`} style={{ left: `${i * 25}%` }} aria-label={`Begin with the pawn from ${file}2 to ${file}4`} onClick={() => push(file)}><Pawn /></button>
        ))}
      </div>
    </section>
  );
}
