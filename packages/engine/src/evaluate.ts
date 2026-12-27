import { type Board, KING_STEPS, KNIGHT_STEPS, RAYS } from './board';
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK } from './tables';

/** Percentages: 100 is the engine's plain judgement. A side's weights colour how it sees its own chances. */
export type Weights = {
  /** Pressure on the other king. */
  attack: number;
  /** Safety of its own king. */
  shelter: number;
  /** Pawn structure and passed pawns. */
  pawns: number;
  mobility: number;
  /** Centipawns for each piece (not pawn) that leaves the board from here on: positive likes trades. */
  trades: number;
};
export const PLAIN: Weights = { attack: 100, shelter: 100, pawns: 100, mobility: 100, trades: 0 };

const PASSED_MG = [0, 2, 6, 14, 34, 66, 110, 0];
const PASSED_EG = [0, 10, 16, 34, 66, 118, 190, 0];
/** Bonus per reachable square beyond the usual number. */
const MOVE_MG = [0, 0, 5, 5, 2, 1, 0], MOVE_EG = [0, 0, 4, 5, 5, 4, 0], USUAL = [0, 0, 4, 6, 6, 13, 0];
/** Pressure per square attacked next to the king. */
const PRESSURE = [0, 0, 3, 3, 4, 6, 0];

const DISTANCE = new Uint8Array(256);
for (let f = -7; f <= 7; f++) for (let r = -7; r <= 7; r++) DISTANCE[r * 16 + f + 128] = Math.max(Math.abs(f), Math.abs(r));
export const distance = (a: number, b: number) => DISTANCE[a - b + 128]!;

// Results of the last pieces() or pawns() call: middlegame, endgame, attack. Integers in an array are never boxed.
const out = new Int32Array(3);

/** Rank bits in front of a pawn on that rank, as its side sees it. */
const ahead = (c: number, rank: number) => (c ? (1 << rank) - 1 : 0xfe << rank);
/** Lowest and highest rank in a file's bits. */
const lowest = (bits: number) => 31 - Math.clz32(bits & -bits);
const highest = (bits: number) => 31 - Math.clz32(bits);

function pawns(board: Board, c: number): void {
  const { files, list, at } = board;
  const own = c * 10, theirs = 10 - own;
  const up = c ? -16 : 16;
  const pawn = PAWN | (c << 3);
  const king = board.king[c]!, enemy = board.king[c ^ 1]!;
  let mg = 0, eg = 0;
  const end = (c << 5) + board.count[c]!;
  for (let i = c << 5; i < end; i++) {
    const sq = list[i]!;
    if (at[sq] !== pawn) continue;
    const f = (sq & 7) + 1, r = sq >> 4;
    const front = ahead(c, r);
    const rank = c ? 7 - r : r;
    const isolated = !(files[own + f - 1]! | files[own + f + 1]!);
    if (isolated) {
      mg -= files[theirs + f] ? 9 : 16;
      eg -= 13;
    }
    // The rear pawn of a doubled pair pays.
    const doubled = files[own + f]! & front;
    if (doubled) {
      mg -= 7;
      eg -= 18;
    }
    const beside = (!((sq + 1) & 0x88) && at[sq + 1] === pawn) || (!((sq - 1) & 0x88) && at[sq - 1] === pawn);
    const back = sq - up;
    const held = (!((back + 1) & 0x88) && at[back + 1] === pawn) || (!((back - 1) & 0x88) && at[back - 1] === pawn);
    if (held) {
      mg += 8 + rank;
      eg += 6 + rank;
    } else if (beside) mg += 5;
    if (!doubled && !((files[theirs + f - 1]! | files[theirs + f]! | files[theirs + f + 1]!) & front)) {
      const next = sq + up;
      const free = !at[next];
      mg += PASSED_MG[rank]!;
      eg += (PASSED_EG[rank]! * (free ? 100 : 62)) / 100 + (held || beside ? rank * 4 : 0);
      if (rank > 2) eg += (distance(enemy, next) * 5 - distance(king, next) * 3) * (rank - 2);
    }
  }
  out[0] = mg;
  out[1] = eg;
}

function pieces(board: Board, c: number): void {
  const { at, list, files } = board;
  const color = c << 3;
  const enemyKing = board.king[c ^ 1]!;
  const enemyPawn = PAWN | (color ^ 8);
  const own = c * 10, theirs = 10 - own;
  let m = 0, e = 0, pressure = 0, attackers = 0, bishops = 0, near = 0;
  const end = (c << 5) + board.count[c]!;
  for (let i = c << 5; i < end; i++) {
    const sq = list[i]!;
    const type = at[sq]! & 7;
    if (type === PAWN || type === KING) continue;
    let moves = 0, hits = 0;
    if (type === KNIGHT) {
      for (let k = 0; k < 8; k++) {
        const to = sq + KNIGHT_STEPS[k]!;
        if (to & 0x88) continue;
        if (DISTANCE[to - enemyKing + 128]! < 2) hits++;
        const t = at[to]!;
        if (!t || (t & 8) !== color) moves++;
      }
    } else {
      const stop = type === ROOK ? 4 : 8;
      for (let k = type === BISHOP ? 4 : 0; k < stop; k++) {
        const step = RAYS[k]!;
        for (let to = sq + step; !(to & 0x88); to += step) {
          if (DISTANCE[to - enemyKing + 128]! < 2) hits++;
          const t = at[to]!;
          if (!t) {
            moves++;
            continue;
          }
          if ((t & 8) !== color) moves++;
          break;
        }
      }
    }
    m += (moves - USUAL[type]!) * MOVE_MG[type]!;
    e += (moves - USUAL[type]!) * MOVE_EG[type]!;
    if (hits) {
      attackers++;
      pressure += PRESSURE[type]! * hits;
    }
    near += 7 - DISTANCE[sq - enemyKing + 128]!;
    if (type === BISHOP) bishops++;
    else if (type === ROOK) {
      const f = (sq & 7) + 1;
      if (!files[own + f]) {
        m += files[theirs + f] ? 12 : 26;
        e += 8;
      }
    } else if (type === KNIGHT) {
      // A knight held by a pawn where no pawn can chase it.
      const rank = c ? 7 - (sq >> 4) : sq >> 4;
      const back = sq + (c ? 16 : -16);
      if (rank > 2 && rank < 6 && ((!((back + 1) & 0x88) && at[back + 1] === (PAWN | color)) || (!((back - 1) & 0x88) && at[back - 1] === (PAWN | color)))) {
        const f = theirs + (sq & 7) + 1;
        const chased = (files[f - 1]! | files[f + 1]!) & ahead(c, sq >> 4);
        m += chased ? 6 : 24;
        e += chased ? 3 : 14;
      }
    }
    if (type === KNIGHT || type === BISHOP) {
      const f1 = sq + (c ? -15 : 15), f2 = sq + (c ? -17 : 17);
      if ((!(f1 & 0x88) && at[f1] === enemyPawn) || (!(f2 & 0x88) && at[f2] === enemyPawn)) {
        m -= 28;
        e -= 24;
      }
    }
  }
  if (bishops > 1) {
    m += 28;
    e += 46;
  }
  out[0] = m;
  out[1] = e;
  // Pressure from one piece is a visit; from several it is a siege.
  const queen = board.number[QUEEN | color]!;
  const siege = attackers < 2 ? pressure * 0.6 : Math.min(420, (pressure * pressure * (queen ? 1 : 0.5) * (attackers > 2 ? 1.25 : 1)) / 14 + pressure);
  out[2] = siege + near * 0.8;
}

/** Holes in the pawns around the king, 0 or more. */
function exposure(board: Board, c: number): number {
  const king = board.king[c]!;
  const { files } = board;
  const file = Math.min(7, Math.max(2, (king & 7) + 1));
  const home = c ? 7 : 0;
  let holes = Math.abs((king >> 4) - home) * 12;
  for (let f = file - 1; f <= file + 1; f++) {
    const own = files[c * 10 + f]!, theirs = files[10 - c * 10 + f]!;
    if (!own) holes += theirs ? 20 : 30;
    else {
      const nearest = c ? 7 - highest(own) : lowest(own);
      holes += nearest === 1 ? 0 : nearest === 2 ? 7 : 16;
    }
    // A pawn storm.
    if (theirs) {
      const closest = c ? 7 - highest(theirs) : lowest(theirs);
      if (closest < 5 && closest > 0) holes += (5 - closest) * 5;
    }
  }
  return holes;
}

const dark = (sq: number) => ((sq & 7) + (sq >> 4)) % 2 === 0;

/** Drives a lone king to the edge and brings the other king closer. */
function hunt(board: Board, winner: number): number {
  const prey = board.king[winner ^ 1]!, king = board.king[winner]!;
  const f = prey & 7, r = prey >> 4;
  let edge = Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);
  const c = winner << 3;
  const n = board.number;
  if (n[BISHOP | c] === 1 && n[KNIGHT | c] === 1 && !n[ROOK | c] && !n[QUEEN | c] && !n[PAWN | c]) {
    // Bishop and knight only mate in a corner of the bishop's colour.
    let onDark = false;
    for (let i = winner << 5; i < (winner << 5) + board.count[winner]!; i++) {
      const sq = board.list[i]!;
      if ((board.at[sq]! & 7) === BISHOP) onDark = dark(sq);
    }
    const a = onDark ? Math.min(f + r, 14 - f - r) : Math.min(7 - f + r, f + 7 - r);
    edge = 14 - a * 2;
  }
  return edge * 12 + (7 - distance(prey, king)) * 14 + (14 - Math.abs(f - (king & 7)) - Math.abs(r - (king >> 4))) * 4;
}

/** Centipawns from the side to move's point of view. `white` and `black` say how each side sees the board. */
export function evaluate(board: Board, white: Weights, black: Weights): number {
  const phase = Math.min(24, board.phase);
  let m = board.mg, e = board.eg;

  for (let c = 0; c < 2; c++) {
    const w = c ? black : white, v = c ? white : black;
    const sign = c ? -1 : 1;
    pawns(board, c);
    m += (sign * out[0]! * w.pawns) / 100;
    e += (sign * out[1]! * w.pawns) / 100;
    pieces(board, c);
    // The attack counts more for a side that loves it, and for a side that fears it.
    const pressure = (out[2]! * (w.attack + v.shelter - 100)) / 100;
    m += sign * ((out[0]! * w.mobility) / 100 + pressure);
    e += sign * ((out[1]! * w.mobility) / 100 + pressure * 0.15);
    if (board.number[QUEEN | ((c ^ 1) << 3)]) m -= (sign * exposure(board, c) * w.shelter) / 100;
    else m -= (sign * exposure(board, c) * w.shelter) / 250;
  }

  let score = (m * phase + e * (24 - phase)) / 24;
  const n = board.number;

  // Endgames that material alone judges wrongly.
  const a = score > 0 ? 0 : 8, b = a ^ 8;
  if (!n[PAWN | a]) {
    const mine = n[KNIGHT | a]! * 3 + n[BISHOP | a]! * 3 + n[ROOK | a]! * 5 + n[QUEEN | a]! * 9;
    const other = n[KNIGHT | b]! * 3 + n[BISHOP | b]! * 3 + n[ROOK | b]! * 5 + n[QUEEN | b]! * 9;
    const twoKnights = mine === 6 && n[KNIGHT | a] === 2;
    if (mine < 5 || (twoKnights && !n[PAWN | b])) score /= 16;
    else if (mine - other < 4) score /= 5;
  } else if (phase <= 2 && n[BISHOP] === 1 && n[BISHOP | 8] === 1 && !n[KNIGHT] && !n[KNIGHT | 8]) {
    let shades = 0;
    for (let i = 0; i < 64; i++) {
      if ((i & 31) >= board.count[i >> 5]!) continue;
      const sq = board.list[i]!;
      if ((board.at[sq]! & 7) === BISHOP && dark(sq)) shades++;
    }
    if (shades === 1) score *= 0.55;
  }
  for (let c = 0; c < 2; c++) {
    const o = (c ^ 1) << 3;
    if (board.count[c ^ 1] === 1 && (n[ROOK | (c << 3)] || n[QUEEN | (c << 3)] || n[BISHOP | (c << 3)]! + n[KNIGHT | (c << 3)]! > 1) && !n[PAWN | o])
      score += (c ? -1 : 1) * (hunt(board, c) + 200);
  }
  score = Math.trunc(score);
  return (board.side ? -score : score) + 10;
}
