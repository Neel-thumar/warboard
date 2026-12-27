import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { getTimeline, keyMoments, newGame, restoreGame, tellStory, type Move } from './index';

function beats(sans: string, start?: string) {
  const chess = new Chess(start);
  const moves = sans.split(' ').map((s) => {
    const m = chess.move(s);
    return { from: m.from, to: m.to, ...(m.promotion && { promotion: m.promotion }) } as Move;
  });
  return tellStory(getTimeline(restoreGame(moves, start)!));
}

describe('story', () => {
  it('knows revenge, recapture and who is avenged', () => {
    const b = beats('e4 d5 exd5 Qxd5 Nc3 Qxg2 Bxg2');
    expect(b[2]!.facts).toContain('firstBlood');
    expect(b[3]!.facts).toEqual(expect.arrayContaining(['recapture', 'revenge']));
    expect(b[3]!.avenges).toBe('bpd7');
    expect(b[5]!.facts).toContain('neverLeftHome');
    expect(b[6]!.facts).toEqual(expect.arrayContaining(['giantFalls', 'firstQueenFall', 'lastOfKind']));
    expect(b[5]!.hero.taken).toHaveLength(2);
  });
  it('follows a pawn from home to the crown', () => {
    const b = beats('a8=Q Ke7', '8/P2k4/8/8/8/8/8/4K3 w - - 0 1');
    expect(b[0]!.hero).toMatchObject({ born: 'p', type: 'q', path: ['a7', 'a8'] });
  });
  it('counts a siege and answers to check', () => {
    const b = beats('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Qe7 Nc3 Qb4 a3 Qxd4');
    expect(b[8]!.facts).toContain('siege');
    expect(b[8]!.fallenHere).toBe(4);
    expect(beats('e4 e5 Bc4 d6 Bxf7+ Kxf7')[5]!.facts).toContain('escape');
  });
  it('films the opening, the big moments and the end, in order', () => {
    const m = keyMoments(beats('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'));
    expect(m[0]!.why).toBe('opening');
    expect(m.at(-1)).toMatchObject({ ply: 7, why: 'ending' });
    expect(keyMoments([])).toEqual([]);
  });
  it('starts a chapter from a position', () => {
    const fen = '8/P2k4/8/8/8/8/8/4K3 w - - 0 1';
    expect(getTimeline(newGame(fen)).pieces[0]).toHaveLength(3);
  });
});
