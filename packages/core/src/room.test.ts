import { describe, expect, it } from 'vitest';
import type { Move } from './game';
import { cleanGesture, cleanPlayer, cleanTimeControl, cleanWorld, type ClientMessage, type Player } from './protocol';
import { act, flagAt, join, newRoom, restoreRoom, tick, type Room } from './room';

const player: Player = { name: 'A' };
const move = (uci: string, ply: number): ClientMessage => ({
  type: 'move',
  ply,
  move: { from: uci.slice(0, 2), to: uci.slice(2, 4) } as Move,
});

function seated(timed = false): Room {
  let room = newRoom({ timeControl: timed ? { minutes: 1, increment: 0 } : null, color: 'w', world: 'ink' });
  room = join(room, 'host', player)!.room;
  return join(room, 'guest', player)!.room;
}

describe('room', () => {
  it('seats two players, returns the same seat, and refuses a third', () => {
    const room = seated();
    expect(join(room, 'guest', player)!.color).toBe('b');
    expect(join(room, 'stranger', player)).toBeNull();
  });

  it('does not allow moves before the opponent arrives', () => {
    const alone = join(newRoom({ timeControl: null, color: 'w', world: 'ink' }), 'host', player)!.room;
    expect(act(alone, 'w', move('e2e4', 0), 0)).toBe(alone);
  });

  it('accepts only the right player, a legal move and the current ply', () => {
    const room = seated();
    expect(act(room, 'b', move('e7e5', 0), 0)).toBe(room);
    expect(act(room, 'w', move('e2e5', 0), 0)).toBe(room);
    expect(act(room, 'w', move('e2e4', 1), 0)).toBe(room);
    expect(act(room, 'w', { type: 'move', ply: 0, move: null as never }, 0)).toBe(room);
    expect(act(room, 'w', move('e2e4', 0), 0).match.game.moves).toHaveLength(1);
  });

  it('lets only the opponent answer a draw offer', () => {
    const offered = act(seated(), 'w', { type: 'offerDraw' }, 0);
    expect(act(offered, 'w', { type: 'answerDraw', accept: true }, 0)).toBe(offered);
    const drawn = act(offered, 'b', { type: 'answerDraw', accept: true }, 0);
    expect(drawn.match.result).toEqual({ winner: null, reason: 'agreement' });
  });

  it('swaps colours when both ask for a rematch', () => {
    const over = act(seated(), 'w', { type: 'resign' }, 0);
    const one = act(over, 'w', { type: 'rematch' }, 0);
    expect(one.round).toBe(0);
    const again = act(one, 'b', { type: 'rematch' }, 0);
    expect(again).toMatchObject({ round: 1, world: 'ink', rematch: { w: false, b: false } });
    expect(again.seats.w!.token).toBe('guest');
    expect(again.match.result).toBeNull();
  });

  it('ends the game on time and survives storage', () => {
    const room = act(seated(true), 'w', move('e2e4', 0), 1000);
    expect(flagAt(room, 1000)).toBe(61_000);
    expect(tick(room, 60_999)).toBe(room);
    expect(tick(room, 61_000).match.result).toEqual({ winner: 'w', reason: 'timeout' });
    expect(restoreRoom(JSON.parse(JSON.stringify(room)))).toEqual(room);
  });

  it('cleans untrusted input', () => {
    expect(cleanPlayer({ name: 'x'.repeat(50) + '\n', extra: 1 })).toEqual({ name: 'x'.repeat(28) });
    expect(cleanWorld('nope')).toBe('breakfast');
    expect(cleanGesture('shout')).toBeNull();
    expect(cleanTimeControl({ minutes: 1e9, increment: 0 })).toBeNull();
  });
});
