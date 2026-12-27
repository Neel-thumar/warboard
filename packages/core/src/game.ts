import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type { Color, PieceSymbol, Square };
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type Move = { from: Square; to: Square; promotion?: PromotionPiece };

/** Plain data, so it can be sent over a network or used by a mobile app. */
export type GameState = {
  readonly moves: readonly Move[];
  /** FEN of a story chapter that does not begin at the usual start. */
  readonly start?: string;
};

export type Status =
  | { kind: 'playing' }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'draw'; reason: 'stalemate' | 'repetition' | 'fifty-move' | 'material' };

export type Piece = { square: Square; type: PieceSymbol; color: Color };

export type Position = {
  pieces: Piece[];
  turn: Color;
  inCheck: boolean;
  lastMove: Move | null;
  status: Status;
};

export const newGame = (start?: string): GameState => (start ? { moves: [], start } : { moves: [] });

const replayed = new WeakMap<GameState, Chess>();

// Replays from the start because repetition detection needs the whole history. One state is asked
// about several times per move, so the board is kept; nothing below changes it.
function replay(state: GameState): Chess {
  let chess = replayed.get(state);
  if (!chess) {
    chess = new Chess(state.start);
    for (const move of state.moves) chess.move(move);
    replayed.set(state, chess);
  }
  return chess;
}

export function statusOf(chess: Chess): Status {
  if (chess.isCheckmate()) return { kind: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' };
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'material' };
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'repetition' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty-move' };
  return { kind: 'playing' };
}

export function getPosition(state: GameState): Position {
  const chess = replay(state);
  return {
    pieces: chess.board().flatMap((row) => row.filter((p) => p !== null)),
    turn: chess.turn(),
    inCheck: chess.inCheck(),
    lastMove: state.moves.at(-1) ?? null,
    status: statusOf(chess),
  };
}

function movesFrom(chess: Chess, from: Square) {
  return statusOf(chess).kind === 'playing' ? chess.moves({ square: from, verbose: true }) : [];
}

export function legalTargets(state: GameState, from: Square): Square[] {
  return [...new Set(movesFrom(replay(state), from).map((m) => m.to))];
}

export function needsPromotion(state: GameState, from: Square, to: Square): boolean {
  return movesFrom(replay(state), from).some((m) => m.to === to && m.promotion !== undefined);
}

/** Checks a stored move list in one pass (makeMove replays the game each time). Null if any move is not allowed. */
export function restoreGame(moves: readonly Move[], start?: string): GameState | null {
  const chess = new Chess(start);
  for (const move of moves) {
    const legal = movesFrom(chess, move.from).some((m) => m.to === move.to && m.promotion === move.promotion);
    if (!legal) return null;
    chess.move(move);
  }
  return { ...newGame(start), moves: [...moves] };
}

export const fenOf = (state: GameState): string => replay(state).fen();

/** Returns the next state, or null if the move is not allowed. */
export function makeMove(state: GameState, move: Move): GameState | null {
  const legal = movesFrom(replay(state), move.from).some(
    (m) => m.to === move.to && m.promotion === move.promotion,
  );
  return legal ? { ...state, moves: [...state.moves, move] } : null;
}
