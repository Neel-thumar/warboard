/** The teacher: looks at a position without a character's habits. Only for a hint somebody asked for, and for a finished game. */
import { moveName } from './board';
import { boardOf, type Game, type PlainMove } from './player';
import { MATE, MATED, Searcher } from './search';

const plain = (move: number): PlainMove => {
  const name = moveName(move);
  return { from: name.slice(0, 2), to: name.slice(2, 4), ...(name[4] && { promotion: name[4] as 'q' }) };
};
/** Beyond this a side is winning anyway; more makes no difference to a person. */
const cap = (score: number) => Math.max(-1000, Math.min(1000, score));

export type Judged = {
  ply: number;
  /** What would have been best in the position before this move. */
  best: PlainMove;
  /** How much the move gave away, in centipawns, 0 = as good as the best. */
  lost: number;
  /** The best was a mate that was there to be given, and was not. */
  missedMate: boolean;
  /** The position before and after the move, seen by the side that made it: centipawns, or near ±`MATE` for a mate. */
  before: number;
  after: number;
};
type Limits = { depth: number; nodes: number; ms?: number };
const CARE: Limits = { depth: 9, nodes: 400_000, ms: 700 };
const GLANCE: Limits = { depth: 8, nodes: 150_000, ms: 350 };

/** A good move here, or null if there is none. */
export function hint(game: Game, limits: Limits = CARE): PlainMove | null {
  const board = boardOf(game);
  if (!board?.legalMoves().length) return null;
  const { lines } = new Searcher().search(board, limits);
  return lines[0] ? plain(lines[0].move) : null;
}

/** Judges every move of a finished game, one at a time, so that the caller can show how far it is. */
export function* judge(game: Game, limits: Limits = GLANCE): Generator<Judged> {
  const searcher = new Searcher();
  const look = (plies: number) => {
    const board = boardOf({ ...game, moves: game.moves.slice(0, plies) });
    if (!board) return null;
    if (!board.legalMoves().length) return { move: 0, score: board.inCheck() ? -MATE : 0 };
    return searcher.search(board, limits).lines[0]!;
  };
  let before = look(0);
  for (let ply = 1; ply <= game.moves.length; ply++) {
    const after = look(ply);
    if (!before || !after) return;
    const best = plain(before.move), m = game.moves[ply - 1]!;
    const same = best.from === m.from && best.to === m.to && (best.promotion ?? '') === (m.promotion ?? '');
    const given = after.score <= -MATED;
    yield { ply, best, lost: same || given ? 0 : Math.max(0, cap(before.score) - cap(-after.score)), missedMate: !same && !given && before.score >= MATED && -after.score < MATED, before: before.score, after: -after.score };
    before = after;
  }
}
