# Small Wars rebuild (branch `cinematic`, brief: /home/neel/commut/neel/chess-cinematic-prompt.md)
Turning the sticker board into film-like worlds. Bible: `docs/design/spec.md`.

## Done
- Core: story facts (`story.ts`), key moments, chapters from a FEN, takeback, worlds and gestures in rooms.
- Shell: `apps/web/src/{play,stage,table,state,online,ui}`; lab page and `tools/film.mjs`.

## In progress
- Prototypes of the three worlds in `apps/web/src/worlds/{breakfast,paper,ink}`, notes in `docs/design/<world>.md`.
- `packages/engine` and `apps/web/src/opponents`.

## Next
1. `play/bot.tsx` (joins opponents to the game), story chapters, table scene (`table/Table.tsx` is a placeholder).
2. Finish `breakfast` completely, then the others; critic rounds with agents that did not build the world.
3. Full games in every world: bot, one device, online; third-party file, README, measurements.
