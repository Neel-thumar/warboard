import type { Color, Match, WorldId } from '@chess/core';

/** One chapter: a real position with a reason to fight. */
export type Chapter = {
  id: string;
  title: string;
  world: WorldId;
  teaser: string;
  /** Shown before starting, in plain words. */
  goal: string;
  before: string;
  start?: string;
  you: Color;
  opponent: string;
  done(match: Match): boolean;
};

const win = (you: Color) => (match: Match) => match.result?.winner === you;

export const CHAPTERS: Chapter[] = [
  {
    id: 'eggs', title: 'Only the Eggs', world: 'breakfast', opponent: 'semolina', you: 'w',
    teaser: 'Everybody of rank has overslept. The eggs decide to settle it themselves.',
    goal: 'Win with a king and eight pawns against six.',
    before: 'Twenty to six, and the shelves are nearly empty. Two old mills, and a great many eggs who have been told to wait.',
    start: '4k3/ppp2ppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    done: win('w'),
  },
  {
    id: 'toaster', title: 'The Toaster Is at the Repairman', world: 'breakfast', opponent: 'hortense', you: 'w',
    teaser: 'The iron side is one toaster short this morning. They have decided not to mention it.',
    goal: 'Win against an army without one of its rooks.',
    before: 'There is a clean square on the iron shelf where a toaster used to stand. Nobody looks at it.',
    start: '1nbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQk - 0 1',
    done: win('w'),
  },
  {
    id: 'drawer', title: 'Two Queens in a Drawer', world: 'paper', opponent: 'undercroft', you: 'b',
    teaser: 'The queens have been put away together until they can be civil. A horse was lost while looking for the key.',
    goal: 'Win without queens; the other side also lacks a knight.',
    before: 'On this page somebody has cut out both queens, very neatly, and shut them in the drawer. One of the horses went in with them.',
    start: 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/R1B1KBNR w KQkq - 0 1',
    done: win('b'),
  },
  {
    id: 'tower', title: 'The Last Tower on Each Side', world: 'paper', opponent: 'undercroft', you: 'w',
    teaser: 'Near the end of the book the castles are folded flat, all but two.',
    goal: 'Win a rook ending with two extra pawns.',
    before: 'So many pages have been torn out by now that you can see through to the end.',
    start: '8/5pk1/6p1/1r5p/7P/R1P2PP1/1P4K1/8 w - - 0 1',
    done: win('w'),
  },
  {
    id: 'walker', title: 'One Walker', world: 'ink', opponent: 'tallow', you: 'w',
    teaser: 'A king, a single walker and a long white field. Go in front of him, not behind.',
    goal: 'Bring the last pawn home. There is only one way to begin.',
    before: 'The mist took everyone else. Three figures are left on the paper, and one of them is very small.',
    start: '8/8/4k3/8/8/4K3/4P3/8 w - - 0 1',
    done: win('w'),
  },
  {
    id: 'bridge', title: 'The Bridge', world: 'ink', opponent: 'tallow', you: 'w',
    teaser: 'The walker stands at the door, and his own king is in the way. Old painters knew what to do.',
    goal: 'Win the most famous rook ending there is.',
    before: 'One step from the edge of the paper. The rain comes from the side, so somebody must build a roof.',
    start: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1',
    done: win('w'),
  },
  {
    id: 'unfinished', title: 'The Unfinished Battle', world: 'ink', opponent: 'inch', you: 'w',
    teaser: 'Both armies, all of them, and the one who has watched every game so far.',
    goal: 'Play it to its end. Any end.',
    before: 'This is the scroll the painter left. Everyone is standing where they stood that day.',
    done: (match) => !!match.result,
  },
];
