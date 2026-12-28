import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { plannedTargets, premoved, toPgn } from './extras';
import { getPosition, legalTargets, newGame, restoreGame, type Move } from './game';

const play = (text: string) => restoreGame(text.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }) as Move))!;

describe('a planned move', () => {
  it('may go wherever the piece could go on an empty board', () => {
    expect(plannedTargets(newGame(), 'g1').sort()).toEqual(['e2', 'f3', 'h3']);
    expect(plannedTargets(newGame(), 'a7').sort()).toEqual(['a5', 'a6', 'b6']);
    expect(plannedTargets(newGame(), 'e1')).toEqual(expect.arrayContaining(['g1', 'c1', 'e2']));
    expect(plannedTargets(newGame(), 'e4')).toEqual([]);
  });
  it('never leaves out a legal move', () => {
    const game = play('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6');
    for (const from of ['e1', 'c4', 'f3', 'd2', 'h1'] as const) expect(plannedTargets(game, from)).toEqual(expect.arrayContaining(legalTargets(game, from)));
  });
});
describe('several planned moves', () => {
  const at = (pieces: { square: string; type: string; color: string }[]) => pieces.map((p) => `${p.color}${p.type}${p.square}`);
  const start = getPosition(newGame()).pieces;
  it('are shown one after the other, the same piece twice too', () => {
    const now = at(premoved(start, 'w', [{ from: 'g1', to: 'f3' }, { from: 'f3', to: 'e5' }]));
    expect(now).toContain('wne5');
    expect(now).not.toContain('wng1');
    expect(now).toHaveLength(32);
  });
  it('take the rook along when castling, and make a queen', () => {
    expect(at(premoved(start, 'w', [{ from: 'e1', to: 'g1' }]))).toEqual(expect.arrayContaining(['wkg1', 'wrf1']));
    expect(at(premoved(start, 'w', [{ from: 'a2', to: 'a8' }]))).toContain('wqa8');
  });
  it('pass over a piece that is not there, and leave the other side where it is', () => {
    expect(premoved(start, 'w', [{ from: 'e4', to: 'e5' }, { from: 'e7', to: 'e5' }])).toEqual(start);
    expect(plannedTargets(newGame(), 'f3', premoved(start, 'w', [{ from: 'g1', to: 'f3' }]))).toContain('e5');
  });
});
describe('the game as text', () => {
  it('is read by another program, move for move', () => {
    const game = play('f2f3 e7e5 g2g4 d8h4'), text = toPgn(game, { w: 'Ada "the fox"', b: '' }, { winner: 'b', reason: 'checkmate' }, '2026.12.28');
    const chess = new Chess();
    chess.loadPgn(text);
    expect(chess.history()).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(text).toContain('[White "Ada the fox"]');
    expect(text).toContain('[Black "?"]');
    expect(text.trim().endsWith('0-1')).toBe(true);
  });
  it('keeps a start that is not the usual one', () => {
    const start = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 12';
    const text = toPgn(restoreGame([{ from: 'e8', to: 'e7' }], start)!, { w: 'a', b: 'b' }, null, '2026.12.28');
    expect(text).toContain(`[FEN "${start}"]`);
    expect(text).toContain('12... Ke7 *');
  });
});
