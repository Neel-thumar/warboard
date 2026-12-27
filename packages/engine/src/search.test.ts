import { Chess } from 'chess.js';
import { describe, expect, test } from 'vitest';
import { Board, moveName, START_FEN } from './board';
import { evaluate, PLAIN } from './evaluate';
import { boardOf, Player } from './player';
import { random } from './random';
import { MATE, Searcher } from './search';
import { styles } from './styles';

const solve = (fen: string, nodes = 40_000) => {
  const { lines } = new Searcher().search(new Board(fen), { depth: 30, nodes });
  return { move: moveName(lines[0]!.move), score: lines[0]!.score };
};

test.each([
  ['back rank', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8', 1],
  ['smothered', '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', 'g5f7', 1],
  ['two rooks', '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1', '', 2],
  ['queen and king', '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', '', 1],
  ['queen sacrifice', '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', 'g3g6', 3],
  ['smothered, with a queen given', '5r1k/6pp/8/6N1/8/1Q6/8/6K1 w - - 0 1', 'g5f7', 4],
  ['black to move', '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', 'd8d1', 1],
])('finds mate: %s', (_, fen, move, inMoves) => {
  const found = solve(fen);
  if (move) expect(found.move).toBe(move);
  if (inMoves) expect(found.score).toBeGreaterThanOrEqual(MATE - (inMoves * 2 - 1));
});

test('sees the difference between a win and stalemate', () => {
  // Qc7 and Kc7 leave Black without a move.
  const { move, score } = solve('k7/8/1K6/8/8/8/8/2Q5 w - - 0 1');
  expect(score).toBeGreaterThan(MATE - 10);
  expect(move).not.toBe('c1c7');
});

test('promotes, and takes a knight instead when that is better', () => {
  expect(solve('8/P6k/8/8/8/8/2r5/K7 w - - 0 1').move).toBe('a7a8q');
  // The knight arrives with a fork of king and queen.
  expect(solve('8/4P1k1/3q4/8/8/8/8/K7 w - - 0 1').move).toBe('e7e8n');
});

describe('special moves', () => {
  test('en passant is offered once, and only then', () => {
    const board = new Board('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    board.make(board.find('d7d5'));
    const take = board.find('e5d6');
    expect(take).not.toBe(0);
    board.make(take);
    expect(board.count[1]).toBe(1);
    board.unmake();
    for (const m of ['e1e2', 'e8e7']) board.make(board.find(m));
    expect(board.find('e5d6')).toBe(0);
  });

  test('en passant may not uncover the king', () => {
    expect(new Board('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1').find('e5d6')).toBe(0);
  });

  test('castling: not out of, through or into check, and not after the rook has gone', () => {
    const castles = (fen: string) => new Board(fen).legalMoves().map(moveName).filter((m) => m === 'e1g1' || m === 'e1c1');
    expect(castles('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual(['e1g1', 'e1c1']);
    expect(castles('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1')).toEqual([]);
    expect(castles('4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1')).toEqual(['e1c1']);
    expect(castles('4k3/8/8/8/8/8/1r6/R3K2R w KQ - 0 1')).toEqual(['e1g1', 'e1c1']);
    expect(castles('4k3/8/8/8/8/8/8/4K2R w KQ - 0 1')).toEqual(['e1g1']);
  });
});

describe('draws', () => {
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'].map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }));

  test('counts repetitions from the history of the game', () => {
    expect(boardOf({ moves: shuffle })!.repeats()).toBe(1);
    expect(boardOf({ moves: [...shuffle, ...shuffle] })!.repeats()).toBe(2);
  });

  test('avoids repeating when winning and seeks it when losing', () => {
    const start = '6k1/5pp1/7p/8/8/8/r4PPP/1Q4K1 w - - 0 1';
    const names = (list: string[]) => list.map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }));
    const moves = names(['b1b8', 'g8h7', 'b8b1', 'h7g8']);
    const t = new Player({ ...styles.inch, nodes: 20_000 }).think({ start: start, moves }, { repeatable: true })!;
    expect(t.score).toBeGreaterThan(200);
    // Down a rook, but the checks never end.
    expect(solve('3Q4/5pkp/8/8/8/8/qr3PPP/6K1 w - - 0 1')).toEqual({ move: 'd8g5', score: 0 });
  });

  test('knows the fifty-move rule', () => {
    expect(solve('8/8/8/3k4/8/8/4R3/4K3 w - - 99 80', 5000).score).toBe(0);
  });

  test('offers are weighed', () => {
    const player = new Player(styles.tallow);
    const start = 'n3k3/8/8/8/8/8/8/N3K3 w - - 0 1';
    const steps = Array.from({ length: 21 }, () => ['a1b3', 'a8b6', 'b3a1', 'b6a8'].map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }))).flat();
    expect(player.answerDraw({ moves: [] }, 'w')).toBe(false);
    expect(player.answerDraw({ start, moves: steps }, 'w')).toBe(true);
  });
});

test('generates the same moves as another rules library along random games', { timeout: 20_000 }, () => {
  const dice = random(42);
  for (let g = 0; g < 5; g++) {
    const chess = new Chess();
    const board = new Board();
    for (let i = 0; i < 80 && !chess.isGameOver(); i++) {
      const theirs = chess.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
      expect(board.legalMoves().map(moveName).sort()).toEqual([...theirs].sort());
      const move = theirs[Math.floor(dice() * theirs.length)]!;
      const made = board.find(move);
      board.make(made);
      expect(board.checkedBy(made)).toBe(chess.move(move).san.match(/[+#]/) !== null);
      const fresh = new Board(chess.fen());
      expect([board.mg, board.eg, board.phase, ...board.files]).toEqual([fresh.mg, fresh.eg, fresh.phase, ...fresh.files]);
      expect([board.lo, board.hi]).toEqual([fresh.lo, fresh.hi]);
    }
  }
});

test('judges a position and its mirror image alike', () => {
  const flip = (fen: string) => {
    const [rows, side] = fen.split(' ');
    const swap = (s: string) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('');
    return `${rows!.split('/').reverse().map(swap).join('/')} ${side === 'w' ? 'b' : 'w'} - - 0 1`;
  };
  for (const fen of [START_FEN, 'r2q1rk1/ppp2ppp/2n1bn2/2b1p3/3pP3/3P1NPP/PPP1NPB1/R1BQ1RK1 b - - 0 9', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', '8/8/2k5/8/8/3NB3/8/4K3 w - - 0 1'])
    expect(evaluate(new Board(flip(fen)), PLAIN, PLAIN)).toBe(evaluate(new Board(fen), PLAIN, PLAIN));
});
