/** Looking back at a finished game: what went well, what cost most, and what was possible instead. */
import { makeMove, type Beat, type Color, type GameState, type Move } from '@chess/core';
import type { Judged } from '@chess/engine';
import { useEffect, useMemo, useState } from 'react';
import { getTimeline } from '@chess/core';
import { Sheet } from '../ui/Sheet';
import { askReview } from './coach';

/** From here on a move is worth talking about (centipawns). */
const SLIP = 90, MISTAKE = 220;
export type Lookback = { judged: Judged[]; state: 'working' | 'done' | 'failed' };

/** Judges the game once, from the moment it is wanted. */
export function useLookback(game: GameState, wanted: boolean): Lookback {
  const [found, set] = useState<Lookback>({ judged: [], state: 'working' });
  useEffect(() => {
    if (!wanted) return;
    const judged: Judged[] = [];
    set({ judged, state: 'working' });
    return askReview(game, (j) => { judged.push(j); set({ judged: [...judged], state: 'working' }); }, (ok) => set((s) => ({ ...s, state: ok ? 'done' : 'failed' })));
  }, [game, wanted]);
  return found;
}
const nameOf = (game: GameState, ply: number, move: Move) => {
  const after = makeMove({ ...game, moves: game.moves.slice(0, ply - 1) }, move);
  return after ? getTimeline(after).events.at(-1)!.san : '';
};
const number = (ply: number) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}`;

type Props = {
  game: GameState; beats: Beat[]; found: Lookback; you: Color | null; names: Record<Color, string>;
  /** Shows the position before this move, with the better one marked. */
  onShow(j: Judged): void;
  /** Shows the position after this move. */
  onView(ply: number): void;
  onCopy(): Promise<boolean>;
  onClose(): void;
};
export function ReviewSheet({ game, beats, found, you, names, onShow, onView, onCopy, onClose }: Props) {
  const [copied, setCopied] = useState<'' | 'Copied' | 'Could not copy'>('');
  const { judged, state } = found, total = beats.length;
  const sides = useMemo(() => (you ? [you] : (['w', 'b'] as const)).map((color) => {
    const mine = judged.filter((j) => (j.ply % 2 === 1) === ((beats[0]?.color ?? 'w') === color));
    const costly = mine.filter((j) => j.lost >= SLIP || j.missedMate).sort((a, b) => Number(b.missedMate) - Number(a.missedMate) || b.lost - a.lost);
    // The best moment: a strong move that did something, not a recapture everybody would have played.
    const weight = (j: Judged) => { const b = beats[j.ply - 1]!; return (b.end?.kind === 'checkmate' ? 100 : 0) + (b.promotion ? 6 : 0) + (b.check ? 3 : 0) + (b.capture ? { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[b.capture.type] : 0) - (b.facts.includes('recapture') ? 4 : 0) + j.ply / 1000; };
    const fine = mine.filter((j) => j.lost < 25).sort((a, b) => weight(b) - weight(a))[0];
    return { color, costly: costly.slice(0, 3), fine, good: mine.length ? Math.round((mine.filter((j) => j.lost < SLIP && !j.missedMate).length / mine.length) * 100) : 0 };
  }), [judged, you, beats]);
  return (
    <Sheet title="Looking back" className="review" onClose={onClose}>
      {state === 'failed' ? <p>The game could not be looked at on this device.</p> : state === 'working' ? (
        <div role="status"><p>Reading the game again, move {Math.min(total, judged.length + 1)} of {total}.</p><progress max={total} value={judged.length} aria-label="Moves read" /></div>
      ) : sides.map(({ color, costly, fine, good }) => (
        <section key={color}>
          {!you && <h3>{names[color]}</h3>}
          <p>{good}% good moves.{!costly.length && ' Nothing here cost much.'}</p>
          <ul>
            {fine && <li><button type="button" onClick={() => onView(fine.ply)}><b>Best moment</b><span>{number(fine.ply)} {beats[fine.ply - 1]!.san}</span></button></li>}
            {costly.map((j, i) => (
              <li key={j.ply}><button type="button" onClick={() => onShow(j)}>
                <b>{i === 0 && j.lost >= MISTAKE ? 'Biggest mistake' : j.missedMate ? 'A mate was missed' : j.lost >= MISTAKE ? 'A mistake' : 'A small slip'}</b>
                <span>{number(j.ply)} {beats[j.ply - 1]!.san}. Better was {nameOf(game, j.ply, j.best as Move)}{j.missedMate ? ', and mate' : ''}.</span>
              </button></li>
            ))}
          </ul>
        </section>
      ))}
      {state === 'done' && <p className="goal">Choose a line to see it on the board.</p>}
      <div className="actions">
        <button type="button" className="action" onClick={() => void onCopy().then((ok) => setCopied(ok ? 'Copied' : 'Could not copy'))}>{copied || 'Copy the game'}</button>
        <button type="button" className="action primary" data-autofocus onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}
