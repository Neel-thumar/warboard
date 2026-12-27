import type { WorldId } from '@chess/core';

/** What the storyteller says about each object before it is opened. */
export const BLURBS: Record<WorldId, { object: string; title: string; line: string }> = {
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
