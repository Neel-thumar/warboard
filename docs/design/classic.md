# The Board (`classic`): how it is made
One idea: a good wooden board and a Staunton set under a lamp, for serious games. No story, no names, no hint of who is winning.

## Rules
- Only canvas 2D at runtime: it is the first page, so never import three.js here.
- All pictures are rendered by `node tools/classic/bake.mjs [pieces|board] [spp]` (own path tracer in `tools/classic/page.js`; use 128 spp for the
  real thing). The numbers `FRAME`, cell height 1.06 and foot 0.07 stand in both `page.js` and `draw.ts` and must agree.
- The sheet has columns k q b r p n, white above black. Phones load the `-1` pictures (about 80 KB with the table), large cells the `-2` ones.
- `GROW` in `draw.ts` draws the pieces larger than baked: on a phone size decides whether one can play.
- Pieces stand upright towards whoever sits below, also when the board is turned: from straight above nobody could tell them apart.
- Light comes from the upper left everywhere: in the baked pieces, their shadows, the board's bevel and the varnish.
- The table fades to `EDGE` in `draw.ts` at the lower edge, because the first page goes on below it.

## Behaviour
- `drag(null)` comes before the move it causes, and `skip()` runs in between: the place where the hand let go is kept for 60 ms
  (`let_`), so that a dropped piece does not jump back first.
- `arrive` sets the pieces down only if the board is new; if it has been on screen they are just straightened (the first page hands it over).
- Shadows are 26 px silhouettes drawn large: soft without any blur filter, which Safari lacks.

## Interface
- The phone keeps two rows for actions, however many there are, so that the board does not jump.
- `--accent` is a light green because it is used for text; filled buttons use `--deep`.
