import { keyMoments, type Beat, type Moment, type Result, type Square } from '@chess/core';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { StageHandle } from '../stage/Stage';
import type { WorldModule } from '../worlds/types';

type Props = { stage: RefObject<StageHandle | null>; mod: WorldModule; beats: Beat[]; result: Result; onDone(): void };

const shotFor = (m: Moment, b: Beat): { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] } => {
  if (m.why === 'opening') return { kind: 'wide', squares: [b.from, b.to] };
  if (m.why === 'ending') return { kind: 'last', squares: [b.to, ...(b.check ? [b.check.king] : [])] };
  if (m.why === 'kingWalks' || m.why === 'threshold' || m.why === 'homecoming' || m.why === 'castle') return { kind: 'follow', squares: [b.from, b.to] };
  return { kind: 'close', squares: [b.to, b.from] };
};

/** Replays the key moments of the finished game on the stage, with words between them. */
export function Film({ stage, mod, beats, result, onDone }: Props) {
  const [text, setText] = useState('');
  const [card, setCard] = useState(true);
  const [moments] = useState(() => keyMoments(beats));
  const [scene, setScene] = useState(-1);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let stopped = false;
    let release = () => {};
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise<void>((resolve) => {
      release = resolve;
      timer = setTimeout(resolve, ms);
    });
    const next = () => {
      clearTimeout(timer);
      stage.current?.skip();
      release();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        done.current();
      } else if (e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      }
    };
    const onDown = (e: PointerEvent) => !(e.target as Element).closest('button') && next();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);

    (async () => {
      const reading = (s: string) => Math.max(1500, 900 + s.length * 45);
      stage.current?.film.show(0);
      setText(mod.title);
      await wait(2200);
      for (const [i, m] of moments.entries()) {
        if (stopped) return;
        const beat = beats[m.ply - 1]!;
        const words = mod.caption(m, beats);
        const shot = shotFor(m, beat);
        setScene(i);
        setCard(false);
        setText('');
        stage.current?.film.show(m.ply - 1);
        await wait(700); // look at the place first; the words must not tell what is about to happen
        if (stopped) return;
        setText(words);
        stage.current?.film.play(m.ply, shot.squares, shot.kind);
        if (m.why === 'ending') stage.current?.film.end(result);
        await Promise.all([stage.current?.idle(), wait(words ? reading(words) : 500)]);
        if (stopped) return;
        await wait(m.why === 'ending' ? 1600 : 500);
      }
      if (!stopped) done.current();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      release();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
      stage.current?.film.stop();
    };
  }, []);

  return (
    <div className="film">
      <div className="film-bar" data-edge="top" />
      <div className="film-bar" data-edge="bottom">
        <p key={text} className={card ? 'film-title' : 'film-text'} role="status">{text}</p>
        <div className="film-progress" aria-hidden="true">
          {moments.map((m, i) => <i key={m.ply} className={i <= scene ? 'on' : ''} />)}
        </div>
      </div>
      <button type="button" className="film-skip" onClick={onDone}>End the film</button>
    </div>
  );
}
