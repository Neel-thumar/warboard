/** What every storyteller owes the reader, whatever the game was. */
import { getTimeline, keyMoments, restoreGame, tellStory, type Move } from '@chess/core';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import * as breakfast from './breakfast/story';
import * as bricks from './bricks/voice';
import * as classic from './classic/words';
import * as cosmos from './cosmos/voice';
import * as ink from './ink/voice';
import * as magic from './magic/voice';
import * as paper from './paper/voice';
import * as rail from './rail/voice';

/** Random but repeatable legal games: strange ones, so every kind of moment comes up. */
function game(seed: number) {
  const chess = new Chess(), moves: Move[] = [];
  while (moves.length < 160 && !chess.isGameOver()) {
    const all = chess.moves({ verbose: true }), takes = all.filter((m) => m.captured || m.promotion);
    seed = (seed * 48271) % 2147483647;
    const from = takes.length && seed % 3 === 0 ? takes : all;
    const m = from[(seed >> 4) % from.length]!;
    chess.move(m);
    moves.push({ from: m.from, to: m.to, ...(m.promotion && { promotion: m.promotion }) } as Move);
  }
  return tellStory(getTimeline(restoreGame(moves)!));
}
const games = Array.from({ length: 40 }, (_, i) => game(i * 7919 + 13));

describe.each(Object.entries({ classic, breakfast, paper, ink, rail, magic, cosmos, bricks }))('the voice of %s', (_, voice) => {
  it('has words for every moment of a film', () => {
    const silent = games.flatMap((beats) => keyMoments(beats).filter((m) => !voice.caption(m, beats).trim()).map((m) => m.why));
    expect([...new Set(silent)]).toEqual([]);
  });
  it('never leaves a hole in a sentence', () => {
    for (const beats of games.slice(0, 12)) {
      const said = [...keyMoments(beats).map((m) => voice.caption(m, beats)), ...beats.map((_, i) => voice.narrate(beats.slice(0, i + 1)))];
      expect(said.filter((s) => /undefined|null|NaN|\[object| {2}/.test(s))).toEqual([]);
    }
  });
});
