import { getTimeline, restoreGame, type Move } from '@chess/core';
import { describe, expect, it } from 'vitest';
import { LENGTH, LINES, nowAt, OPERA, PLIES, screenOf, STOPS } from './plan';

describe('the film of the first page', () => {
  it('plays the whole game, legally, to the mate, with a line for every move', () => {
    const game = restoreGame(OPERA.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }) as Move));
    const story = getTimeline(game!);
    expect(story.events).toHaveLength(PLIES);
    expect(story.events.at(-1)!.end?.kind).toBe('checkmate');
    expect(LINES).toHaveLength(PLIES);
  });
  it('never goes backwards, never jumps, and ends on the last move', () => {
    let before = nowAt(0);
    expect(before).toEqual({ at: 0, next: 0, ply: 0 });
    for (let s = 0; s <= LENGTH; s += 0.005) {
      const now = nowAt(s);
      expect(now.at + now.next).toBeGreaterThanOrEqual(before.at + before.next - 1e-9);
      expect(now.ply).toBeGreaterThanOrEqual(before.ply - 1e-9);
      expect(now.ply - before.ply).toBeLessThan(0.1);
      before = now;
    }
    expect(before.ply).toBe(PLIES);
  });
  it('gives every move to one place, and the mate to the last', () => {
    expect(STOPS.map((s) => s.id)).toEqual(['classic', 'bricks', 'cosmos', 'rail', 'magic', 'breakfast', 'paper', 'ink']);
    STOPS.forEach((s, i) => { expect(s.plies[0]).toBe(i ? STOPS[i - 1]!.plies[1] : 0); expect(s.to).toBeGreaterThan(s.from); });
    expect(STOPS.at(-1)!.plies[1]).toBe(PLIES);
  });
  it('leads to each place while it is alone on stage', () => {
    for (const s of STOPS) expect(nowAt(screenOf(s.id))).toMatchObject({ at: STOPS.indexOf(s), next: 0 });
  });
});
