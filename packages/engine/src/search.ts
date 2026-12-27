import { type Board, EN_PASSANT } from './board';
import { evaluate, PLAIN, type Weights } from './evaluate';
import { mix } from './random';
import { KING, PAWN, QUEEN, ROOK, VALUE } from './tables';

export const MATE = 30000;
/** Scores beyond this are forced mates. */
export const MATED = MATE - 256;
const INF = 32000;
const MAX_PLY = 96;

export type Limits = {
  depth: number;
  /** Search nodes. Stopping on nodes is repeatable, stopping on time is not. */
  nodes?: number;
  ms?: number;
  /** Also returns exact scores of the moves at most this much worse than the best (centipawns). */
  margin?: number;
  /** Chance (0-1) of overlooking a reply of the other side, higher for long-range ones. */
  overlook?: number;
  seed?: number;
  weights?: Weights;
  /** Moves not to consider at all. */
  without?: readonly number[];
};
export type Line = { move: number; score: number };
export type Found = {
  /** Best first; only moves within the margin. Empty if there is no legal move. */
  lines: Line[];
  depth: number;
  nodes: number;
};

const SIZE = 1 << 18;
const JUDGED = 1 << 15;
const EXACT = 1, LOWER = 2, UPPER = 3;

const REDUCE = new Uint8Array(64 * 64);
for (let d = 1; d < 64; d++) for (let m = 1; m < 64; m++) REDUCE[d * 64 + m] = Math.floor(0.55 + (Math.log(d) * Math.log(m)) / 2.1);

const pieceCount = ({ count, number }: Board) => count[0]! + count[1]! - number[PAWN]! - number[PAWN | 8]!;

/** One searcher keeps its memory between moves of a game. `forget` it for a new game. */
export class Searcher {
  /** Four numbers for each position, side by side: key, move, score, and kind | age << 2 | depth << 8. */
  private readonly table = new Int32Array(SIZE * 4);
  /** Key and score of positions already judged. */
  private readonly judged = new Int32Array(JUDGED * 2);
  private age = 0;

  private readonly moves = new Int32Array(MAX_PLY * 256);
  private readonly order = new Int32Array(MAX_PLY * 256);
  private readonly killers = new Int32Array(MAX_PLY * 2);
  private readonly history = new Int32Array(16 << 7);
  private readonly counter = new Int32Array(16 << 7);
  private readonly evals = new Int32Array(MAX_PLY + 2);

  private board!: Board;
  private white = PLAIN;
  private black = PLAIN;
  private me = 0;
  private nodes = 0;
  private maxNodes = 0;
  private deadline = 0;
  private stopped = false;
  private overlook = 0;
  private trades = 0;
  /** Pieces on the board, without pawns, when the search began. */
  private pieces = 0;
  private seed = 0;

  forget(): void {
    this.table.fill(0);
    this.history.fill(0);
    this.counter.fill(0);
  }

  search(board: Board, limits: Limits): Found {
    this.board = board;
    this.me = board.side;
    const weights = limits.weights ?? PLAIN;
    this.white = this.me ? PLAIN : weights;
    this.black = this.me ? weights : PLAIN;
    this.trades = weights.trades;
    this.pieces = pieceCount(board);
    this.nodes = 0;
    this.maxNodes = limits.nodes ?? Infinity;
    this.deadline = limits.ms === undefined ? Infinity : Date.now() + limits.ms;
    this.stopped = false;
    this.judged.fill(0); // the two sides may see the board differently each time
    this.seed = mix((limits.seed ?? 0) + 77);
    this.overlook = Math.floor((limits.overlook ?? 0) * 65536);
    this.age = (this.age + 1) & 63;
    this.killers.fill(0);
    for (let i = 0; i < this.history.length; i++) this.history[i]! >>= 3;
    const margin = limits.margin ?? 0;
    const started = Date.now();

    let lines: Line[] = board.legalMoves().filter((m) => !limits.without?.includes(m)).map((move) => ({ move, score: 0 }));
    if (!lines.length) return { lines, depth: 0, nodes: 0 };
    let found: Line[] = [...lines].sort((a, b) => this.rank(b.move) - this.rank(a.move));
    lines = found;
    let reached = 0;

    for (let depth = 1; depth <= Math.min(limits.depth, MAX_PLY - 32); depth++) {
      const next: Line[] = [];
      let best = -INF;
      let improved = false;
      const inCheck = board.inCheck();
      for (let i = 0; i < lines.length; i++) {
        const { move } = lines[i]!;
        const floor = Math.max(-INF, best - margin - 1);
        board.make(move);
        const checks = board.inCheck();
        let score: number;
        if (i === 0) score = -this.negamax(depth - 1, -INF, INF, 1, move, checks, true);
        else {
          const r = depth > 3 && i > 5 && !inCheck && !checks && !((move >> 17) & 7) && !((move >> 20) & 7) ? 1 : 0;
          score = -this.negamax(depth - 1 - r, -floor - 1, -floor, 1, move, checks, true);
          if (score > floor && !this.stopped) score = -this.negamax(depth - 1, -INF, -floor, 1, move, checks, true);
        }
        board.unmake();
        if (this.stopped) break;
        next.push({ move, score: score || 0 }); // no minus zero
        if (score > best) {
          if (i > 0) improved = true;
          best = score;
        }
      }
      if (this.stopped && !(improved && next.length)) break;
      if (!this.stopped) reached = depth;
      // Array.sort is stable, so moves that failed low keep their earlier order.
      next.sort((a, b) => b.score - a.score);
      found = next.filter((l) => l.score >= best - margin);
      if (this.stopped) break;
      lines = next;
      if (best >= MATE - depth || (lines.length === 1 && depth >= 4)) break;
      // The next depth would hardly finish.
      if (limits.ms !== undefined && Date.now() - started > limits.ms * 0.55) break;
    }
    return { lines: found, depth: reached, nodes: this.nodes };
  }

  /** First guess at a move before anything has been searched. */
  private rank(move: number): number {
    const captured = (move >> 17) & 7;
    return captured ? 1000 + VALUE[captured]! * 10 - VALUE[(move >> 14) & 7]! / 10 + this.board.exchange(move) : (move >> 20) & 7;
  }

  /** Would this player fail to see that reply? The same answer for the whole turn. */
  private misses(move: number, last: number): boolean {
    const to = (move >> 7) & 127;
    if (to === ((last >> 7) & 127)) return false; // everybody sees a recapture
    const type = (move >> 14) & 7;
    const far = type > 2 && type < KING && Math.max(Math.abs((to & 7) - (move & 7)), Math.abs((to >> 4) - ((move >> 4) & 7))) > 3;
    // Long lines are the easiest to miss. Pawns, and threats to the queen, are the hardest.
    let chance = far ? this.overlook * 2 : type === PAWN ? this.overlook * 0.4 : this.overlook;
    if (((move >> 17) & 7) === QUEEN) chance *= 0.3;
    return (mix((move & 0xfffff) ^ this.seed) & 0xffff) < chance;
  }

  private judge(): number {
    const { judged, board } = this;
    const i = ((board.lo >>> 3) & (JUDGED - 1)) * 2;
    if (judged[i] === board.hi) return judged[i + 1]!;
    judged[i] = board.hi;
    let score = evaluate(board, this.white, this.black);
    if (this.trades) score += (board.side === this.me ? this.trades : -this.trades) * (this.pieces - pieceCount(board));
    return (judged[i + 1] = score);
  }

  private store(depth: number, ply: number, score: number, kind: number, move: number): void {
    const { table, board } = this;
    const i = (board.lo & (SIZE - 1)) * 4;
    const info = table[i + 3]!;
    if (info) {
      const same = table[i] === board.hi;
      const held = info >> 8;
      if (!same && ((info >> 2) & 63) === this.age && held > depth + 3) return;
      if (same && kind !== EXACT && held > depth + 2) return;
      if (same && !move) move = table[i + 1]!;
    }
    table[i] = board.hi;
    table[i + 1] = move;
    table[i + 2] = score > MATED ? score + ply : score < -MATED ? score - ply : score;
    table[i + 3] = kind | (this.age << 2) | (depth << 8);
  }

  private tick(): boolean {
    if (++this.nodes >= this.maxNodes || ((this.nodes & 1023) === 0 && Date.now() >= this.deadline)) this.stopped = true;
    return this.stopped;
  }

  /** Moves the most promising remaining move to position i. */
  private pick(i: number, end: number): number {
    const { moves, order } = this;
    let best = i;
    for (let j = i + 1; j < end; j++) if (order[j]! > order[best]!) best = j;
    const m = moves[best]!, s = order[best]!;
    moves[best] = moves[i]!;
    order[best] = order[i]!;
    moves[i] = m;
    order[i] = s;
    return m;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, last: number, checked: boolean, mayPass: boolean): number {
    const board = this.board;
    if (checked) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply, 0, last, checked);
    if (this.tick()) return 0;
    if (board.bare() || board.repeats() > 0) return 0;
    if (board.half >= 100 && (!checked || board.legalMoves().length)) return 0;
    if (ply >= MAX_PLY - 2) return this.judge();

    alpha = Math.max(alpha, ply - MATE);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const pv = beta - alpha > 1;
    const { table } = this;
    const slot = (board.lo & (SIZE - 1)) * 4;
    const info = table[slot + 3]!;
    let hashMove = 0;
    if (info && table[slot] === board.hi) {
      hashMove = table[slot + 1]!;
      if (!pv && info >> 8 >= depth && board.half < 90) {
        let s = table[slot + 2]!;
        s = s > MATED ? s - ply : s < -MATED ? s + ply : s;
        const kind = info & 3;
        if (kind === EXACT || (kind === LOWER ? s >= beta : s <= alpha)) return s;
      }
    }

    const us = board.side, foe = us !== this.me;
    const now = checked ? -INF : this.judge();
    this.evals[ply] = now;
    const improving = !checked && ply > 2 && now > this.evals[ply - 2]!;
    const quietPosition = !pv && !checked && Math.abs(beta) < MATED;

    if (quietPosition) {
      if (depth < 7 && now - (improving ? 60 : 85) * depth >= beta) return now;
      if (depth < 3 && now + 260 * depth < alpha) {
        const s = this.quiesce(alpha, beta, ply, 0, last, checked);
        if (s < alpha) return s;
      }
      const n = board.number;
      if (mayPass && depth > 2 && now >= beta && n[ROOK | us]! + n[QUEEN | us]! + n[2 | us]! + n[3 | us]! > 0) {
        const r = 2 + Math.floor(depth / 4) + Math.min(2, Math.floor((now - beta) / 200));
        board.pass();
        const s = -this.negamax(depth - 1 - r, -beta, -beta + 1, ply + 1, 0, false, false);
        board.unpass();
        if (this.stopped) return 0;
        if (s >= beta) return s > MATED ? beta : s;
      }
    }
    // Without a remembered best move, look one ply less deep.
    if (!hashMove && depth > 5) depth--;

    const { moves, order, killers, history } = this;
    const start = ply * 256;
    const end = board.generate(moves, start, false);
    const reply = this.counter[(((last >> 14) & 7) | (us ^ 8)) << 7 | ((last >> 7) & 127)]!;
    for (let i = start; i < end; i++) {
      const m = moves[i]!;
      const captured = (m >> 17) & 7;
      if (m === hashMove) order[i] = 1 << 30;
      else if (captured || (m >> 20) & 7) {
        const type = (m >> 14) & 7;
        const gain = VALUE[captured]! * 16 + (((m >> 20) & 7) === QUEEN ? 9000 : 0) - type;
        order[i] = (captured && VALUE[type]! <= VALUE[captured]!) || board.exchange(m) >= 0 ? (1 << 27) + gain : gain - (1 << 27);
      } else if (m === killers[ply * 2]) order[i] = (1 << 26) + 2;
      else if (m === killers[ply * 2 + 1]) order[i] = (1 << 26) + 1;
      else if (m === reply) order[i] = 1 << 26;
      else order[i] = history[((((m >> 14) & 7) | us) << 7) | ((m >> 7) & 127)]!;
    }

    let best = -INF, bestMove = 0, legal = 0, quiets = 0;
    let kind = UPPER;
    for (let i = start; i < end; i++) {
      const m = this.pick(i, end);
      const loud = (m >> 17) & 7 || (m >> 20) & 7;
      if (!board.make(m, !checked)) continue;
      legal++;
      if (foe && this.overlook && this.misses(m, last)) {
        board.unmake();
        continue;
      }
      const checks = board.checkedBy(m);
      if (!loud) quiets++;
      if (quietPosition && best > -MATED && !checks) {
        const skip = loud
          ? order[i]! < 0 && depth < 4 && now + 120 * depth < alpha
          : (depth < 5 && quiets > 3 + depth * depth * (improving ? 2 : 1)) || (depth < 6 && now + 90 + 95 * depth < alpha);
        if (skip) {
          board.unmake();
          continue;
        }
      }
      let score: number;
      if (best === -INF) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, m, checks, true);
      else {
        let r = 0;
        if (depth > 2 && legal > 3 && !checked && !checks && (!loud || order[i]! < 0)) {
          r = REDUCE[Math.min(63, depth) * 64 + Math.min(63, legal)]!;
          if (pv) r--;
          if (!improving) r++;
          if (order[i]! >= 1 << 26) r--;
          r = Math.max(0, Math.min(depth - 2, r));
        }
        score = -this.negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, m, checks, true);
        if (r && score > alpha) score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, m, checks, true);
        if (score > alpha && score < beta) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, m, checks, true);
      }
      board.unmake();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          kind = EXACT;
          if (score >= beta) {
            kind = LOWER;
            if (!loud) this.reward(m, last, us, depth, ply, start, i);
            break;
          }
        }
      }
    }
    if (!legal) return checked ? ply - MATE : 0;
    // Every reply was overlooked: the position looks as it stands.
    if (best === -INF) return checked ? alpha : now;
    this.store(depth, ply, best, kind, bestMove);
    return best;
  }

  private reward(m: number, last: number, us: number, depth: number, ply: number, start: number, i: number): void {
    const { killers, history, moves } = this;
    if (killers[ply * 2] !== m) {
      killers[ply * 2 + 1] = killers[ply * 2]!;
      killers[ply * 2] = m;
    }
    this.counter[(((last >> 14) & 7) | (us ^ 8)) << 7 | ((last >> 7) & 127)] = m;
    const bonus = Math.min(1200, depth * depth * 8);
    const bump = (move: number, by: number) => {
      const at = ((((move >> 14) & 7) | us) << 7) | ((move >> 7) & 127);
      history[at]! += by - Math.trunc((history[at]! * Math.abs(by)) / 16384);
    };
    bump(m, bonus);
    for (let j = start; j < i; j++) if (!((moves[j]! >> 17) & 7) && !((moves[j]! >> 20) & 7)) bump(moves[j]!, -bonus);
  }

  /** Plays out captures (and answers to checks) until the position is calm enough to judge. */
  private quiesce(alpha: number, beta: number, ply: number, deep: number, last: number, checked: boolean): number {
    if (this.tick()) return 0;
    const board = this.board;
    if (board.bare()) return 0;
    if (ply >= MAX_PLY - 2) return this.judge();
    let best = -INF, now = 0;
    if (!checked) {
      best = now = this.judge();
      if (best >= beta) return best;
      if (best > alpha) alpha = best;
    }
    const { moves, order } = this;
    const foe = board.side !== this.me;
    const start = ply * 256;
    const end = board.generate(moves, start, !checked);
    for (let i = start; i < end; i++) {
      const m = moves[i]!;
      order[i] = VALUE[(m >> 17) & 7]! * 16 + ((m >> 20) & 7) * 2000 - ((m >> 14) & 7);
    }
    let legal = 0;
    for (let i = start; i < end; i++) {
      const m = this.pick(i, end);
      if (!checked) {
        const captured = (m >> 17) & 7, type = (m >> 14) & 7;
        if (now + VALUE[captured]! + ((m >> 20) & 7 ? 860 : 0) + 180 <= alpha) continue;
        if (((m >> 23) & 3) !== EN_PASSANT && VALUE[type]! > VALUE[captured]! && board.exchange(m) < 0) continue;
      }
      if (!board.make(m, !checked)) continue;
      legal++;
      if (foe && this.overlook && this.misses(m, last)) {
        board.unmake();
        continue;
      }
      const score = -this.quiesce(-beta, -alpha, ply + 1, deep + 1, m, deep < 3 && board.checkedBy(m));
      board.unmake();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          if (score >= beta) break;
        }
      }
    }
    if (checked && !legal) return ply - MATE;
    return best === -INF ? alpha : best;
  }
}
