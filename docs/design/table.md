# The dark table (arrival)
A real place at night: one lamp out of frame, three things somebody left for you. Code: `apps/web/src/table/scene`, words in `Table.tsx`.

## Rules
- `layout.ts` is the only plan: words and objects both come from it, in CSS pixels. The scene projects those points onto the table, so words never jump when it arrives. Move an object there, not in the scene.
- `layout.ts` must stay free of three.js; it is in the first bundle. Nothing here may import from a world except `kit` and `runner`.
- The red thread ties the three worlds together; it, the painter's seal and the underline are the only red.
- `visit` and `strokes` are module state on purpose: marks last until the page is reloaded, also after a game.

## Traps
- The table top has its own program (`TABLE` in `light.ts`), for speed. Change a light and you must feed it there too (`light()` in `index.ts`).
- Its lamp shadow is a separate picture (`Shade`), only redrawn when something casts: set `shadows = true` after moving an object, or its shadow stays behind.
- `SOFT` assumes the shadow camera's near 3 and far 22 and `BasicShadowMap` (depth must be readable).
- Any question to the graphics card (canvas resize, limits, readback) right after programs are ordered blocks for half a second. Hence the order in `Table.tsx`: construct, `built`, `layout`, `start`.
- While nothing moves, frames come every 250 ms with a short `dt`: use real time for patience.

## Why
- 2026-12-27 The title is cut into the wood by the scene, from the measured heading, which stays in the page for readers and without WebGL.
- 2026-12-27 The pepper mill is only a shadow: its caster is a flat outline hung invisibly in the lamp's way. The shadow is the threat, and it can come closer.

## Secrets
Lamp out for a second and on again (things have moved; the third time the egg wears the crown). Three knocks on the wood. Sit still for a while (a moth; much longer, it finds the egg). The drawer. A finger round the cup ring. The ink stone writes on the table. Crumbs can be flicked, the lamp swung by its chain.
Found details of the worlds leave china shards, paper stars and ink birds, up to nine each.
