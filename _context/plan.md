# Plan
Standard chess: a professional board first, story worlds further down the same table. Cheap to run, mobile app later.

## Constraints
- Small server budget: no accounts, no database, no saved game history on the server. Bot games run in the browser.
- Scale up later; mobile app later, so game logic must not depend on the web UI.
- The server validates every online move and owns the clock.
- Everything shipped is our own work or licensed for commercial use, recorded in `apps/web/public/THIRD-PARTY-LICENSES.txt`.

## Why
- 2026-12-27 Worlds instead of themes, because skins on one sticker board stayed forgettable. Rejected: the earlier board with swappable piece styles (in git history before branch `cinematic`).
- 2026-12-27 Own engine in a worker (`packages/engine`), because Stockfish is GPL-3.0 and would limit a closed or store release.
- 2026-12-27 Raw WebGL2 for ink, three.js for paper, breakfast and the table: ink needs brush strokes, not a 3D scene.

- 2026-12-28 The first page is a plain professional board with three ways to play, because people must see at once that this is chess; the worlds follow on scrolling. No random opponents for now, only invitations (owner's decision).
- 2026-12-28 A world is built behind its setup sheet and handed to the game (`apps/web/src/stage/berth.ts`), because building it on "Begin" froze the page and cut its entrance.

- 2026-12-28 Three flat worlds more (rail, magic, cosmos) on one shared canvas 2D base, because the owner wants more worlds over time and a flat one is cheaper to make and to run than a 3D one.
- 2026-12-28 The Brick Rebellion, a 3D world with a room baked in Blender and a camera the player may turn, because the owner wants the most beautiful world first. New order on the first page: bricks, cosmos, rail, magic, breakfast, paper, ink.

## Build order
1. Worlds, arrival table, solo opponents, story chapters, film and poster (done, branch `cinematic`).
2. Deploy of the online server: the user's step.
3. Installable web app, then the mobile app.

## Next, small
Ending card on 360 px phones still covers part of the board; table on large screens can fall below 40 fps on weak graphics; sound and a real phone were never tested by the builders.

## Later
Accounts, history, ratings, matchmaking, puzzles, chat, spectators, store apps.
