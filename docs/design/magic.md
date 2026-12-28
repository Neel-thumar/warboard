# magic: The Apprentice’s Mistake

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: a 2D world on a cellar floor. Two armies of chalk (White) and soot (Black) read spells aloud from the wrong page. Whoever is taken is turned into something else and stays.

## Rules
- Everything that happens is drawn in chalk first. A move is a sign on the square it goes to; each kind has its own (`SIGIL`) and its own way there (`spells.ts`).
- A capture is a transformation, never a blow. The victim's outline is bent into the new shape (`paintBetween`, 72 points each).
- One warm colour, candle amber: flames, whose turn it is, last move. No purple, no glow round spells.
- Faces are offended or curious, never tired or frightened. Frog lids slope towards the nose (`cross`); level half-shut lids look sleepy.
- Never a hint about good or bad moves, in words or in marks.

## Files (`apps/web/src/worlds/magic/`)
- Drawing, no state: `chalk` (lines, signs), `pieces`, `things` (what people become), `props` (the master's things), `room` (floor, board, where things lie), `traces`.
- `lore`: which spell goes wrong and how, all from the game itself.
- Classes: `FlatWorld` < `Cellar` (painting) < `Life` (idle, touch, secrets) < `Spells` (moves, captures) < `MagicWorld` (arrival, castling, promotion, check, endings, poster).
- `voice` (words), `sound`, `Hud.tsx`, `magic.css`.
- First page: `home/skins/magic.ts`, `magic.css`.

## Traps
- `chalk`, `pieces`, `things`, `props`, `room`, `traces` are in the first bundle through the home skin. They must not import the world, lore or voice.
- Feet stand at y = 86 here and at y = 88 on the first page: the skin moves pieces by 2.
- `lore` is seeded by the beat, so a refresh finds the same frogs. Only a touched jar changes that; it is kept in sessionStorage (`magic.jars`) and cleared by a new game. A taken queen is always a swan, whatever the jar says.
- The check mark is not painted while a scene runs: the marks arrive before the piece does, and `checkScene` closes the circle itself.
- `life()` counts quiet time for the broom. The runner sleeps and then reports 16 ms, so the wait it was given is added back unless somebody nudged it.
- In the margin of a phone frogs overlap: `hit` takes the nearest middle, not the topmost.
- `.wax` and `.tray` belong to the shared letter styles; Hud classes start with `mg-`.
- Sheets carry no chalk texture: their sticky button rows are flat `--sheet` and would show as a patch.
- At 360x640 the storyteller has only the 33 px between board and cabinet for 6 s. Keep `narrate` lines under about 88 characters.

## Secrets
`jar` (a touched jar decides the next spell), `page` (fifth page of the book), `wand` (third drawing), `dark` (all candles out), `chorus` (three different frogs in a row), `again` (one frog seven times), `broom` (about a minute of quiet). All can be found with calm motion.

## Open items
- About 4% of the storyteller's lines are longer than 88 characters and are cut on the smallest phones; the Story button shows them whole.
- In brisk pace a rook's slab arrives while its victim is still changing; the two overlap for about 0.2 s.
