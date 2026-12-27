# Small Wars rebuild (branch `cinematic`, brief: /home/neel/commut/neel/chess-cinematic-prompt.md)
Turning the sticker board into film-like worlds. Bible: `docs/design/spec.md`. Do not push or deploy.

## Done
- Core story facts, key moments, chapters from a FEN, takeback, worlds and gestures in rooms (tested against wrangler dev).
- Shell in `apps/web/src/{play,stage,table,state,online,ui,story}`; five opponents; seven chapters proven winnable.
- All three prototypes approved: ink, paper, breakfast (notes in `docs/design/<world>.md`).

## In progress (one builder each)
- Finishing ink, paper and breakfast: captures, promotion, endings, voice, Hud, sound, secrets, poster.
- Arrival scene: `apps/web/src/table/scene`.

## Next
1. Install the fonts each world asks for; `tools/play.mjs <world>` in groups with --only, all worlds.
2. Critic rounds with agents that did not build the world; fix; repeat.
3. Look at the film and the poster of a real game per world; online game with two browsers.
4. README, third-party file (three.js, fonts), frame rate and load size, `AGENTS.md` traps. Then delete this file.
