import { getPosition, makeMove, newGame, type GameState, type Move } from '@chess/core';
import { expect, it } from 'vitest';
import { CHAPTERS } from './chapters';
import { strong } from './testing';

it.each(CHAPTERS.filter((c) => c.start).map((c) => [c.id, c] as const))('%s favours the player', (_, c) => {
  let game: GameState = newGame(c.start);
  if (getPosition(game).turn !== c.you) game = makeMove(game, strong().think(game, { repeatable: true })!.move as Move)!;
  expect(strong().think(game, { repeatable: true })!.score).toBeGreaterThan(120);
}, 15_000);
