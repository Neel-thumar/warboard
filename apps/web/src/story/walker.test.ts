import { expect, it } from 'vitest';
import { playOut } from './testing';

it('walker can be won to the end', () => {
  expect(playOut('walker')).toEqual({ kind: 'checkmate', winner: 'w' });
}, 40_000);
