import { getPosition, legalTargets, makeMove, needsPromotion, type Color, type GameState, type Move } from '@chess/core';
import type { OpponentId } from '@chess/engine';
import { useEffect, useState } from 'react';
import type { Answer, Question } from './worker';

export type OpponentClock = { remaining: number; increment: number };
export type Reply = {
  /** Always legal in the game it was asked about. */
  move: Move;
  /** Would accept a draw in this position. Use it to answer an offer made before this move. */
  drawAnswer: boolean;
  /** Would rather tip its king now. Rare; only one of them ever does. */
  resigns: boolean;
};

const PATIENCE = 6000;
/** The longest pause in a fast game: still long enough to see the answer coming and premove. */
const QUICK = 350;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Asks a character for moves in a Web Worker, which is started by the first question. */
export class Opponent {
  /** Give every game its own seed; the same seed makes the same choices. */
  seed: number;
  private worker: Worker | null = null;
  private pending: ((answer: Answer | null) => void) | null = null;
  private asked = 0;

  constructor(seed = Date.now() % 1e9) {
    this.seed = seed;
  }

  /**
   * The move to play, after a natural pause. Null if it was cancelled, a newer question was asked,
   * or the game is over. Never rejects.
   */
  async think(game: GameState, opponent: OpponentId, clock?: OpponentClock, quick = false): Promise<Reply | null> {
    const started = Date.now();
    const asking = this.ask({ opponent, game, seed: this.seed, ...(clock && { clock }) });
    const mine = this.asked;
    const answer = await asking;
    if (!answer || mine !== this.asked) return null;
    let move = answer.move as Move | undefined;
    if (!move || !makeMove(game, move)) move = anyMove(game, this.seed);
    if (!move) return null;
    await wait((quick ? Math.min(answer.pause, QUICK) : answer.pause) - (Date.now() - started));
    if (mine !== this.asked) return null;
    return { move, drawAnswer: answer.acceptsDraw, resigns: answer.resigns };
  }

  /** Answers a draw offer at any time, also on the player's own turn. Cancels a move being thought about. */
  async answerDraw(game: GameState, opponent: OpponentId, color: Color): Promise<boolean> {
    return (await this.ask({ opponent, game, seed: this.seed, drawFor: color }))?.acceptsDraw ?? false;
  }

  /** Forget the open question: a new game, a move taken back. */
  cancel(): void {
    this.asked++;
    if (!this.pending) return;
    // A search cannot be interrupted from outside, so the worker is replaced.
    this.stop();
    this.settle(null);
  }

  /** Cancels and frees the worker. Asking again starts a new one. */
  dispose(): void {
    this.cancel();
    this.stop();
  }

  private stop(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private settle(answer: Answer | null): void {
    const done = this.pending;
    this.pending = null;
    done?.(answer);
  }

  private ask(question: Omit<Question, 'id'>): Promise<Answer | null> {
    this.cancel();
    const id = this.asked;
    return new Promise((resolve) => {
      // Without a worker the opponent still answers, with some legal move.
      const failed = () => {
        if (id !== this.asked || !this.pending) return;
        this.stop();
        this.settle({ id, pause: 700, acceptsDraw: false, resigns: false });
      };
      const timer = setTimeout(failed, PATIENCE);
      this.pending = (answer) => {
        clearTimeout(timer);
        resolve(answer);
      };
      try {
        this.worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }: MessageEvent<Answer>) => data.id === this.asked && this.settle(data);
        this.worker.onerror = failed;
        this.worker.postMessage({ ...question, id } satisfies Question);
      } catch {
        failed();
      }
    });
  }
}

/** Some legal move, for when the engine cannot answer. */
export function anyMove(game: GameState, seed: number): Move | undefined {
  const { pieces, turn } = getPosition(game);
  const moves = pieces
    .filter((p) => p.color === turn)
    .flatMap(({ square: from }) => legalTargets(game, from).map((to): Move => ({ from, to, ...(needsPromotion(game, from, to) && { promotion: 'q' }) })));
  return moves[Math.abs(Math.imul(seed + game.moves.length, 0x9e3779b1) >> 5) % moves.length];
}

/** One opponent for as long as the component lives. The worker starts with the first question. */
export function useOpponent(): Opponent {
  const [opponent] = useState(() => new Opponent());
  useEffect(() => () => opponent.dispose(), [opponent]);
  return opponent;
}
