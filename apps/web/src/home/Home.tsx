/** The first page: one board that travels through every world while a famous game is played on it, then the people, the story and the first pawn. */
import type { Move, WorldId } from '@chess/core';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import '@fontsource/fondamento/latin-400.css';
import '@fontsource/grand-hotel/latin-400.css';
import '@fontsource/sorts-mill-goudy/latin-400.css';
import { ONLINE } from '../online/api';
import type { OpponentId } from '../opponents';
import { sound } from '../state/sound';
import type { Chapter } from '../story/chapters';
import { BLURBS } from '../worlds/blurbs';
import type { Motion } from '../worlds/types';
import { FirstPawn } from './FirstPawn';
import { LENGTH, LINES, screenOf, STOPS, type Now } from './plan';
import { Quarrel } from './Quarrel';
import { Stage, type Border } from './stage';
import { Stairs } from './Stairs';
import './home.css';

/** Which question is asked before a game on the plain board. */
export type Way = 'solo' | 'far' | 'beside';
/** Where one comes back to after a game: the place it was played in, or the story. */
export type Spot = WorldId | 'story';

type Props = {
  /** Something is being set up or played on top of this page. */
  busy: boolean;
  /** A game has begun: this page fades away over it. */
  leaving: boolean;
  at: Spot;
  motion: Motion | 'off';
  soundOn: boolean;
  onSound(on: boolean): void;
  done: string[];
  against: string;
  unfinished: { world: WorldId; resume(): void } | null;
  onPlay(way: Way, opponent?: OpponentId): void;
  onWorld(world: WorldId): void;
  onChapter(chapter: Chapter): void;
  onMove(move: Move): void;
};

const EXTRA: Partial<Record<WorldId, string>> = {
  bricks: 'Whoever is taken comes apart, and somebody builds with the pieces.',
  breakfast: 'A pawn that crosses the whole cloth hatches.',
  paper: 'Whoever is taken is folded, torn or posted away.',
  ink: 'Every capture stays on the paper. At the end you keep the painting.',
  magic: 'Whoever is taken is turned into something else. Mostly frogs.',
  rail: 'Every move is a line on the map, and the map is never the same twice.',
  cosmos: 'Whoever is taken falls in, and time slows down to watch.',
};
/** Places with pale writing. */
const PALE: Record<WorldId, boolean> = { classic: true, bricks: false, breakfast: false, paper: true, ink: false, magic: true, rail: false, cosmos: true };

export function Home(p: Props) {
  const { busy, motion } = p;
  const page = useRef<HTMLDivElement>(null), film = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const panels = useRef<(HTMLElement | null)[]>([]), head = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null), places = useRef<HTMLDivElement>(null);
  const [ply, setPly] = useState(0);
  const live = useRef(p);
  live.current = p;
  const seen = useRef(true);

  const go = useCallback((to: Spot | 'people', smooth = true) => {
    const el = page.current!, b = box.current!;
    const target = to === 'story' || to === 'people' ? el.querySelector<HTMLElement>(`[data-part=${to}]`)! : null;
    el.scrollTo({ top: target ? target.offsetTop : screenOf(to as WorldId) * b.clientHeight, behavior: smooth && live.current.motion === 'full' ? 'smooth' : 'instant' });
  }, []);

  /** The heading of the page takes the colour of what lies under it. */
  const tone = useCallback((now?: Now, border?: Border) => {
    const h = head.current, el = page.current;
    if (!h || !el) return;
    let pale: boolean | undefined;
    for (const part of el.querySelectorAll<HTMLElement>('[data-tone]')) if (part.offsetTop - el.scrollTop < 34) pale = part.dataset.tone === 'pale';
    if (pale === undefined) { if (!now) return; pale = PALE[STOPS[now.next > 0 && (border!.left + border!.right) / 2 < 40 ? now.at + 1 : now.at]!.id]; }
    h.classList.toggle('pale', pale);
  }, []);

  useLayoutEffect(() => {
    const el = page.current!, b = box.current!;
    const place = (now: Now, line: Border) => {
      panels.current.forEach((panel, i) => {
        if (!panel) return;
        const { left, right, under, steps } = line;
        panel.style.clipPath = i === now.at ? (now.next > 0 ? (steps ? `polygon(0 0,100% 0,${steps})` : `polygon(0 0,100% 0,100% ${right}px,0 ${left}px)`) : 'none')
          : i === now.at + 1 && now.next > 0 ? `polygon(0 ${left + under}px,100% ${right + under}px,100% 110%,0 110%)` : 'inset(100%)';
      });
      setPly(Math.floor(now.ply + 0.35));
      head.current?.classList.toggle('front', now.at === 0);
      tone(now, line);
    };
    const s = (stage.current = new Stage(canvas.current!, {
      motion: () => live.current.motion,
      onLayout(l) {
        const size = l.cell * 8, set = (k: string, v: number) => el.style.setProperty(k, `${Math.round(v)}px`);
        set('--board-left', l.x - l.cell * 0.62); set('--board-bottom', l.y + size + l.cell * 0.58);
        b.dataset.wide = String(l.wide);
      },
      onNow: place,
      onMove: (m) => live.current.onMove(m),
    }));
    const scroll = (jump = false) => { s.scroll(Math.min(LENGTH, el.scrollTop / b.clientHeight), jump); if (el.scrollTop > LENGTH * b.clientHeight) tone(); };
    const measure = () => { s.resize(b.clientWidth, b.clientHeight, devicePixelRatio || 1); };
    measure();
    if (live.current.at !== 'classic') go(live.current.at, false);
    scroll(true);
    const onScroll = () => scroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    const sizes = new ResizeObserver(() => { measure(); scroll(true); });
    sizes.observe(b);
    const awake = () => s.show(seen.current && !document.hidden && !live.current.busy);
    const sight = new IntersectionObserver(([e]) => { seen.current = e!.isIntersecting; awake(); }, { root: el });
    sight.observe(film.current!);
    document.addEventListener('visibilitychange', awake);
    awake();
    return () => { el.removeEventListener('scroll', onScroll); sizes.disconnect(); sight.disconnect(); document.removeEventListener('visibilitychange', awake); s.dispose(); };
  }, []);
  // A page under another page neither scrolls nor moves.
  useEffect(() => { page.current!.inert = busy; stage.current?.show(!busy && seen.current && !document.hidden); }, [busy]);

  const point = (e: React.MouseEvent) => { const r = canvas.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const plain = p.unfinished?.world === 'classic';

  return (
    <div className={`home ${p.leaving ? 'leaving' : ''}`} ref={page}>
      <header className="home-head pale front" ref={head}>
        <button type="button" className="home-name" onClick={() => go('classic')}>Small Wars</button>
        <nav aria-label="On this page">
          <button type="button" popoverTarget="places">Worlds</button>
          <button type="button" onClick={() => go('people')}>Opponents</button>
          <button type="button" onClick={() => go('story')}>Story</button>
        </nav>
        <div id="places" className="places" popover="auto" ref={places}>
          {STOPS.slice(1).map(({ id }) => <button key={id} type="button" data-place={id} onClick={() => { places.current?.hidePopover(); go(id, false); }}>{BLURBS[id].title}</button>)}
        </div>
        <button type="button" className="home-sound" aria-pressed={p.soundOn} aria-label="Sound" title={p.soundOn ? 'Sound is on' : 'Sound is off'} onClick={() => { p.onSound(!p.soundOn); if (!p.soundOn) sound.unlock(); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />{p.soundOn ? <path className="air" d="M15 9q2.500 3 0 6M17.800 6.500q4.700 5.500 0 11" /> : <path className="air" d="M15.500 9.500l5 5M20.500 9.500l-5 5" />}</svg>
        </button>
      </header>

      <section className="journey" ref={film} style={{ '--screens': LENGTH + 1 } as CSSProperties}>
        <div className="journey-stage" ref={box}>
          <canvas
            ref={canvas} aria-hidden="true"
            onPointerMove={(e) => { if (e.pointerType === 'mouse') e.currentTarget.style.cursor = stage.current?.hover(...point(e)) ?? ''; }}
            onPointerLeave={() => stage.current?.leave()}
            // A click, not a press: a finger that starts to scroll has not chosen a piece.
            onClick={(e) => { sound.unlock(); stage.current?.press(...point(e)); }}
          />
          {STOPS.map((stop, i) => {
            const { id, plies } = stop, blurb = BLURBS[id], line = Math.min(plies[1], ply), here = line > plies[0] ? LINES[line - 1] : '';
            const note = <p className="place-line" aria-hidden="true">{here && <><b>{Math.ceil(line / 2)}{line % 2 ? '.' : '…'}</b> <span key={here}>{here}</span></>}</p>;
            return (
              <section
                key={id} className={`place ${id}`} aria-label={i ? blurb.title : 'Play chess'} ref={(el) => { panels.current[i] = el; }}
                // The keyboard reached something in a place that is not on stage: go there.
                onFocus={(e) => { if (e.target.matches(':focus-visible') && e.currentTarget.style.clipPath !== 'none') { box.current!.scrollTop = 0; go(id, false); } }}
              >
                <div className="place-words">
                  {i === 0 ? (
                    <>
                      <h1>Small Wars</h1>
                      <p className="place-what">Chess on a good board, and in seven stranger places. Move a piece and the game begins.</p>
                      <div className={`ways ${plain || p.unfinished ? 'waiting' : ''}`}>
                        {p.unfinished && <button type="button" className="way main" onClick={p.unfinished.resume}><b>Go on with your game</b> <span>{plain ? 'It waits where you left it' : BLURBS[p.unfinished.world].title}</span></button>}
                        <button type="button" className={`way ${p.unfinished ? '' : 'main'}`} onClick={() => p.onPlay('solo')}><b>Play the computer</b> <span>Five opponents, from gentle to strong</span></button>
                        {ONLINE && <button type="button" className="way" onClick={() => p.onPlay('far')}><b>Invite a friend</b> <span>Send a link, play from anywhere</span></button>}
                        <button type="button" className="way" onClick={() => p.onPlay('beside')}><b>Pass and play</b> <span>Two people, one device</span></button>
                      </div>
                      {ply ? note : <button type="button" className="onward" onClick={() => go('bricks')}>Scroll, and the board changes <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6" /></svg></button>}
                    </>
                  ) : (
                    <>
                      <h2>{blurb.title}</h2>
                      <p className="place-what">{blurb.line} <span className="place-more">{EXTRA[id]}</span></p>
                      {p.unfinished?.world === id
                        ? <button type="button" className="enter" onClick={p.unfinished.resume}>Go back to your game</button>
                        : <button type="button" className="enter" aria-label={`Play in this world: ${blurb.title}`} onClick={() => p.onWorld(id)}>Play in this world</button>}
                      {note}
                    </>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </section>

      <Stairs against={p.against} onPlay={(id) => p.onPlay('solo', id)} />
      <Quarrel done={p.done} onOpen={p.onChapter} />
      <FirstPawn motion={motion} unfinished={p.unfinished} onMove={p.onMove} />
    </div>
  );
}
