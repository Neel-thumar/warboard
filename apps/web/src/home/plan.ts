/** How the scroll becomes a film: which place is seen, how far the next one has come in, and which move is on the board. */
import type { WorldId } from '@chess/core';

/** Paul Morphy against the Duke of Brunswick and Count Isouard, Paris 1858. */
export const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8';
export const PLIES = OPERA.split(' ').length;

export type Stop = { id: WorldId; /** Screens of scrolling: this place is alone on stage from `from` to `to`. */ from: number; to: number; /** Moves played while it is. */ plies: [number, number] };
/** Pale and dark places take turns. */
export const STOPS: Stop[] = [
  { id: 'classic', from: 0, to: 0.5, plies: [0, 2] },
  { id: 'bricks', from: 1.25, to: 2.6, plies: [2, 8] },
  { id: 'cosmos', from: 3.35, to: 4.35, plies: [8, 12] },
  { id: 'rail', from: 5.1, to: 6.2, plies: [12, 17] },
  { id: 'magic', from: 6.95, to: 8.05, plies: [17, 22] },
  { id: 'breakfast', from: 8.8, to: 9.8, plies: [22, 26] },
  { id: 'paper', from: 10.55, to: 11.45, plies: [26, 29] },
  { id: 'ink', from: 12.2, to: 13.4, plies: [29, PLIES] },
];
/** Length of the whole film in screens, without the last screen itself. */
export const LENGTH = 13.7;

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
/** The moves played in a place: what a skin grows by. */
export const pliesOf = (id: WorldId) => STOPS.find((x) => x.id === id)!.plies;
/** Where to scroll to see a place, a little inside it. */
export const screenOf = (id: WorldId) => { const s = STOPS.find((x) => x.id === id)!; return id === 'classic' ? 0 : s.from + 0.04; };

/** One line for every move, in the voice of the place where it is played. Facts only: this game is over, and famous. */
export const LINES: string[] = [
  'Paris, 1858. Paul Morphy has White, and a seat at the opera.',
  'A duke and a count share the Black pieces, and whisper.',
  'Step one: the horse. Press until it clicks.',
  'The other side has no booklet. One pawn behind another, and it holds.',
  'Step two: a second pawn in the middle, beside the first.',
  'A dark bishop leans on the horse. This is not in the booklet.',
  'The first pawn is five loose bricks again.',
  'And the horse is back in its box. Nobody numbered the pieces.',
  'The white queen rises for the first time. A bishop goes out.',
  'A small moon for a small moon. The sky is even again.',
  'A bishop sets out on a long slanted course, and the dark king lies near the end of it.',
  'A dark horse comes up, and stands in the white queen’s light.',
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
  'The pepper mill moves over, and a toaster comes round to stand guard.',
  'An iron toaster is pushed up behind the creamer.',
  'The china toaster lands on the creamer. Milk to the edge of the cloth.',
  'Toaster takes toaster. Crumbs everywhere.',
  'A second tower is pushed along the back of the stage, to where the first one stood.',
  'The dark queen offers the white queen a dance. Neither would come back from it.',
  'The bishop tears the tower down. Check.',
  'A dark horse. Where the bishop stood, only water.',
  'The white queen walks into the black ink alone. Check.',
  'The horse must take her. No other stroke is left.',
  'One straight stroke, the whole length of the paper. Mate.',
];
