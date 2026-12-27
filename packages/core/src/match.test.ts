import { describe, expect, it } from 'vitest';
import { timeLeft } from './clock';
import { getTimeline } from './events';
import { makeMove, newGame, type GameState, type Move, type Piece } from './game';
import { canMate, checkFlag, newMatch, offerDraw, playMove, resign } from './match';
import { BATTLEFIELDS, SIDE_METAL } from './themes';

const uci = (s: string) => ({ from: s.slice(0, 2), to: s.slice(2, 4), ...(s[4] && { promotion: s[4] }) }) as Move;
const play = (moves: string): GameState =>
  moves.split(' ').reduce<GameState>((state, m) => {
    const next = makeMove(state, uci(m));
    if (!next) throw new Error(`illegal move ${m}`);
    return next;
  }, newGame());
const last = (moves: string) => getTimeline(play(moves)).events.at(-1)!;
const piece = (s: string): Piece => ({ color: s[0] as 'w', type: s[1] as 'k', square: s.slice(2) as 'a1' });

describe('timeline', () => {
  it('keeps piece ids through castling and promotion', () => {
    const castle = last('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1');
    expect(castle).toMatchObject({ id: 'wke1', castle: { rookId: 'wrh1', to: 'f1' }, tier: 2 });
    const t = getTimeline(play('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8n'));
    expect(t.pieces.at(-1)!.find((p) => p.id === 'wpa2')).toMatchObject({ type: 'n', square: 'a8' });
    expect(t.events.at(-1)).toMatchObject({ feats: ['underpromotion'], tier: 3 });
    expect(t.events[2]).toMatchObject({ firsts: ['firstBlood'], capture: { id: 'bpb7' } });
  });

  it('describes en passant and mate', () => {
    expect(last('e2e4 a7a6 e4e5 d7d5 e5d6').capture).toMatchObject({ square: 'd5', enPassant: true });
    expect(last('f2f3 e7e5 g2g4 d8h4')).toMatchObject({
      tier: 4,
      end: { kind: 'checkmate', winner: 'b' },
      check: { king: 'e1', from: ['h4'] },
    });
  });

  it('spots a smothered mate', () => {
    expect(last('e2e4 e7e5 g1e2 b8c6 b1c3 c6d4 g2g3 d4f3').feats).toEqual(['smotheredMate']);
  });
});

describe('match', () => {
  it('runs the clock from the first move and adds increment', () => {
    let m = newMatch({ minutes: 1, increment: 2 });
    m = playMove(m, uci('e2e4'), 1000);
    expect(timeLeft(m.clock!, 'w', 5000)).toBe(62_000);
    expect(timeLeft(m.clock!, 'b', 5000)).toBe(56_000);
    expect(checkFlag(m, 62_000).result).toEqual({ winner: 'w', reason: 'timeout' });
    expect(playMove(m, uci('e7e5'), 70_000).game.moves).toHaveLength(1);
  });

  it('allows one draw offer per move and resigning', () => {
    const offered = offerDraw(newMatch(), 'w');
    expect(offered.drawOffer).toBe('w');
    const declined = { ...offered, drawOffer: null };
    expect(offerDraw(declined, 'w')).toBe(declined);
    expect(resign(newMatch(), 'w', 0).result).toEqual({ winner: 'b', reason: 'resign' });
  });

  it('knows which material can never mate', () => {
    const can = (...p: string[]) => canMate(p.map(piece), 'w');
    expect(can('wke1', 'bke8', 'bqd8')).toBe(false);
    expect(can('wke1', 'wng1', 'bke8', 'bqd8')).toBe(false);
    expect(can('wke1', 'wng1', 'bke8', 'bpa7')).toBe(true);
    expect(can('wke1', 'wbc1', 'bke8')).toBe(false);
    expect(can('wke1', 'wbc1', 'bke8', 'bbc8')).toBe(true);
    expect(can('wke1', 'wpa2', 'bke8')).toBe(true);
  });
});

describe('themes', () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

  it('keeps both sides visible on every square', () => {
    for (const field of Object.values(BATTLEFIELDS))
      for (const square of [field.light, field.dark])
        for (const side of Object.values(SIDE_METAL))
          expect(Math.max(contrast(side.body, square), contrast(side.outline, square))).toBeGreaterThanOrEqual(3);
  });
});
