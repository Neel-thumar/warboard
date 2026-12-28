import type { WorldId } from '@chess/core';

/** The worlds that lay on the old table as objects (`table/scene`, no longer shown). Newer worlds have none. */
export const TABLE_WORLDS = ['breakfast', 'paper', 'ink'] as const satisfies readonly WorldId[];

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
  magic: {
    object: 'A crooked wand', title: 'The Apprentice’s Mistake',
    line: 'The master is out until morning. Two armies of chalk and soot have read the wrong page aloud.',
  },
  rail: {
    object: 'A railway ticket', title: 'The Last Train',
    line: 'Two companies, one network, and only one more train tonight.',
  },
  cosmos: {
    object: 'A brass telescope', title: 'The Event Horizon',
    line: 'The Day and the Night have circled each other for a long time. Something at the edge has begun to pull.',
  },
  bricks: {
    object: 'A toy brick', title: 'The Brick Rebellion',
    line: 'One army was built by the booklet. The other was built from what was left over.',
  },
};
