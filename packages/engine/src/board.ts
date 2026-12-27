import { mix } from './random';
import { BISHOP, EG, KING, KNIGHT, MG, PAWN, PHASE, QUEEN, ROOK, VALUE } from './tables';

/**
 * 0x88 board: square = rank * 16 + file, a1 = 0. Piece = type | (black ? 8 : 0).
 * A move is one integer: from | to << 7 | piece type << 14 | captured type << 17 | promotion << 20 | flag << 23.
 */
export const WHITE = 0, BLACK = 8;
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const EN_PASSANT = 1, CASTLE = 2, DOUBLE = 3;
export const fromOf = (m: number) => m & 127;
export const toOf = (m: number) => (m >> 7) & 127;
export const pieceOf = (m: number) => (m >> 14) & 7;
export const capturedOf = (m: number) => (m >> 17) & 7;
export const promotionOf = (m: number) => (m >> 20) & 7;
export const flagOf = (m: number) => (m >> 23) & 3;

const LETTERS = ' pnbrqk';
export const squareName = (sq: number) => 'abcdefgh'[sq & 7]! + ((sq >> 4) + 1);
export const squareAt = (name: string) => (Number(name[1]) - 1) * 16 + name.charCodeAt(0) - 97;
export const moveName = (m: number) =>
  squareName(fromOf(m)) + squareName(toOf(m)) + (promotionOf(m) ? LETTERS[promotionOf(m)]! : '');

export const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
export const KING_STEPS = [16, 1, -16, -1, 17, 15, -17, -15];
/** Rook directions first, then bishop directions. */
export const RAYS = KING_STEPS;

// REACH[to - from + 128]: which piece types could attack over that offset on an empty board; STEP: the way there.
const REACH = new Uint8Array(256);
const STEP = new Int8Array(256);
for (const s of KNIGHT_STEPS) REACH[s + 128]! |= 1 << KNIGHT;
RAYS.forEach((s, i) => {
  REACH[s + 128]! |= 1 << KING;
  for (let n = 1; n < 8; n++) {
    REACH[s * n + 128]! |= (1 << QUEEN) | (1 << (i < 4 ? ROOK : BISHOP));
    STEP[s * n + 128] = s;
  }
});

let z = 1;
const key = () => mix((z = (z + 0x6d2b79f5) | 0));
const keys = (n: number) => Int32Array.from({ length: n }, key);
const PIECE_LO = keys(16 << 7), PIECE_HI = keys(16 << 7);
const CASTLE_LO = keys(16), CASTLE_HI = keys(16);
const EP_LO = keys(8), EP_HI = keys(8);
const SIDE_LO = key(), SIDE_HI = key();

/** Castling rights that survive a move touching this square. */
const KEEP = new Uint8Array(128).fill(15);
KEEP[0x00] = 13; KEEP[0x04] = 12; KEEP[0x07] = 14;
KEEP[0x70] = 7; KEEP[0x74] = 3; KEEP[0x77] = 11;

const STACK = 1024;
// Working space of exchange().
const lifted = new Int32Array(34), pieces = new Int32Array(34), gain = new Int32Array(34);

export class Board {
  readonly at = new Uint8Array(128);
  /** Squares of each side's pieces: White from 0, Black from 32. */
  readonly list = new Uint8Array(64);
  readonly count = new Int32Array(2);
  private readonly slot = new Uint8Array(128);
  /** Kings: [0] White, [1] Black. */
  readonly king = new Int32Array(2);
  /** Number of each piece on the board, by piece code. */
  readonly number = new Int32Array(16);
  /** Pawns by file: bit n = rank n. Index side * 10 + file + 1, so neighbouring files always exist. */
  readonly files = new Int32Array(20);
  side = WHITE;
  castling = 0;
  ep = -1;
  half = 0;
  mg = 0;
  eg = 0;
  phase = 0;
  lo = 0;
  hi = 0;
  /** Moves made since the last position that cannot be reached again, plus the search. */
  height = 0;
  private readonly sMove = new Int32Array(STACK);
  private readonly sCastling = new Uint8Array(STACK);
  private readonly sEp = new Int16Array(STACK);
  private readonly sHalf = new Uint16Array(STACK);
  private readonly sLo = new Int32Array(STACK);
  private readonly sHi = new Int32Array(STACK);

  constructor(fen = START_FEN) {
    this.load(fen);
  }

  load(fen: string): void {
    const [placement, side, castling, ep, half] = fen.split(' ');
    this.at.fill(0);
    this.count.fill(0);
    this.number.fill(0);
    this.king.fill(0);
    this.files.fill(0);
    this.mg = this.eg = this.phase = this.lo = this.hi = this.height = 0;
    placement!.split('/').forEach((row, i) => {
      let sq = (7 - i) * 16;
      for (const c of row) {
        if (c >= '1' && c <= '8') sq += Number(c);
        else this.put(LETTERS.indexOf(c.toLowerCase()) | (c < 'a' ? WHITE : BLACK), sq++);
      }
    });
    this.side = side === 'b' ? BLACK : WHITE;
    if (this.side) {
      this.lo ^= SIDE_LO;
      this.hi ^= SIDE_HI;
    }
    // Rights without the king or rook at home (possible in hand-written positions) are dropped.
    const at = this.at;
    const can = (c: string, k: number, r: number, color: number) =>
      castling?.includes(c) && at[k] === (KING | color) && at[r] === (ROOK | color);
    this.castling =
      (can('K', 0x04, 0x07, WHITE) ? 1 : 0) | (can('Q', 0x04, 0x00, WHITE) ? 2 : 0) |
      (can('k', 0x74, 0x77, BLACK) ? 4 : 0) | (can('q', 0x74, 0x70, BLACK) ? 8 : 0);
    this.lo ^= CASTLE_LO[this.castling]!;
    this.hi ^= CASTLE_HI[this.castling]!;
    this.ep = -1;
    if (ep && ep !== '-') this.setEp(squareAt(ep));
    this.half = Number(half ?? 0) || 0;
  }

  private put(piece: number, sq: number): void {
    const c = piece >> 3;
    this.at[sq] = piece;
    const n = this.count[c]!++;
    this.list[(c << 5) + n] = sq;
    this.slot[sq] = n;
    if ((piece & 7) === KING) this.king[c] = sq;
    else if ((piece & 7) === PAWN) this.files[c * 10 + (sq & 7) + 1]! ^= 1 << (sq >> 4);
    this.number[piece]!++;
    this.phase += PHASE[piece & 7]!;
    const i = (piece << 7) | sq;
    this.mg += MG[i]!;
    this.eg += EG[i]!;
    this.lo ^= PIECE_LO[i]!;
    this.hi ^= PIECE_HI[i]!;
  }

  private take(sq: number): void {
    const piece = this.at[sq]!;
    const c = piece >> 3;
    this.at[sq] = 0;
    const last = this.list[(c << 5) + --this.count[c]!]!;
    const n = this.slot[sq]!;
    this.list[(c << 5) + n] = last;
    this.slot[last] = n;
    this.number[piece]!--;
    if ((piece & 7) === PAWN) this.files[c * 10 + (sq & 7) + 1]! ^= 1 << (sq >> 4);
    this.phase -= PHASE[piece & 7]!;
    const i = (piece << 7) | sq;
    this.mg -= MG[i]!;
    this.eg -= EG[i]!;
    this.lo ^= PIECE_LO[i]!;
    this.hi ^= PIECE_HI[i]!;
  }

  private shift(from: number, to: number): void {
    const piece = this.at[from]!;
    this.at[from] = 0;
    this.at[to] = piece;
    const n = this.slot[from]!;
    this.list[((piece >> 3) << 5) + n] = to;
    this.slot[to] = n;
    if ((piece & 7) === KING) this.king[piece >> 3] = to;
    else if ((piece & 7) === PAWN) {
      const side = (piece >> 3) * 10 + 1;
      this.files[side + (from & 7)]! ^= 1 << (from >> 4);
      this.files[side + (to & 7)]! ^= 1 << (to >> 4);
    }
    const i = (piece << 7) | from;
    const j = (piece << 7) | to;
    this.mg += MG[j]! - MG[i]!;
    this.eg += EG[j]! - EG[i]!;
    this.lo ^= PIECE_LO[i]! ^ PIECE_LO[j]!;
    this.hi ^= PIECE_HI[i]! ^ PIECE_HI[j]!;
  }

  /** Remembers the square only if a pawn could take there, so equal positions have equal keys. */
  private setEp(sq: number): void {
    const step = this.side ? 16 : -16; // from the target back to where a taking pawn stands
    const pawn = PAWN | this.side;
    const a = sq + step - 1, b = sq + step + 1;
    if ((!(a & 0x88) && this.at[a] === pawn) || (!(b & 0x88) && this.at[b] === pawn)) {
      this.ep = sq;
      this.lo ^= EP_LO[sq & 7]!;
      this.hi ^= EP_HI[sq & 7]!;
    }
  }

  private remember(move: number): void {
    const h = this.height++;
    this.sMove[h] = move;
    this.sCastling[h] = this.castling;
    this.sEp[h] = this.ep;
    this.sHalf[h] = this.half;
    this.sLo[h] = this.lo;
    this.sHi[h] = this.hi;
    if (this.ep >= 0) {
      this.lo ^= EP_LO[this.ep & 7]!;
      this.hi ^= EP_HI[this.ep & 7]!;
      this.ep = -1;
    }
    this.lo ^= SIDE_LO;
    this.hi ^= SIDE_HI;
  }

  /**
   * Plays a pseudo-legal move. Returns false, with the board unchanged, if it leaves the king in check.
   * `calm` promises that the king is not in check now, which saves most of that test.
   */
  make(move: number, calm = false): boolean {
    this.remember(move);
    const from = move & 127, to = (move >> 7) & 127, flag = (move >> 23) & 3;
    const us = this.side;
    const captured = (move >> 17) & 7, promotion = (move >> 20) & 7;
    this.half = captured || ((move >> 14) & 7) === PAWN ? 0 : this.half + 1;
    if (captured) this.take(flag === EN_PASSANT ? to + (us ? 16 : -16) : to);
    this.shift(from, to);
    if (promotion) {
      this.take(to);
      this.put(promotion | us, to);
    }
    if (flag === CASTLE) {
      if (to > from) this.shift(to + 1, to - 1);
      else this.shift(to - 2, to + 1);
    }
    const rights = this.castling & KEEP[from]! & KEEP[to]!;
    if (rights !== this.castling) {
      this.lo ^= CASTLE_LO[this.castling]! ^ CASTLE_LO[rights]!;
      this.hi ^= CASTLE_HI[this.castling]! ^ CASTLE_HI[rights]!;
      this.castling = rights;
    }
    this.side = us ^ 8;
    if (flag === DOUBLE) this.setEp((from + to) >> 1);
    const king = this.king[us >> 3]!;
    const opens = !calm || king === to || flag === EN_PASSANT || (REACH[king - from + 128]! & (1 << QUEEN)) !== 0;
    if (opens && this.attacked(king, us ^ 8)) {
      this.unmake();
      return false;
    }
    return true;
  }

  unmake(): void {
    const h = --this.height;
    const move = this.sMove[h]!;
    const from = move & 127, to = (move >> 7) & 127, flag = (move >> 23) & 3;
    const us = (this.side ^= 8);
    const captured = (move >> 17) & 7;
    if (flag === CASTLE) {
      if (to > from) this.shift(to - 1, to + 1);
      else this.shift(to + 1, to - 2);
    }
    if ((move >> 20) & 7) {
      this.take(to);
      this.put(PAWN | us, to);
    }
    this.shift(to, from);
    if (captured) this.put(captured | (us ^ 8), flag === EN_PASSANT ? to + (us ? 16 : -16) : to);
    this.castling = this.sCastling[h]!;
    this.ep = this.sEp[h]!;
    this.half = this.sHalf[h]!;
    this.lo = this.sLo[h]!;
    this.hi = this.sHi[h]!;
  }

  pass(): void {
    this.remember(0);
    this.side ^= 8;
    this.half = 0; // positions on either side of a pass are not repetitions of each other
  }

  unpass(): void {
    const h = --this.height;
    this.side ^= 8;
    this.ep = this.sEp[h]!;
    this.half = this.sHalf[h]!;
    this.lo = this.sLo[h]!;
    this.hi = this.sHi[h]!;
  }

  /** After a real game move that cannot be undone, earlier positions no longer matter. */
  forget(): void {
    if (this.half === 0) this.height = 0;
  }

  /** How often this position has occurred before. */
  repeats(): number {
    let n = 0;
    const end = Math.max(0, this.height - this.half);
    for (let h = this.height - 4; h >= end; h -= 2) if (this.sLo[h] === this.lo && this.sHi[h] === this.hi) n++;
    return n;
  }

  attacked(sq: number, by: number): boolean {
    const { at, list } = this;
    const start = by << 2;
    const end = start + this.count[by >> 3]!;
    for (let i = start; i < end; i++) {
      const from = list[i]!;
      const type = at[from]! & 7;
      const d = sq - from;
      if (type === PAWN) {
        if (by ? d === -17 || d === -15 : d === 17 || d === 15) return true;
      } else if (REACH[d + 128]! & (1 << type)) {
        if (type === KNIGHT || type === KING) return true;
        const step = STEP[d + 128]!;
        let s = from + step;
        while (s !== sq && !at[s]) s += step;
        if (s === sq) return true;
      }
    }
    return false;
  }

  inCheck(): boolean {
    return this.attacked(this.king[this.side >> 3]!, this.side ^ 8);
  }

  /** Like inCheck, but faster: `move` was just made, so only it can have caused a check. */
  checkedBy(move: number): boolean {
    const king = this.king[this.side >> 3]!;
    const from = move & 127, to = (move >> 7) & 127;
    const flag = (move >> 23) & 3;
    if (flag === EN_PASSANT || flag === CASTLE || REACH[king - from + 128]! & (1 << QUEEN)) return this.attacked(king, this.side ^ 8);
    const type = this.at[to]! & 7;
    const d = king - to;
    if (type === PAWN) return this.side ? d === 17 || d === 15 : d === -17 || d === -15;
    if (!(REACH[d + 128]! & (1 << type))) return false;
    if (type === KNIGHT) return true;
    const step = STEP[d + 128]!;
    let s = to + step;
    while (s !== king && !this.at[s]) s += step;
    return s === king;
  }

  /** King and at most one minor piece each cannot win by force; this covers the certain cases. */
  bare(): boolean {
    const n = this.number;
    if (n[PAWN]! + n[PAWN | 8]! + n[ROOK]! + n[ROOK | 8]! + n[QUEEN]! + n[QUEEN | 8]!) return false;
    return n[KNIGHT]! + n[KNIGHT | 8]! + n[BISHOP]! + n[BISHOP | 8]! <= 1;
  }

  /**
   * Writes pseudo-legal moves into `out` from `at` and returns the end index.
   * With `loud`, only captures and queen promotions.
   */
  generate(out: Int32Array, n: number, loud: boolean): number {
    const { at, list, side } = this;
    const start = side << 2;
    const end = start + this.count[side >> 3]!;
    const them = side ^ 8;
    for (let i = start; i < end; i++) {
      const from = list[i]!;
      const type = at[from]! & 7;
      const base = from | (type << 14);
      if (type === PAWN) {
        const up = side ? -16 : 16;
        const last = side ? 0 : 7;
        for (let side2 = -1; side2 <= 1; side2 += 2) {
          const to = from + up + side2;
          if (to & 0x88) continue;
          const target = at[to]!;
          if (target && (target & 8) === them) n = pawnMove(out, n, base | (to << 7) | ((target & 7) << 17), to >> 4 === last, loud);
          else if (to === this.ep) out[n++] = base | (to << 7) | (PAWN << 17) | (EN_PASSANT << 23);
        }
        const to = from + up;
        if (!at[to]) {
          const arrives = to >> 4 === last;
          if (!loud || arrives) n = pawnMove(out, n, base | (to << 7), arrives, loud);
          if (!loud && from >> 4 === (side ? 6 : 1) && !at[to + up]) out[n++] = base | ((to + up) << 7) | (DOUBLE << 23);
        }
      } else if (type === KNIGHT || type === KING) {
        const steps = type === KNIGHT ? KNIGHT_STEPS : KING_STEPS;
        for (let k = 0; k < 8; k++) {
          const to = from + steps[k]!;
          if (to & 0x88) continue;
          const target = at[to]!;
          if (!target) {
            if (!loud) out[n++] = base | (to << 7);
          } else if ((target & 8) === them) out[n++] = base | (to << 7) | ((target & 7) << 17);
        }
      } else {
        const stop = type === ROOK ? 4 : 8;
        for (let k = type === BISHOP ? 4 : 0; k < stop; k++) {
          const step = RAYS[k]!;
          for (let to = from + step; !(to & 0x88); to += step) {
            const target = at[to]!;
            if (!target) {
              if (!loud) out[n++] = base | (to << 7);
              continue;
            }
            if ((target & 8) === them) out[n++] = base | (to << 7) | ((target & 7) << 17);
            break;
          }
        }
      }
    }
    if (!loud && this.castling & (side ? 12 : 3)) {
      const k = side ? 0x74 : 0x04;
      const short = this.castling & (side ? 4 : 1) && !at[k + 1] && !at[k + 2];
      const long = this.castling & (side ? 8 : 2) && !at[k - 1] && !at[k - 2] && !at[k - 3];
      if ((short || long) && !this.attacked(k, them)) {
        const base = k | (KING << 14) | (CASTLE << 23);
        if (short && !this.attacked(k + 1, them)) out[n++] = base | ((k + 2) << 7);
        if (long && !this.attacked(k - 1, them)) out[n++] = base | ((k - 2) << 7);
      }
    }
    return n;
  }

  legalMoves(): number[] {
    const out = new Int32Array(256);
    const n = this.generate(out, 0, false);
    const legal: number[] = [];
    for (let i = 0; i < n; i++)
      if (this.make(out[i]!)) {
        this.unmake();
        legal.push(out[i]!);
      }
    return legal;
  }

  /** The legal move with this name ("e2e4", "a7a8q"), or 0. */
  find(name: string): number {
    return this.legalMoves().find((m) => moveName(m) === name) ?? 0;
  }

  /** Square of the least valuable attacker of `sq`, or -1. Pieces lifted off the board are ignored. */
  private cheapest(sq: number, by: number): number {
    const { at, list } = this;
    const start = by << 2;
    const end = start + this.count[by >> 3]!;
    let best = -1;
    let bestType = 7;
    for (let i = start; i < end; i++) {
      const from = list[i]!;
      const piece = at[from]!;
      if (!piece) continue;
      const type = piece & 7;
      if (type >= bestType) continue;
      const d = sq - from;
      if (type === PAWN) {
        if (!(by ? d === -17 || d === -15 : d === 17 || d === 15)) continue;
      } else {
        if (!(REACH[d + 128]! & (1 << type))) continue;
        if (type !== KNIGHT && type !== KING) {
          const step = STEP[d + 128]!;
          let s = from + step;
          while (s !== sq && !at[s]) s += step;
          if (s !== sq) continue;
        }
      }
      best = from;
      bestType = type;
    }
    return best;
  }

  /** Material won by a capture if both sides keep taking back on that square with the cheapest piece. */
  exchange(move: number): number {
    const { at } = this;
    const to = (move >> 7) & 127;
    const flag = (move >> 23) & 3;
    let n = 0;
    gain[0] = VALUE[(move >> 17) & 7]!;
    const lift = (sq: number) => {
      lifted[n] = sq;
      pieces[n++] = at[sq]!;
      at[sq] = 0;
    };
    if (flag === EN_PASSANT) lift(to + (this.side ? 16 : -16));
    let from = move & 127;
    let side = this.side;
    let onSquare = (move >> 14) & 7;
    let d = 0;
    for (;;) {
      lift(from);
      side ^= 8;
      from = this.cheapest(to, side);
      if (from < 0) break;
      const type = at[from]! & 7;
      if (type === KING) {
        // A king cannot take a guarded piece.
        const own = at[from]!;
        at[from] = 0;
        const guarded = this.cheapest(to, side ^ 8) >= 0;
        at[from] = own;
        if (guarded) break;
      }
      d++;
      gain[d] = VALUE[onSquare]! - gain[d - 1]!;
      onSquare = type;
    }
    while (d > 0) {
      gain[d - 1] = -Math.max(-gain[d - 1]!, gain[d]!);
      d--;
    }
    for (let i = n - 1; i >= 0; i--) at[lifted[i]!] = pieces[i]!;
    return gain[0]!;
  }
}

function pawnMove(out: Int32Array, n: number, move: number, arrives: boolean, loud: boolean): number {
  if (!arrives) {
    out[n++] = move;
    return n;
  }
  out[n++] = move | (QUEEN << 20);
  if (!loud) {
    out[n++] = move | (KNIGHT << 20);
    out[n++] = move | (ROOK << 20);
    out[n++] = move | (BISHOP << 20);
  }
  return n;
}

/** Counts the leaves of the full move tree: the standard check of a move generator. */
export function perft(board: Board, depth: number): number {
  const out = new Int32Array(256);
  const n = board.generate(out, 0, false);
  let total = 0;
  const calm = !board.inCheck();
  for (let i = 0; i < n; i++)
    if (board.make(out[i]!, calm)) {
      total += depth > 1 ? perft(board, depth - 1) : 1;
      board.unmake();
    }
  return total;
}
