import { Board, CASTLE, moveName, START_FEN } from './board';
import { distance } from './evaluate';
import { mix, random } from './random';
import { type Line, type Limits, MATE, MATED, Searcher } from './search';
import type { Style, Taste } from './styles';
import { PAWN } from './tables';

/** The same shape as GameState in @chess/core. */
export type Game = {
  readonly moves: readonly { from: string; to: string; promotion?: string }[];
  readonly start?: string;
};
export type PlainMove = { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' };

export type ThinkOptions = {
  seed?: number;
  /** Milliseconds left on this player's clock. */
  clock?: { remaining: number; increment: number };
  /** Ignore time and stop on nodes only, so the same seed always gives the same move. */
  repeatable?: boolean;
};

export type Thought = {
  move: PlainMove;
  /** How long the move should seem to take in total, in ms. */
  pause: number;
  /** Would accept a draw in this position. */
  acceptsDraw: boolean;
  /** Would rather give the game up than play this move. */
  resigns: boolean;
  /** For tests and measurements. Never show these to a player. */
  score: number;
  depth: number;
  nodes: number;
};

/** The board after a game's moves, or null if a move is not legal. */
export function boardOf(game: Game): Board | null {
  const board = new Board(game.start ?? START_FEN);
  for (const { from, to, promotion = '' } of game.moves) {
    const move = board.find(from + to + promotion);
    if (!move) return null;
    board.make(move);
    board.forget();
  }
  return board;
}

/** Plays like one character. Keep one for a whole game: it remembers what it has already worked out. */
export class Player {
  private readonly searcher = new Searcher();
  private seen: { side: number; start?: string; plies: number } | null = null;

  constructor(readonly style: Style) {}

  /** Null if the game is over or not valid. */
  think(game: Game, { seed = 1, clock, repeatable }: ThinkOptions = {}): Thought | null {
    const { style } = this;
    const board = boardOf(game);
    if (!board) return null;
    const legal = board.legalMoves();
    if (!legal.length) return null;
    const ply = game.moves.length;
    this.refresh(board, game);

    const dice = random(mix(seed) ^ Math.imul(ply + 1, 0x5bd1e995));
    const left = board.count[0]! + board.count[1]!;
    const wish = this.opening(game, board, dice);
    // Against a lone king everybody concentrates: fifty moves of wandering about are no fun for either.
    const chase = board.count[board.side ? 0 : 1] === 1;
    const limits: Limits = {
      depth: chase ? Math.max(5, style.endDepth) : left <= 7 || board.phase <= 6 ? style.endDepth : style.depth,
      nodes: style.nodes,
      margin: chase ? 0 : wish ? Math.max(90, style.margin) : style.margin,
      overlook: chase ? 0 : style.overlook,
      weights: style.weights,
      seed: Math.floor(dice() * 1e9),
    };
    if (legal.length === 1) limits.depth = Math.min(limits.depth, 4);
    const ms = clock ? Math.min(style.ms, Math.max(20, clock.remaining / 40 + clock.increment * 0.5)) : style.ms;
    if (!repeatable) limits.ms = ms;

    let found = this.searcher.search(board, limits);
    const { nodes, depth } = found;
    let best = found.lines[0]!;
    if (best.score >= MATE - 1 && dice() < style.missesMate) {
      const other = this.searcher.search(board, { ...limits, without: legal.filter((m) => mates(board, m)) });
      if (other.lines.length) found = other;
    } else if (dice() >= style.missesMate) {
      // Whatever else it overlooks, it does not walk into mate in one if there is another way.
      const safe = found.lines.filter((l) => !allowsMate(board, l.move));
      if (safe.length) found = { ...found, lines: safe };
      else {
        const without = legal.filter((m) => allowsMate(board, m));
        const other = without.length < legal.length ? this.searcher.search(board, { ...limits, without }) : found;
        if (other.lines.length) found = other;
      }
    }
    best = found.lines[0]!;
    const chosen = found.lines.find((l) => l.move === wish && best.score < MATED) ?? this.pick(board, found.lines, dice);
    const name = moveName(chosen.move);

    return {
      move: { from: name.slice(0, 2), to: name.slice(2, 4), ...(name[4] && { promotion: name[4] as 'q' }) },
      pause: this.pause(game, board, found.lines.length, legal.length, dice, clock),
      acceptsDraw: this.acceptsDraw(best.score, ply, board),
      resigns: style.resignsBelow !== undefined && ply > 60 && best.score < style.resignsBelow,
      score: chosen.score,
      depth,
      nodes,
    };
  }

  /** Would the player holding this colour accept a draw now? Works on either side's turn. */
  answerDraw(game: Game, color: 'w' | 'b'): boolean {
    const board = boardOf(game);
    if (!board?.legalMoves().length) return false;
    this.refresh(board, game);
    const { depth, weights, nodes, ms } = this.style;
    const mine = (color === 'w') === (board.side === 0);
    // Judged from its own side of the board; on the other's turn it does not count on its own weights.
    const { lines } = this.searcher.search(board, { depth: Math.min(8, depth + 1), nodes: Math.min(nodes, 150_000), ms, ...(mine && { weights }) });
    this.seen = null;
    const score = lines[0]!.score;
    return this.acceptsDraw(mine ? score : -score, game.moves.length, board);
  }

  private acceptsDraw(score: number, ply: number, board: Board): boolean {
    const { after, worse, level } = this.style.draw;
    if (ply < after) return false;
    if (score <= -worse) return true;
    return Math.abs(score) <= level && (board.phase <= 10 || board.half >= 30);
  }

  /** What was worked out stays useful only in the same game, seen from the same side. */
  private refresh(board: Board, { start, moves }: Game): void {
    const now = { side: board.side, plies: moves.length, ...(start !== undefined && { start }) };
    const s = this.seen;
    if (!s || this.style.overlook || s.side !== now.side || s.start !== now.start || now.plies <= s.plies) this.searcher.forget();
    this.seen = now;
  }

  /** The move of a favourite opening that fits the game so far, or 0. */
  private opening(game: Game, board: Board, dice: () => number): number {
    const roll = dice();
    if (game.start) return 0;
    const played = game.moves.map((m) => m.from + m.to);
    const next = (board.side ? this.style.black : this.style.white)
      .map((line) => line.split(' '))
      .filter((line) => line.length > played.length && played.every((m, i) => line[i] === '*' || line[i] === m))
      .map((line) => board.find(line[played.length]!))
      .filter((m) => m);
    return next[Math.floor(roll * next.length)] ?? 0;
  }

  private pick(board: Board, lines: Line[], dice: () => number): Line {
    if (lines[0]!.score >= MATED) return lines[0]!;
    let best = lines[0]!, most = -Infinity;
    for (const line of lines) {
      // Noise with this shape makes the chance of a move fall off smoothly with how much worse it is.
      const noise = -Math.log(-Math.log(dice() * 0.998 + 0.001)) * this.style.whim;
      const appeal = line.score + liking(board, line.move, this.style.taste) + noise;
      if (appeal > most) [best, most] = [line, appeal];
    }
    return best;
  }

  /** Quick when there is little to decide, slower with a real choice, never a burden on the clock. */
  private pause(game: Game, board: Board, close: number, legal: number, dice: () => number, clock: ThinkOptions['clock']): number {
    const [short, long] = this.style.pace;
    const last = game.moves.at(-1);
    let weight = 0.15 + dice() * 0.5 + Math.min(0.35, close * 0.05);
    if (game.moves.length < 8) weight *= 0.5;
    if (legal === 1 || (last && board.half === 0 && legal < 6)) weight *= 0.3;
    if (dice() < 0.06 && game.moves.length > 12) weight += 0.6;
    let ms = short + (long - short) * weight;
    if (clock) ms = Math.min(ms, clock.remaining / 45 + clock.increment * 0.6);
    return Math.round(ms);
  }
}

function mates(board: Board, move: number): boolean {
  board.make(move);
  const mate = board.inCheck() && !board.legalMoves().length;
  board.unmake();
  return mate;
}

function allowsMate(board: Board, move: number): boolean {
  board.make(move);
  const mate = board.legalMoves().some((m) => mates(board, m));
  board.unmake();
  return mate;
}

function liking(board: Board, move: number, taste: Taste): number {
  const from = move & 127, to = (move >> 7) & 127;
  const type = (move >> 14) & 7, captured = (move >> 17) & 7;
  const black = board.side !== 0;
  const gained = black ? (from >> 4) - (to >> 4) : (to >> 4) - (from >> 4);
  const enemy = board.king[black ? 0 : 1]!;
  let sum = gained * (taste.forward ?? 0) + (distance(from, enemy) - distance(to, enemy)) * (taste.closer ?? 0);
  if (type === PAWN) sum += taste.pawn ?? 0;
  if (captured) sum += taste.capture ?? 0;
  if (captured && captured === type && type !== PAWN) sum += taste.trade ?? 0;
  if ((move >> 20) & 7) sum += taste.promote ?? 0;
  if (((move >> 23) & 3) === CASTLE) sum += taste.castle ?? 0;
  if (black ? to >> 4 > 3 : to >> 4 < 4) sum += taste.home ?? 0;
  if (taste.check) {
    board.make(move);
    if (board.inCheck()) sum += taste.check;
    board.unmake();
  }
  return sum;
}
