/** The teacher in a worker of its own. It speaks only when asked: one hint against the computer, or a look back at a finished game. */
import { makeMove, type GameState, type Move } from '@chess/core';
import type { Judged } from '@chess/engine';
import type { Lesson, Told } from './coach.worker';

function open(lesson: Lesson, on: (told: Told) => void, failed: () => void) {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('./coach.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Told>) => on(data);
    worker.onerror = failed;
    worker.postMessage(lesson);
  } catch { failed(); }
  return () => worker?.terminate();
}

/** Calls back once, with a legal move or null. Returns a function that stops asking. */
export function askHint(game: GameState, done: (move: Move | null) => void) {
  const stop = open({ kind: 'hint', game }, (t) => { stop(); const m = 'hint' in t ? (t.hint as Move | null) : null; done(m && makeMove(game, m) ? m : null); }, () => done(null));
  return stop;
}
/** `on` gets every judged move as it comes; `done` when all are judged (false: it did not work). */
export function askReview(game: GameState, on: (j: Judged) => void, done: (ok: boolean) => void) {
  const stop = open({ kind: 'review', game }, (t) => { if ('judged' in t) on(t.judged); else { stop(); done(true); } }, () => done(false));
  return stop;
}
