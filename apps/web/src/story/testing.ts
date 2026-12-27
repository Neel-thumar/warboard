import { getPosition, makeMove, newGame, type GameState, type Move, type Status } from '@chess/core';
import { Player, styles, type OpponentId } from '@chess/engine';
import { CHAPTERS } from './chapters';

/** Enough effort to prove a clear win, little enough for a quick test. */
export const strong = () => new Player({ ...styles.inch, nodes: 40_000 });

/** Plays a chapter to its end with a strong player in the player's chair. */
export function playOut(id: string): Status {
  const c = CHAPTERS.find((x) => x.id === id)!;
  const you = strong();
  const them = new Player({ ...styles[c.opponent as OpponentId], nodes: 20_000 });
  let game: GameState = newGame(c.start);
  for (let i = 0; i < 160 && getPosition(game).status.kind === 'playing'; i++) {
    const player = getPosition(game).turn === c.you ? you : them;
    game = makeMove(game, player.think(game, { repeatable: true })!.move as Move)!;
  }
  return getPosition(game).status;
}
