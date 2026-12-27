import { Player, styles, type Game, type OpponentId } from '@chess/engine';

export type Question = {
  id: number;
  opponent: OpponentId;
  game: Game;
  seed: number;
  clock?: { remaining: number; increment: number };
  /** Set to ask only whether this side would accept a draw. */
  drawFor?: 'w' | 'b';
};
export type Answer = {
  id: number;
  move?: { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' };
  pause: number;
  acceptsDraw: boolean;
  resigns: boolean;
};

const port = self as unknown as { onmessage: (e: MessageEvent<Question>) => void; postMessage(answer: Answer): void };
let player: { id: OpponentId; player: Player } | null = null;

port.onmessage = ({ data: { id, opponent, game, seed, clock, drawFor } }) => {
  if (player?.id !== opponent) player = { id: opponent, player: new Player(styles[opponent]) };
  if (drawFor) {
    port.postMessage({ id, pause: 0, acceptsDraw: player.player.answerDraw(game, drawFor), resigns: false });
    return;
  }
  const thought = player.player.think(game, { seed, ...(clock && { clock }) });
  // The score stays here on purpose: nothing on screen may show who is winning.
  port.postMessage(
    thought
      ? { id, move: thought.move, pause: thought.pause, acceptsDraw: thought.acceptsDraw, resigns: thought.resigns }
      : { id, pause: 0, acceptsDraw: false, resigns: false },
  );
};
