import type { Color } from 'chess.js';
import { newClock, pauseClock, pressClock, resumeClock, stopClock, timeLeft, type Clock, type TimeControl } from './clock';
import { getPosition, makeMove, newGame, type GameState, type Move, type Piece } from './game';

export type ResultReason =
  | 'checkmate' | 'stalemate' | 'repetition' | 'fifty-move' | 'material'
  | 'agreement' | 'resign' | 'timeout';
export type Result = { winner: Color | null; reason: ResultReason };

/** Plain data: safe to store or send. */
export type Match = {
  game: GameState;
  timeControl: TimeControl | null;
  clock: Clock | null;
  result: Result | null;
  drawOffer: Color | null;
  /** Ply at which each side last offered a draw (one offer per move). */
  offeredAt: Partial<Record<Color, number>>;
};

export const newMatch = (timeControl: TimeControl | null = null, start?: string): Match => ({
  game: newGame(start),
  timeControl,
  clock: timeControl && newClock(timeControl),
  result: null,
  drawOffer: null,
  offeredAt: {},
});

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const squareShade = (p: Piece) => (p.square.charCodeAt(0) + Number(p.square[1])) % 2;

/**
 * False only when `color` cannot possibly checkmate (used for flag fall and resignation).
 * Blocked dead positions are not detected.
 */
export function canMate(pieces: readonly Piece[], color: Color): boolean {
  const mine = pieces.filter((p) => p.color === color && p.type !== 'k');
  const theirs = pieces.filter((p) => p.color !== color && p.type !== 'k');
  if (mine.length === 0) return false;
  if (mine.length === 1 && mine[0]!.type === 'n') return theirs.some((p) => p.type !== 'q');
  if (mine.every((p) => p.type === 'b')) {
    const shade = squareShade(mine[0]!);
    if (mine.some((p) => squareShade(p) !== shade)) return true;
    return theirs.some((p) => p.type === 'p' || p.type === 'n' || (p.type === 'b' && squareShade(p) !== shade));
  }
  return true;
}

const finish = (match: Match, result: Result, now: number): Match => ({
  ...match,
  result,
  drawOffer: null,
  clock: match.clock && stopClock(match.clock, now),
});

function forfeit(match: Match, loser: Color, reason: 'resign' | 'timeout', now: number): Match {
  const winner = canMate(getPosition(match.game).pieces, other(loser)) ? other(loser) : null;
  return finish(match, { winner, reason }, now);
}

/** Ends the game if the running clock has reached zero. Returns the same object otherwise. */
export function checkFlag(match: Match, now: number): Match {
  const running = match.clock?.running;
  if (match.result || !match.clock || !running || timeLeft(match.clock, running, now) > 0) return match;
  return forfeit(match, running, 'timeout', now);
}

/** Returns the same object if the move is not allowed. */
export function playMove(match: Match, move: Move, now: number): Match {
  const flagged = checkFlag(match, now);
  if (flagged.result || flagged.clock?.paused) return flagged;
  const mover = getPosition(match.game).turn;
  const game = makeMove(match.game, move);
  if (!game) return match;
  const next: Match = {
    ...match,
    game,
    // An offer stays open only for the opponent of whoever offered it.
    drawOffer: match.drawOffer === mover ? match.drawOffer : null,
    clock: match.clock && pressClock(match.clock, mover, now),
  };
  const { status } = getPosition(game);
  if (status.kind === 'checkmate') return finish(next, { winner: status.winner, reason: 'checkmate' }, now);
  if (status.kind === 'draw') return finish(next, { winner: null, reason: status.reason }, now);
  return next;
}

export function resign(match: Match, color: Color, now: number): Match {
  return match.result ? match : forfeit(match, color, 'resign', now);
}

export function offerDraw(match: Match, color: Color): Match {
  const ply = match.game.moves.length;
  if (match.result || match.drawOffer || match.offeredAt[color] === ply) return match;
  return { ...match, drawOffer: color, offeredAt: { ...match.offeredAt, [color]: ply } };
}

export function answerDraw(match: Match, accept: boolean, now: number): Match {
  if (match.result || !match.drawOffer) return match;
  return accept ? finish(match, { winner: null, reason: 'agreement' }, now) : { ...match, drawOffer: null };
}

export function setPaused(match: Match, paused: boolean, now: number): Match {
  if (match.result || !match.clock || match.clock.paused === paused) return match;
  return { ...match, clock: paused ? pauseClock(match.clock, now) : resumeClock(match.clock, now) };
}

/** Undoes moves, for games without a clock against the computer. Returns the same object if not possible. */
export function takeBack(match: Match, plies: number): Match {
  const { moves } = match.game;
  if (match.clock || match.result || plies < 1 || moves.length < plies) return match;
  return { ...match, game: { ...match.game, moves: moves.slice(0, -plies) }, drawOffer: null, offeredAt: {} };
}
