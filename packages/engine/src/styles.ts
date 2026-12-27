import { PLAIN, type Weights } from './evaluate';

/** Small preferences in centipawns. They only choose between moves the player already finds about equally good. */
export type Taste = {
  pawn?: number;
  /** Per rank gained. */
  forward?: number;
  capture?: number;
  check?: number;
  /** Per step closer to the other king. */
  closer?: number;
  /** Staying on its own half. */
  home?: number;
  castle?: number;
  /** Trading a piece for one of the same kind. */
  trade?: number;
  promote?: number;
};

/** Everything that makes one opponent differ from another. Plain data. */
export type Style = {
  /** Full moves looked ahead, in half moves. More when few pieces are left. */
  depth: number;
  endDepth: number;
  nodes: number;
  ms: number;
  weights: Weights;
  taste: Taste;
  /** Moves at most this much worse than the best are "about as good" (centipawns)... */
  margin: number;
  /** ...and this is how freely it picks among them. */
  whim: number;
  /** Chance of not seeing a reply. */
  overlook: number;
  /** Chance of missing its own mate in one, and of walking into one. */
  missesMate: number;
  /** First moves it likes, both sides written out; * is any move. */
  white: readonly string[];
  black: readonly string[];
  /** Accepts a draw when at least this much worse, or when a long game is within `level` of equal. */
  draw: { after: number; worse: number; level: number };
  /** Tips its king when this far behind late in the game. Most never do: the player has earned the mate. */
  resignsBelow?: number;
  /** Shortest and longest usual pause before a move, in ms, on screen. */
  pace: readonly [number, number];
};

const STYLES = {
  /** A very young mouse. Loves pawns, forgets that bishops come from far away. */
  semolina: {
    depth: 2, endDepth: 3, nodes: 40_000, ms: 500,
    weights: { attack: 60, shelter: 60, pawns: 170, mobility: 60, trades: -4 },
    taste: { pawn: 34, forward: 6, promote: 200, trade: -15 },
    margin: 90, whim: 34, overlook: 0.18, missesMate: 0.35,
    white: ['e2e4 * d2d4 * c2c3', 'd2d4 * c2c4 * e2e3', 'c2c4 * d2d3 * e2e4'],
    black: ['* e7e6 * d7d5 * c7c5', '* d7d5 * e7e6', '* e7e5 * d7d6'],
    draw: { after: 40, worse: 350, level: 60 },
    pace: [700, 1900],
  },
  /** A goose. Everything in front of her is hers, or will be. */
  hortense: {
    depth: 3, endDepth: 4, nodes: 120_000, ms: 600,
    weights: { attack: 230, shelter: 25, pawns: 60, mobility: 125, trades: -14 },
    taste: { forward: 9, capture: 18, check: 30, closer: 6, home: -8, trade: -22 },
    margin: 60, whim: 20, overlook: 0.12, missesMate: 0,
    white: ['e2e4 e7e5 f2f4', 'e2e4 * f1c4 * d1h5', 'e2e4 * b1c3 * f2f4', 'e2e4 e7e5 d2d4'],
    black: ['e2e4 d7d5 e4d5 g8f6', 'd2d4 f7f5', '* e7e5 * f8c5', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5'],
    draw: { after: 80, worse: 600, level: 0 },
    pace: [450, 1200],
  },
  /** A badger. Digs in, holds, and lets others come to him. */
  undercroft: {
    depth: 4, endDepth: 6, nodes: 200_000, ms: 700,
    weights: { attack: 70, shelter: 210, pawns: 140, mobility: 80, trades: 5 },
    taste: { pawn: 5, home: 12, castle: 40, forward: -2, trade: 6 },
    margin: 32, whim: 12, overlook: 0.08, missesMate: 0,
    white: ['d2d4 * g1f3 * c1f4 * e2e3 * c2c3', 'd2d4 * g1f3 * e2e3 * f1d3'],
    black: ['e2e4 c7c6 d2d4 d7d5', 'e2e4 e7e6 d2d4 d7d5', 'd2d4 d7d5 c2c4 c7c6', '* d7d5 * e7e6 * g8f6'],
    draw: { after: 60, worse: 120, level: 45 },
    pace: [1100, 2600],
  },
  /** A moth. Waits for the board to empty, and sees best when little is left. */
  tallow: {
    depth: 5, endDepth: 10, nodes: 260_000, ms: 900,
    weights: { attack: 80, shelter: 110, pawns: 125, mobility: 100, trades: 13 },
    taste: { trade: 26, capture: 4, closer: -1 },
    margin: 20, whim: 9, overlook: 0.025, missesMate: 0,
    white: ['c2c4 * g2g3 * f1g2', 'g1f3 * g2g3 * f1g2 * e1g1', 'd2d4 d7d5 c2c4', 'e2e4 e7e5 g1f3 b8c6 f1b5'],
    black: ['e2e4 e7e5 g1f3 b8c6 f1b5 g8f6', 'd2d4 g8f6 c2c4 e7e6', 'e2e4 c7c6 d2d4 d7d5', '* g8f6 * g7g6 * f8g7'],
    draw: { after: 80, worse: 90, level: 15 },
    pace: [900, 2300],
  },
  /** A snail. Has been over all of it before, one square at a time. */
  inch: {
    depth: 40, endDepth: 40, nodes: 700_000, ms: 1300,
    weights: { ...PLAIN, mobility: 105 },
    taste: { home: 2 },
    margin: 7, whim: 4, overlook: 0, missesMate: 0,
    white: ['g1f3 * g2g3 * f1g2 * e1g1', 'b2b3 * c1b2 * e2e3', 'c2c4 * b1c3', 'e2e4 c7c5 g1f3', 'd2d4 * c2c4'],
    black: ['* g7g6 * f8g7 * d7d6 * g8f6', 'e2e4 c7c5', 'e2e4 e7e5 g1f3 b8c6', 'd2d4 g8f6 c2c4 g7g6', 'd2d4 g8f6 c2c4 e7e6'],
    draw: { after: 60, worse: 80, level: 12 },
    resignsBelow: -1100,
    pace: [800, 1900],
  },
} satisfies Record<string, Style>;

export type OpponentId = keyof typeof STYLES;
/** Gentle to strong. */
export const OPPONENT_IDS = Object.keys(STYLES) as OpponentId[];
export const styles: Record<OpponentId, Style> = STYLES;
