/** The way from the front door to a game and back: the dark table, the setup sentence, the game. */
import { newMatch, playMove, type Color, type Move, type Match, type WorldId } from '@chess/core';
import { useEffect, useRef, useState } from 'react';
import { Game } from '../play/Game';
import type { Session } from '../play/session';
import type { Mode, SavedGame, Wish } from '../state/storage';
import type { SavedState } from '../state/useSaved';
import { CHAPTERS, type Chapter } from '../story/chapters';
import { useWorld } from '../worlds/useWorld';
import { cast, type OpponentId } from '../opponents';
import { nameOf } from '../play/bot';
import { Chapters } from './Chapters';
import { Invitation } from './Invitation';
import { Home, type Way } from './Home';

const newKey = () => Math.random().toString(36).slice(2);
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

function seatNames(mode: Mode, wish: Wish): Record<Color, string> {
  if (mode.kind === 'duo') return { w: wish.names.w.trim(), b: wish.names.b.trim() };
  const me = wish.names.w.trim();
  const them = nameOf(mode.opponent);
  return mode.you === 'w' ? { w: me, b: them } : { w: them, b: me };
}

export function House({ state }: { state: SavedState }) {
  const { saved, update } = state;
  const [session, setSession] = useState<Session | null>(null);
  /** The object being held: its world is loading while the question is asked. */
  const [world, setWorld] = useState<WorldId | null>(null);
  const [place, setPlace] = useState<'table' | 'invitation' | 'chapters'>('table');
  const [way, setWay] = useState<Way | null>(null);
  /** Which stretch of the table one comes back to. */
  const [at, setAt] = useState<'board' | 'worlds'>('board');
  const { module, failed, retry } = useWorld(session?.world ?? world);
  const motion = saved.settings.motion ?? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'calm' : 'full');
  const [leaving, setLeaving] = useState(false);
  /** The world lies behind its setup page; the table is not seen. */
  const [covered, setCovered] = useState(false);

  const skin = module && (session || place === 'invitation') ? module.skin : null;
  useEffect(() => {
    if (!skin) return;
    document.documentElement.classList.add(skin);
    return () => document.documentElement.classList.remove(skin);
  }, [skin]);

  // The game is kept on this device after every move.
  const game = useRef(session);
  game.current = session;
  useEffect(() => {
    if (!session) return;
    const { match, world: w, mode, flipped } = session;
    update({ game: { match, world: w, mode, flipped }, ...(match.result && { last: { world: w, result: match.result.winner ?? 'draw' } }) });
  }, [session]);

  function begin(mode: Mode, worldId: WorldId, wish: Wish, match: Match, flipped: boolean, fresh = true) {
    setLeaving(true);
    setTimeout(() => setLeaving(false), 900);
    // Once a world lies behind the setup page, the table is not shown again on the way into the game.
    if (covered) setLeaving(false);
    setSession({ key: newKey(), match, world: worldId, mode, flipped, names: seatNames(mode, wish), fresh });
    setPlace('table');
  }
  function start(wish: Wish) {
    update({ wish });
    const you: Color = wish.you === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : wish.you;
    const mode: Mode = wish.against === 'beside' ? { kind: 'duo' } : { kind: 'solo', opponent: wish.against, you };
    begin(mode, wish.world, wish, newMatch(wish.timeControl), mode.kind === 'solo' && you === 'b');
  }
  function resume(g: SavedGame) {
    begin(g.mode, g.world, saved.wish, g.match, g.flipped, false);
  }
  function open(chapter: Chapter) {
    const mode: Mode = { kind: 'story', chapter: chapter.id, opponent: chapter.opponent, you: chapter.you };
    begin(mode, chapter.world, saved.wish, newMatch(null, chapter.start), chapter.you === 'b');
  }
  /** Somebody simply moved a piece on the first page: the usual opponent sits down. */
  function touchMove(move: Move) {
    const against = cast[saved.wish.against as OpponentId] ? saved.wish.against : 'semolina';
    const wish: Wish = { ...saved.wish, world: 'classic', against, you: 'w', timeControl: null };
    update({ wish });
    begin({ kind: 'solo', opponent: against, you: 'w' }, 'classic', wish, playMove(newMatch(null), move, Date.now()), false);
  }
  function leave() {
    setAt(session?.world === 'classic' ? 'board' : 'worlds');
    setSession(null);
    setWorld(null);
    setCovered(false);
    setPlace(session?.mode.kind === 'story' ? 'chapters' : 'table');
  }
  function again() {
    const s = session!;
    const swap = (names: Record<Color, string>) => ({ w: names.b, b: names.w });
    const mode: Mode = s.mode.kind === 'solo' ? { ...s.mode, you: other(s.mode.you) } : s.mode;
    setSession({
      ...s, key: newKey(), fresh: true, mode, names: swap(s.names),
      match: newMatch(s.match.timeControl), flipped: s.mode.kind === 'solo' ? !s.flipped : s.flipped,
    });
  }

  const chapter = session?.mode.kind === 'story' ? CHAPTERS.find((c) => c.id === (session.mode as { chapter: string }).chapter) : undefined;
  const won = !!chapter && !!session?.match.result && chapter.done(session.match);
  useEffect(() => {
    if (chapter && won && !saved.chapters.includes(chapter.id)) update((s) => ({ chapters: [...s.chapters, chapter.id] }));
  }, [won]);
  const following = chapter && CHAPTERS[CHAPTERS.indexOf(chapter) + 1];

  const unfinished = saved.game && !saved.game.match.result && saved.game.match.game.moves.length > 0 ? saved.game : null;

  return (
    <>
      {session && module && (
        <Game
          key={session.key}
          session={session}
          mod={module}
          settings={saved.settings}
          onSettings={state.settings}
          onMatch={(change) => setSession((s) => {
            if (!s) return s;
            const match = change(s.match);
            return match === s.match ? s : { ...s, match };
          })}
          onFlip={(flipped) => setSession((s) => s && { ...s, flipped })}
          onFound={(id) => state.found(`${session.world}:${id}`)}
          onAgain={again}
          onLeave={leave}
          prologue={chapter?.before}
          {...(chapter && { chapter: { title: chapter.title, goal: chapter.goal } })}
          next={chapter && (won
            ? following
              ? { label: `Next: ${following.title}`, run: () => open(following) }
              : { label: 'Close the book', run: leave }
            : { label: 'Try this chapter again', run: () => open(chapter) })}
        />
      )}
      {session && !module && (
        <main className="lobby">
          <h1>{failed ? 'This world could not be fetched' : ''}</h1>
          {failed && <div className="actions"><button type="button" className="action" onClick={leave}>Back</button><button type="button" className="action primary" onClick={retry}>Try again</button></div>}
        </main>
      )}
      {(!session || leaving) && (
        <Home
          at={at}
          busy={!!session || place !== 'table'}
          lent={!!session || world === 'classic'}
          motion={motion}
          unfinished={unfinished && { world: unfinished.world, resume: () => resume(unfinished) }}
          onPlay={(w) => { setAt('board'); setWay(w); setWorld('classic'); setPlace('invitation'); }}
          onMove={touchMove}
          table={{
            held: world === 'classic' ? null : world,
            gone: !!session || covered,
            found: saved.found,
            ...(saved.last && { last: saved.last }),
            motion: saved.settings.motion,
            unfinished: unfinished && unfinished.world !== 'classic' ? { world: unfinished.world, resume: () => resume(unfinished) } : null,
            onTake: (id) => { setAt('worlds'); setWay(null); setWorld(id); setPlace('invitation'); },
            onStory: () => { setAt('worlds'); setPlace('chapters'); },
          }}
        />
      )}
      {!session && place === 'invitation' && world && (
        <Invitation
          world={world}
          mod={module}
          failed={failed}
          onRetry={retry}
          wish={{ ...saved.wish, world }}
          onSave={(wish) => state.now({ wish })}
          onBegin={start}
          onBack={() => { setWorld(null); setCovered(false); setPlace('table'); }}
          onCovered={() => setCovered(true)}
          way={way}
          motion={motion}
        />
      )}
      {!session && place === 'chapters' && (
        <Chapters done={saved.chapters} onOpen={open} onBack={() => setPlace('table')} />
      )}
    </>
  );
}
