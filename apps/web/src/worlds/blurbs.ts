import { WORLD_IDS, type WorldId } from '@chess/core';

/** The worlds that lie on the table as objects. The classic board is the table's own. */
export const TABLE_WORLDS = WORLD_IDS.filter((id) => id !== 'classic');

/** What the storyteller says about each object before it is opened. */
export const BLURBS: Record<WorldId, { object: string; title: string; line: string }> = {
  classic: { object: 'A chessboard', title: 'The Board', line: 'A plain, good board. Nothing else.' },
  breakfast: {
    object: 'An egg cup', title: 'The Breakfast War',
    line: 'Twenty to six. The china and the iron each believe that they serve breakfast.',
  },
  paper: {
    object: 'A closed book', title: 'The Paper Crown',
    line: 'Two houses, one crown, and it was cut too small for both of them.',
  },
  ink: {
    object: 'A rolled scroll', title: 'The Unfinished Scroll',
    line: 'The painter left before the battle did. The brush is still wet.',
  },
};
