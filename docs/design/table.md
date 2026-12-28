# The dark table (no longer shown)
Since 2026-12-28 the first page is `docs/design/home.md`; this table is unused and waits to be deleted. Of "Adding a world", steps 1, 2, 3 and 6 to 8 still hold; instead of 4 and 5 a world needs a skin in `apps/web/src/home/skins` and a stop in `home/plan.ts`.

The second panel of the home page, under the professional board. A real place at night: one lamp out of frame, three things somebody left for you, and a corner of an ordinary chessboard with a king and a pawn, so that nobody has to guess what this is. Code: `apps/web/src/table/scene`, words in `Table.tsx`.

## Rules
- `layout.ts` is the only plan: words and objects both come from it, in CSS pixels. The scene projects those points onto the table, so words never jump when it arrives. Move an object there, not in the scene.
- `layout.ts` must stay free of three.js; it is in the first bundle. Nothing here may import from a world except `kit` and `runner`.
- The red thread ties the three worlds together; it, the painter's seal and the underline are the only red.
- The king and pawn are plain club pieces (Staunton): no faces, no jokes in their shape.
- `visit` and `strokes` are module state on purpose: marks last until the page is reloaded, also after a game.

- The panel takes its size from its box, never from the window. It is built when it comes near (or the page has been idle), and draws nothing while out of sight (`show`).
- A swipe on wood scrolls the page. Only what can be led (pawn, king, brush, seal, ring) holds the finger: `grip`. A new thing to drag goes into that list.
- Objects are `TABLE_WORLDS` (`worlds/blurbs.ts`), not `WORLD_IDS`: the plain board has no object here. Touching the corner of the board leads up to it (`onBoard`).

## Traps
- The table top has its own program (`TABLE` in `light.ts`), for speed. Change a light and you must feed it there too (`light()` in `index.ts`).
- Its lamp shadow is a separate picture (`Shade`), only redrawn when something casts: set `shadows = true` after moving an object, or its shadow stays behind.
- `SOFT` assumes the shadow camera's near 3 and far 22 and `BasicShadowMap` (depth must be readable).
- Any question to the graphics card (canvas resize, limits, readback) right after programs are ordered blocks for half a second. Hence the order in `Table.tsx`: `make`, `built`, `carve`, `layout`, `start`, each in small steps.
- `still-tall.webp` and `still-wide.webp` stand in until the lamp comes on. After moving anything in `layout.ts`, make them again: in the console of the dev page, at 390x844 and 1280x800, `await table.picture()` gives the file as a data URL.
- Leaving for a game unmounts the table, a setup sheet only sets `gone`: `visit.inside` and `back()` cover both, so the camera always comes out of the thing it went into.
- While nothing moves, frames come every 250 ms with a short `dt`: use real time for patience.

## Why
- 2026-12-27 The title is cut into the wood by the scene, from the measured heading, which stays in the page for readers and without WebGL.
- 2026-12-27 The pepper mill is only a shadow: its caster is a flat outline hung invisibly in the lamp's way. The shadow is the threat, and it can come closer.

## Adding a world
1. Its name in `WORLD_IDS` (`packages/core/src/protocol.ts`). Type errors then lead through the next four steps.
2. The world: `apps/web/src/worlds/<id>/index.ts` (contract in `worlds/types.ts`), one line in `worlds/registry.ts`.
3. What the storyteller says: `worlds/blurbs.ts`. Its sign on the thread: `SIGNS` in `table/Chapters.tsx`.
4. Its object: `table/scene/objects/<id>.ts` exports a `Kind` with `make` and `foot`; one line in `objects/index.ts`, one in `SIZE` in `layout.ts`. Rows, thread, words, waking, falling in and coming out follow.
5. Its picture on the score sheet (optional): `print` in `scene/paint.ts`. New stills (see Traps).
6. Fonts and sounds: only OFL or our own; the licence lies beside the font.
7. `npm test`, `node tools/play.mjs <id>`, `/lab.html?world=<id>&live`, then this table at 390x844 and 1280x800.
8. `docs/design/<id>.md`, and its name in the Map of `AGENTS.md`.
Up to six share one table; what to do with a seventh stands above `planFor`.

## Secrets
Lamp out for a second and on again (things have moved; the third time the egg wears the crown). One knock wakes the egg and sends a crumb to the pawn; three get an answer; one on the knot. Sit still (a moth; much longer, it finds the egg). The drawer (other things on other days, `TODAY`). The pawn takes one square, the king can be pushed over. The cup ring: tap or circle it. The brush writes, the seal signs, both also where you drag them. The title gives splinters, the thread turns its spool, crumbs fly, the lamp swings by its chain.
Found details of the worlds leave china shards, paper stars and ink birds, up to nine each. The last game leaves its loser beside the board, on the score sheet (`last`).
