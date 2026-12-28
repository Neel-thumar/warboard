/** How the scroll becomes a film: which place is seen, how far the next one has come in, and which move is on the board. */
import type { WorldId } from '@chess/core';

/** Paul Morphy against the Duke of Brunswick and Count Isouard, Paris 1858. */
export const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8';
export const PLIES = OPERA.split(' ').length;

export type Stop = { id: WorldId; /** Screens of scrolling: this place is alone on stage from `from` to `to`. */ from: number; to: number; /** Moves played while it is. */ plies: [number, number] };
/** Pale and dark places take turns. */
export const STOPS: Stop[] = [
  { id: 'classic', from: 0, to: 0.5, plies: [0, 2] },
  { id: 'breakfast', from: 1.25, to: 2.35, plies: [2, 7] },
  { id: 'paper', from: 3.1, to: 4.2, plies: [7, 12] },
  { id: 'rail', from: 4.95, to: 6.05, plies: [12, 17] },
  { id: 'magic', from: 6.8, to: 7.9, plies: [17, 22] },
  { id: 'ink', from: 8.65, to: 9.75, plies: [22, 27] },
  { id: 'cosmos', from: 10.5, to: 11.8, plies: [27, PLIES] },
];
/** Length of the whole film in screens, without the last screen itself. */
export const LENGTH = 12.1;

export type Now = { /** Index of the place on stage. */ at: number; /** 0..1: how far the next place covers it. */ next: number; /** Moves played, with the current one as a fraction. */ ply: number };
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function nowAt(screens: number): Now {
  let at = 0;
  while (at < STOPS.length - 1 && screens >= STOPS[at + 1]!.from) at++;
  const stop = STOPS[at]!, then = STOPS[at + 1];
  // The first moves wait until somebody really scrolls, the last one is left standing.
  const inside = clamp((screens - stop.from - 0.08) / (stop.to - stop.from - 0.12));
  return { at, next: then ? clamp((screens - stop.to) / (then.from - stop.to)) : 0, ply: stop.plies[0] + inside * (stop.plies[1] - stop.plies[0]) };
}
/** Where to scroll to see a place, a little inside it. */
export const screenOf = (id: WorldId) => { const s = STOPS.find((x) => x.id === id)!; return id === 'classic' ? 0 : s.from + 0.04; };

/** One line for every move, in the voice of the place where it is played. Facts only: this game is over, and famous. */
export const LINES: string[] = [
  'Paris, 1858. Paul Morphy has White, and a seat at the opera.',
  'A duke and a count share the Black pieces, and whisper.',
  'The cream goes out early.',
  'The eggs close ranks.',
  'One more egg steps forward. Nobody asked it to.',
  'A pepper pot leans across the cloth.',
  'The first shell is broken.',
  'A horse is torn in half.',
  'The white queen puts the pieces away herself.',
  'A pawn for a pawn. Level again.',
  'A bishop comes forward on his stick.',
  'A rocking horse comes to the door.',
  'The white express changes to line b, and looks at two stations at once.',
  'The dark express stops one short of home, in front of its own bishop.',
  'The second white horse has left the depot.',
  'A small tram, one stop, to keep things tidy.',
  'A bishop closes the line behind the horse.',
  'A pawn reads a very small spell. Shoo.',
  'The horse does not shoo. It takes the pawn.',
  'And is a toadstool for it.',
  'Check. That was the idea.',
  'A horse steps in the way.',
  'The old man and the wall change places.',
  'A wall is moved up behind the horse.',
  'The white wall gives itself away.',
  'The dark wall accepts.',
  'The second wall takes the place of the first.',
  'The dark queen offers to leave the sky together.',
  'Taken, with check.',
  'Taken back.',
  'Now the white queen gives herself away.',
  'The horse has no choice but to take her.',
  'Mate. Two pieces were enough.',
];
