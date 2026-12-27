import { expect, it } from 'vitest';
import { playOut } from './testing';

it('eggs can be won to the end', () => {
  expect(playOut('eggs')).toEqual({ kind: 'checkmate', winner: 'w' });
}, 40_000);
