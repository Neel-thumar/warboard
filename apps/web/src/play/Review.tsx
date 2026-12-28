/**
 * The game review: an evaluation bar beside the board, a graph of the game, a mark on every move and the engine's
 * best move as an arrow. Only for a finished game. It takes the place of the world's interface.
 */
import { getTimeline, makeMove, type Beat, type Color, type GameState, type Move, type Result } from '@chess/core';
import { MATE, MATED, type Judged } from '@chess/engine';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useWide } from '../ui/useWide';
import { askReview } from './coach';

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

/** Centipawns a move may give away before it is called by these names. */
const SLIP = 90, MISTAKE = 220, BLUNDER = 400;
type Grade = 'best' | 'good' | 'slip' | 'mistake' | 'blunder' | 'mate';
const NAMES: Record<Grade, [mark: string, word: string]> = {
  best: ['★', 'Best move'], good: ['', 'Good move'], slip: ['?!', 'Inaccuracy'], mistake: ['?', 'Mistake'], blunder: ['??', 'Blunder'], mate: ['??', 'Missed mate'],
};

/** A score seen by White. */
type Score = number;
const mateIn = (score: Score) => Math.ceil((MATE - Math.abs(score)) / 2);
const words = (score: Score) => (Math.abs(score) >= MATED ? (mateIn(score) ? `M${mateIn(score)}` : '#') : `${score > 0 ? '+' : ''}${(score / 100).toFixed(1)}`);
/** How much of the bar is White's: the chance to win, roughly. */
const share = (score: Score) => (Math.abs(score) >= MATED ? (score > 0 ? 1 : 0) : 1 / (1 + 10 ** (-score / 400)));
/** How good one move was, 0 to 100, from the winning chances it gave away (the curve lichess publishes). */
const accuracy = (before: number, after: number) =>
  Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, share(before) - share(after)) * 100) - 3.1669));

const number = (ply: number) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}`;

/** Kept per judged move: naming one replays the game, and the report is made again for every move read. */
const named = new WeakMap<Judged, string>();
function sanOf(game: GameState, j: Judged) {
  let san = named.get(j);
  if (san === undefined) {
    const after = makeMove({ ...game, moves: game.moves.slice(0, j.ply - 1) }, j.best as Move);
    named.set(j, (san = after ? getTimeline(after).events.at(-1)!.san : ''));
  }
  return san;
}
/** What the engine thinks of the game, ready to show. `best` is the move to make in the position after `view` plies. */
export function useReport(game: GameState, beats: Beat[], judged: Judged[], result: Result | null) {
  return useMemo(() => {
    const flip = (j: Judged) => (beats[j.ply - 1]!.color === 'w' ? 1 : -1);
    const moves = judged.map((j) => {
      const beat = beats[j.ply - 1]!, played = game.moves[j.ply - 1]!;
      const same = played.from === j.best.from && played.to === j.best.to && (played.promotion ?? '') === (j.best.promotion ?? '');
      const grade: Grade = same || beat.end?.kind === 'checkmate' ? 'best' : j.missedMate ? 'mate'
        : j.lost >= BLUNDER ? 'blunder' : j.lost >= MISTAKE ? 'mistake' : j.lost >= SLIP ? 'slip' : 'good';
      return { grade, color: beat.color, accuracy: grade === 'best' ? 100 : accuracy(j.before, j.after), best: sanOf(game, j) };
    });
    // A finished position needs no search: mate is mate, a draw is level.
    const scores: Score[] = judged.length ? [judged[0]!.before * flip(judged[0]!), ...judged.map((j) => {
      const end = beats[j.ply - 1]!.end;
      return end ? (end.kind === 'checkmate' ? (end.winner === 'w' ? MATE : -MATE) : 0) : j.after * flip(j);
    })] : [];
    const sides = (['w', 'b'] as const).map((color) => {
      const mine = moves.filter((m) => m.color === color);
      const count = (...grades: Grade[]) => mine.filter((m) => grades.includes(m.grade)).length;
      return {
        color, accuracy: mine.length ? Math.round(mine.reduce((s, m) => s + m.accuracy, 0) / mine.length) : null,
        best: count('best'), slips: count('slip'), mistakes: count('mistake'), blunders: count('blunder', 'mate'),
      };
    });
    return { moves, scores, sides, won: result?.winner ?? null };
  }, [game, beats, judged, result]);
}
export type Report = ReturnType<typeof useReport>;

/** The evaluation beside the board; White's part is at White's end of the board. */
export function EvalBar({ score, flipped, bottom }: { score: Score | undefined; flipped: boolean; bottom: number }) {
  const white = score === undefined ? 0.5 : share(score);
  const text = score === undefined ? '…' : words(score).replace('+', '');
  return (
    <div className="rv-bar" data-edge="left" style={{ bottom }} role="img" aria-label={score === undefined ? 'Not read yet' : `Evaluation ${words(score)}, seen by White`}>
      <div className={`rv-bar-track ${flipped ? 'flipped' : ''}`}><i style={{ height: `${white * 100}%` }} /></div>
      <b className={(score ?? 0) >= 0 !== flipped ? 'low' : 'high'}>{text.replace('-', '')}</b>
    </div>
  );
}

function Graph({ scores, total, view, onView }: { scores: Score[]; total: number; view: number; onView(ply: number): void }) {
  const x = (ply: number) => (total ? (ply / total) * 100 : 0);
  const y = (s: Score) => 40 - share(s) * 40;
  const line = scores.map((s, i) => `${x(i)},${y(s).toFixed(2)}`).join(' ');
  return (
    <svg className="rv-graph" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"
      onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); onView(Math.max(0, Math.min(total, Math.round(((e.clientX - r.left) / r.width) * total)))); }}>
      {scores.length > 0 && <polygon points={`0,40 ${line} ${x(scores.length - 1)},40`} />}
      <path d="M0 20H100" />
      <path className="now" d={`M${x(view)} 0V40`} />
    </svg>
  );
}

type Props = {
  report: Report; beats: Beat[]; found: Lookback; view: number; names: Record<Color, string>;
  arrow: boolean; onArrow(on: boolean): void;
  walk: ReactNode;
  onView(ply: number): void;
  onCopy(): Promise<boolean>;
  onClose(): void;
};
export function ReviewPanel({ report, beats, found, view, names, arrow, onArrow, walk, onView, onCopy, onClose }: Props) {
  const [copied, setCopied] = useState('');
  const wide = useWide();
  const { moves, scores, sides } = report, total = beats.length;
  const made = moves[view - 1], next = moves[view];
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const box = list.current!, now = box.querySelector('[aria-current]');
    if (!now) { box.scrollTop = 0; return; }
    const o = box.getBoundingClientRect(), n = now.getBoundingClientRect();
    box.scrollTop += n.top - o.top - (o.height - n.height) / 2;
  }, [view]);
  const move = (ply: number) => {
    const beat = beats[ply - 1];
    if (!beat) return null;
    const grade = moves[ply - 1]?.grade;
    return (
      <button type="button" key={ply} aria-current={ply === view ? 'step' : undefined} onClick={() => onView(ply)}
        aria-label={`${number(ply)} ${beat.san}${grade ? `, ${NAMES[grade][1]}` : ''}`}>
        {beat.san}{grade && NAMES[grade][0] && <b className={`rv-${grade}`}>{NAMES[grade][0]}</b>}
      </button>
    );
  };
  return (
    <section className="rv" data-edge={wide ? 'right' : 'bottom'} aria-label="Game review">
      <header>
        <h2>Game review</h2>
        <button type="button" className="action" onClick={() => void onCopy().then((ok) => setCopied(ok ? 'Copied' : 'Could not copy'))}>{copied || 'Copy'}</button>
        <button type="button" className="action primary" onClick={onClose}>Done</button>
      </header>
      {found.state === 'failed' && <p role="status">The game could not be read on this device.</p>}
      {found.state === 'working' && <div className="rv-wait" role="status"><span>Reading move {Math.min(total, found.judged.length + 1)} of {total}</span><progress max={total} value={found.judged.length} /></div>}
      {found.state === 'done' && (
        <table className="rv-sides">
          <thead><tr><th scope="col">Side</th><th scope="col">Accuracy</th><th scope="col" title="Best moves">★</th><th scope="col" title="Inaccuracies">?!</th><th scope="col" title="Mistakes">?</th><th scope="col" title="Blunders">??</th></tr></thead>
          <tbody>{sides.map((s) => <tr key={s.color}><th scope="row">{names[s.color]}</th><td>{s.accuracy === null ? '–' : `${s.accuracy}%`}</td><td>{s.best}</td><td>{s.slips}</td><td>{s.mistakes}</td><td>{s.blunders}</td></tr>)}</tbody>
        </table>
      )}
      <Graph scores={scores} total={total} view={view} onView={onView} />
      <div className="rv-said" aria-live="polite">
        {made ? (
          <p><b className={`rv-${made.grade}`}>{number(view)} {beats[view - 1]!.san}: {NAMES[made.grade][1]}.</b>{' '}
            {made.grade !== 'best' && made.grade !== 'good' && <button type="button" onClick={() => onView(view - 1)}>Best was {made.best}</button>}</p>
        ) : <p>{view ? 'Reading…' : 'The starting position.'}</p>}
        <p>{next ? <>Best now: <b>{next.best}</b></> : ' '}</p>
      </div>
      {walk}
      <ol className="rv-moves" ref={list} aria-label="Moves">
        {Array.from({ length: Math.ceil(total / 2) }, (_, i) => <li key={i}><span>{i + 1}.</span>{move(i * 2 + 1)}{move(i * 2 + 2)}</li>)}
      </ol>
      <label className="rv-check"><input type="checkbox" checked={arrow} onChange={(e) => onArrow(e.target.checked)} /> Show the best move on the board</label>
    </section>
  );
}
