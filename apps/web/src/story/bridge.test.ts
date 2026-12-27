import { expect, it } from 'vitest';
import { playOut } from './testing';

it('bridge can be won to the end', () => {
  expect(playOut('bridge')).toEqual({ kind: 'checkmate', winner: 'w' });
}, 40_000);
