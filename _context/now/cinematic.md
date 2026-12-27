# Small Wars rebuild (branch `cinematic`, brief: /home/neel/commut/neel/chess-cinematic-prompt.md)
Turning the sticker board into film-like worlds. Bible: `docs/design/spec.md`. Do not push or deploy.

## Done
- Core story facts, key moments, chapters from a FEN, takeback, worlds and gestures in rooms (tested against wrangler dev).
- Shell in `apps/web/src/{play,stage,table,state,online,ui,story}`; five opponents; seven chapters proven winnable.
- All three prototypes approved: ink, paper, breakfast (notes in `docs/design/<world>.md`).

- Ink complete and played through in the app (all `tools/play.mjs` games); arrival table built (`docs/design/table.md`).

## In progress (one agent each)
- Paper and breakfast: remaining HUD, poster and checks. Ink: outside critic reviewing.

## Next
1. Ink: fix the critic's findings, plus opponent's speech cut off in the top bar, cramped actions on phones, promotion framed too far away.
2. `tools/play.mjs paper|breakfast` in groups with --only; a critic who did not build it for each world and the table; fix; repeat.
3. Film and poster of a real game per world in the app; online game with two browsers.
4. On a quiet machine: frame rate of worlds and table (table fell to 20-37 fps under load, phone start 1.35 s against a 1 s target), load size.
5. Merge notes into `AGENTS.md` traps, then delete this file.
