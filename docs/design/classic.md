# The Board (`classic`): how it is made
One idea: a good wooden board seen from straight above, with clear flat pieces, for serious games. No story, no names, no hint of who is winning.

## Rules
- Only canvas 2D at runtime: it is the first page, so never import three.js here.
- The pieces are our own drawing in `set.ts` (paths in a 100 x 100 square), used by the board, the promotion choice and the taken pieces.
  Never copy another site's set (chess.com's belongs to them).
- Pieces stand in the middle of their square, with a dark outline and no shadow, also in the hand (owner's decision).
- Board and table are pictures from `node tools/classic/bake.mjs`; `FRAME` stands in both `tools/classic/page.js` and `draw.ts` and must agree.
- `SQUARES` in `draw.ts` lies over the baked wood: it keeps the grain quiet and the dark squares light enough for the dark pieces.
  Nothing may shade the board unevenly.
- The table fades to `EDGE` in `draw.ts` at the lower edge, because the first page goes on below it.

## Why
- 2026-12-28 Flat vector pieces, because the owner found the first set hard to read. Rejected: ray-traced Staunton pieces with
  shadows (off centre, soft at phone size), and free sets (cartoonish, or line drawings without wood).

## Behaviour
- `drag(null)` comes before the move it causes, and `skip()` runs in between: the place where the hand let go is kept for 60 ms
  (`let_`), so that a dropped piece does not jump back first.
- `arrive` sets the pieces down only if the board is new; if it has been on screen they are just straightened (the first page hands it over).

## Interface
- The phone keeps two rows for actions, however many there are, so that the board does not jump.
- `--accent` is a light green because it is used for text; filled buttons use `--deep`.
