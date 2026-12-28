import { describe, expect, it } from 'vitest';
import { hint, judge } from './judge';

const moves = (text: string) => text.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2, 4) }));
const FIXED = { depth: 5, nodes: 60_000 };

describe('the teacher', () => {
  it('sees a mate in one', () => {
    expect(hint({ moves: moves('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6') }, FIXED)).toMatchObject({ from: 'h5', to: 'f7' });
  });
  it('has nothing to say when the game is over', () => {
    expect(hint({ moves: moves('f2f3 e7e5 g2g4 d8h4') }, FIXED)).toBeNull();
  });
  it('finds the move that lost, and nothing wrong with the mate', () => {
    const all = [...judge({ moves: moves('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7') }, FIXED)];
    expect(all.map((j) => j.ply)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(Math.max(...all.map((j) => j.lost))).toBe(all[5]!.lost);
    expect(all[5]!.lost).toBeGreaterThan(500);
    expect(all[6]!.lost).toBe(0);
  });
  it('notices a mate that was not given', () => {
    const all = [...judge({ moves: moves('e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5e2') }, FIXED)];
    expect(all[6]!.missedMate).toBe(true);
  });
});
