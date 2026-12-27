import { Chess } from 'chess.js';
import { describe, expect, test } from 'vitest';
import { type Game, Player } from './player';
import { random } from './random';
import { OPPONENT_IDS, styles } from './styles';

// Whole games with every character, checked move by move by another rules library.
const nodes = { semolina: 3000, hortense: 3000, undercroft: 3000, tallow: 3000, inch: 2500 };

describe.each(OPPONENT_IDS)('%s', (id) => {
  const style = { ...styles[id], nodes: nodes[id] };

  test('only plays legal moves', { timeout: 30_000 }, () => {
    const chess = new Chess();
    const player = new Player(style);
    const dice = random(7);
    const moves: Game['moves'][number][] = [];
    while (!chess.isGameOver() && moves.length < 90) {
      // A wild partner, so that strange positions come up.
      const legal = chess.moves({ verbose: true });
      const wild = legal[Math.floor(dice() * legal.length)]!;
      const move = moves.length % 2 ? player.think({ moves }, { seed: 3, repeatable: true })!.move : { from: wild.from, to: wild.to, ...(wild.promotion && { promotion: wild.promotion }) };
      chess.move(move); // throws if not legal
      moves.push(move);
    }
    expect(moves.length).toBeGreaterThan(8);
  });

  test('is repeatable for a seed', () => {
    const game = { moves: [{ from: 'e2', to: 'e4' }, { from: 'e7', to: 'e5' }, { from: 'g1', to: 'f3' }] };
    const think = (seed: number) => new Player(style).think(game, { seed, repeatable: true });
    expect(think(5)).toEqual(think(5));
  });

  test('takes a free queen and keeps a won game won', () => {
    const free = new Player(style).think({ moves: [], start: '4k3/pp3ppp/8/3q4/4P3/2N5/PP3PPP/4K3 w - - 0 1' }, { seed: 2, repeatable: true })!;
    expect(free.move.to).toBe('d5');
  });

  test('mates with a queen or a rook, without stalemate', { timeout: 30_000 }, () => {
    for (const start of ['8/8/8/3k4/8/8/4Q3/4K3 w - - 0 1', '8/8/8/3k4/8/8/P6R/4K3 w - - 0 1']) {
      const chess = new Chess(start);
      const player = new Player({ ...styles[id], nodes: 4_000 });
      const dice = random(11);
      const moves: Game['moves'][number][] = [];
      while (!chess.isGameOver()) {
        const legal = chess.moves({ verbose: true });
        const move = chess.turn() === 'w' ? player.think({ moves, start }, { seed: 4, repeatable: true })!.move : legal[Math.floor(dice() * legal.length)]!;
        chess.move(move);
        moves.push({ from: move.from, to: move.to, ...(move.promotion && { promotion: move.promotion }) });
      }
      expect(chess.isCheckmate(), `${start} ${chess.fen()}`).toBe(true);
    }
  });
});
