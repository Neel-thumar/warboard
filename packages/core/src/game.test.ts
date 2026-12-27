import { describe, expect, it } from 'vitest';
import { getPosition, legalTargets, makeMove, needsPromotion, newGame, type GameState, type Move } from './game';

// "e2e4" or "a7a8q"
const uci = (s: string) => ({ from: s.slice(0, 2), to: s.slice(2, 4), ...(s[4] && { promotion: s[4] }) }) as Move;

function play(moves: string): GameState {
  return moves.split(' ').reduce<GameState>((state, m) => {
    const next = makeMove(state, uci(m));
    if (!next) throw new Error(`illegal move ${m}`);
    return next;
  }, newGame());
}

describe('game', () => {
  it('rejects illegal moves and moving out of turn', () => {
    expect(makeMove(newGame(), uci('e2e5'))).toBeNull();
    expect(makeMove(newGame(), uci('e7e5'))).toBeNull();
    expect(legalTargets(newGame(), 'e2').sort()).toEqual(['e3', 'e4']);
  });

  it('detects checkmate and stops the game', () => {
    const state = play('f2f3 e7e5 g2g4 d8h4');
    expect(getPosition(state).status).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(legalTargets(state, 'a2')).toEqual([]);
  });

  it('detects threefold repetition', () => {
    const state = play('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8');
    expect(getPosition(state).status).toEqual({ kind: 'draw', reason: 'repetition' });
    expect(makeMove(state, uci('e2e4'))).toBeNull();
  });

  it('requires a piece choice on promotion', () => {
    const state = play('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6');
    expect(needsPromotion(state, 'b7', 'a8')).toBe(true);
    expect(makeMove(state, uci('b7a8'))).toBeNull();
    const next = makeMove(state, uci('b7a8n'))!;
    expect(getPosition(next).pieces).toContainEqual({ square: 'a8', type: 'n', color: 'w' });
  });

  it('handles castling and en passant', () => {
    const castled = play('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1');
    expect(getPosition(castled).pieces).toContainEqual({ square: 'f1', type: 'r', color: 'w' });
    const passant = play('e2e4 a7a6 e4e5 d7d5 e5d6');
    expect(getPosition(passant).pieces.some((p) => p.square === 'd5')).toBe(false);
  });
});
