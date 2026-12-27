/** The first page: a good chessboard to play on, and further down the same table the worlds. */
import type { Move, WorldId } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ONLINE } from '../online/api';
import { useWide } from '../ui/useWide';
import { BLURBS } from '../worlds/blurbs';
import type { Motion } from '../worlds/types';
import { useWorld } from '../worlds/useWorld';
import { Showcase } from './Showcase';
import { Table, type TableProps } from './Table';
import './home.css';

/** Which question is asked before a game on the plain board. */
export type Way = 'solo' | 'far' | 'beside';

type Props = {
  table: TableProps;
  /** Something is being set up or played on top of this page. */
  busy: boolean;
  /** The plain board is lent to the setup page or the game. */
  lent: boolean;
  at: 'board' | 'worlds';
  motion: Motion | 'off';
  unfinished: { world: WorldId; resume(): void } | null;
  onPlay(way: Way): void;
  onMove(move: Move): void;
};

export function Home({ table, busy, lent, at, motion, unfinished, onPlay, onMove }: Props) {
  const page = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLElement>(null);
  const worlds = useRef<HTMLElement>(null);
  const beside = useWide();
  const { module, failed } = useWorld('classic');
  const [demo, setDemo] = useState(false);
  const go = (to: 'board' | 'worlds') =>
    (to === 'board' ? front : worlds).current?.scrollIntoView({ behavior: motion === 'full' ? 'smooth' : 'auto' });
  useLayoutEffect(() => {
    if (at === 'worlds') worlds.current?.scrollIntoView();
  }, []);
  // A page under another page does not scroll.
  useEffect(() => { if (page.current) page.current.inert = busy; }, [busy]);

  return (
    <div className="home" ref={page}>
      <section className="front" ref={front} aria-label="Play chess">
        {module && !lent && <Showcase mod={module} page={front} motion={motion} onMove={onMove} onDemo={setDemo} />}
        <header className="front-name" data-edge={beside ? 'right' : 'top'}>
          <h1>Small Wars</h1>
          <p>{demo ? 'Paris, 1858. Paul Morphy plays White.' : failed ? 'Chess' : 'Chess. Make a move, and the game begins.'}</p>
        </header>
        <nav className={`front-ways ${unfinished ? 'waiting' : ''}`} data-edge={beside ? 'right' : 'bottom'} aria-label="Ways to play">
          {unfinished && (
            <button type="button" className="way first" onClick={unfinished.resume}>
              <b>Go on with your game</b>{' '}<span>{unfinished.world === 'classic' ? 'It waits where you left it' : BLURBS[unfinished.world].title}</span>
            </button>
          )}
          <button type="button" className={`way ${unfinished ? '' : 'first'}`} onClick={() => onPlay('solo')}>
            <b>Play the computer</b>{' '}<span>Five opponents, from gentle to strong</span>
          </button>
          {ONLINE && (
            <button type="button" className="way" onClick={() => onPlay('far')}>
              <b>Invite a friend</b>{' '}<span>Send a link, play from anywhere</span>
            </button>
          )}
          <button type="button" className="way" onClick={() => onPlay('beside')}>
            <b>Pass and play</b>{' '}<span>Two people, one device</span>
          </button>
          <button type="button" className="way-down" onClick={() => go('worlds')}>
            The worlds further down the table
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6" /></svg>
          </button>
        </nav>
      </section>
      <section className="below" ref={worlds} aria-label="The worlds">
        <Table {...table} onBoard={() => go('board')} />
      </section>
    </div>
  );
}
