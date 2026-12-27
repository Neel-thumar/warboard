# Plan
Standard chess told as short films in very different worlds, cheap to run, with a mobile app later.

## Constraints
- Small server budget: no accounts, no database, no saved game history on the server. Bot games run in the browser.
- Scale up later; mobile app later, so game logic must not depend on the web UI.
- The server validates every online move and owns the clock.
- Everything shipped is our own work or licensed for commercial use, recorded in `apps/web/public/THIRD-PARTY-LICENSES.txt`.

## Why
- 2026-12-27 Worlds instead of themes, because skins on one sticker board stayed forgettable. Rejected: the earlier board with swappable piece styles (in git history before branch `cinematic`).
- 2026-12-27 Own engine in a worker (`packages/engine`), because Stockfish is GPL-3.0 and would limit a closed or store release.
- 2026-12-27 Raw WebGL2 for ink, three.js for paper, breakfast and the table: ink needs brush strokes, not a 3D scene.

## Build order
1. Worlds, arrival table, solo opponents, story chapters, film and poster (branch `cinematic`, state in `_context/now/cinematic.md`).
2. Deploy of the online server: the user's step.
3. Installable web app, then the mobile app.

## Later
Accounts, history, ratings, matchmaking, puzzles, analysis, chat, spectators, store apps.
