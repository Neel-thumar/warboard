/**
 * Piece values and piece-square tables, made from formulas of our own.
 * Indexed by (piece << 7) | square, White minus Black, so the board can keep a running sum.
 */
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;

export const VALUE_MG = [0, 88, 325, 340, 485, 990, 0];
export const VALUE_EG = [0, 112, 305, 325, 540, 980, 0];
/** Plain values for exchanges. */
export const VALUE = [0, 100, 320, 330, 500, 960, 20000];
/** How much each piece counts towards "middlegame". 24 at the start. */
export const PHASE = [0, 0, 1, 1, 2, 4, 0];

export const MG = new Int16Array(16 << 7);
export const EG = new Int16Array(16 << 7);

/** 0 on the edge .. 3 in the centre. */
const mid = (n: number) => 3.5 - Math.abs(n - 3.5);

/** `rank` and `file` are 0-7 as seen by the piece's own side. */
function place(type: number, file: number, rank: number): [number, number] {
  const f = mid(file);
  const r = mid(rank);
  const c = f + r; // 0 corner .. 6 centre
  switch (type) {
    case PAWN: {
      const centre = f === 3 ? [0, -18, 4, 24, 30, 34, 50, 0][rank]! : f === 2 ? [0, 2, 4, 8, 14, 24, 40, 0][rank]! : [0, 4, 2, 0, 6, 16, 34, 0][rank]!;
      return [centre, [0, 0, 2, 8, 22, 46, 78, 0][rank]! - f * 2];
    }
    case KNIGHT:
      return [c * 9 - 32 + (rank >= 3 && rank <= 5 ? 9 : 0) - (rank === 0 ? 10 : 0), c * 8 - 28];
    case BISHOP: {
      const longDiagonal = file === rank || file + rank === 7;
      return [c * 4 - 12 + (longDiagonal ? 7 : 0) - (rank === 0 ? 14 : 0) + (rank === 1 && (file === 1 || file === 6) ? 8 : 0), c * 3 - 9];
    }
    case ROOK:
      return [f * 3 - 5 + (rank === 6 ? 16 : 0) - (rank > 0 && rank < 5 ? 4 : 0), rank === 6 ? 14 : rank * 2 - 4];
    case QUEEN:
      return [c - 3 - (rank > 1 && rank < 5 ? 3 : 0), c * 5 - 14];
    default: {
      const home = [[24, 38, 14, -12, -6, -14, 40, 26], [6, 8, -14, -28, -28, -16, 10, 8]][rank]?.[file] ?? -30 - rank * 9;
      return [home, c * 11 - 40 + (rank >= 3 ? 6 : 0)];
    }
  }
}

for (let type = PAWN; type <= KING; type++)
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) continue;
    const [wm, we] = place(type, sq & 7, sq >> 4);
    const [bm, be] = place(type, sq & 7, 7 - (sq >> 4));
    MG[(type << 7) | sq] = VALUE_MG[type]! + wm;
    EG[(type << 7) | sq] = VALUE_EG[type]! + we;
    MG[((type | 8) << 7) | sq] = -(VALUE_MG[type]! + bm);
    EG[((type | 8) << 7) | sq] = -(VALUE_EG[type]! + be);
  }
