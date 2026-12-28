# packages/engine
Our own chess engine and the five characters' ways of playing. Plain data in and out, no DOM.

## Rules
- Only our own code and tables; nothing copied from other engines or opening books, because the licence must stay ours.
- `Thought.score` is for tests. `apps/web/src/opponents/worker.ts` drops it, so the interface cannot hint who is winning.
- `judge.ts` is the teacher, with no character: for the Hint button and for looking back at a finished game (`apps/web/src/play/coach.ts`), never for anything else.
- A character's strength is `depth`, `overlook` and `margin` in `styles.ts`. After changing one, play the neighbours against each other (30+ games) and check the order still holds.
- `styles.ts` keys are saved in games as opponent ids; do not rename them.

## Traps
- Each side can see the board with its own weights, so scores are not symmetric. Remembered evaluations are cleared for every search.
- With `overlook` some replies are skipped, so remembered positions are only true for that turn. `Player` forgets them each move.
- Time limits make results differ from run to run. Tests must pass `repeatable: true`.
- In a won endgame a promotion may be put off for a few moves, because queening now and later score the same. It does arrive.

## Why
- 2026-12-27 Weak characters miss replies (long lines most, recaptures never) instead of playing random moves, because random blunders feel fake. Only `semolina` may walk into mate in one.
