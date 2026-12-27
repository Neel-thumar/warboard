# Plan (2026-12-27; board and battle style done; online invite games built, Cloudflare deploy is the user's step; next: computer opponent)
A chess website with standard rules and a distinctive look, cheap to run, with a mobile app later.

## Constraints
- Small server budget, no database for now, no saved game history.
- Scale up later; mobile app later, so game logic must not depend on the web UI.

## Version 1 features
- Play: vs computer (easy/medium/hard), two players on one device, friend by invite link.
- Guest play only: pick a nickname, no accounts.
- Board: drag and tap to move, legal-move dots, last move, check warning, promotion picker, flip.
- Game: clocks and time controls, resign, draw offer, rematch, undo (vs computer only).
- Endings: checkmate, stalemate, repetition, 50-move, insufficient material, timeout.
- Panel: move list, captured pieces, copy PGN.
- Online: reconnect after refresh or network drop.
- Style: move/capture/check/checkmate animations, board and piece themes, sounds.
- UX: mobile-first layout, dark mode, reduced-motion and mute, settings kept in localStorage.
- Installable as a PWA.

## Later
Accounts, history, ratings, matchmaking, puzzles, analysis, chat, spectators, store apps.

## Proposed stack
- TypeScript, React, Vite; animation with WAAPI and canvas (no Motion library).
- Rules: chess.js. Board: own component (full control over animation).
- Computer: stockfish.js lite in a Web Worker, so bot games cost no server CPU.
- Online: Cloudflare Workers + one Durable Object per game room, WebSockets.
- Layout: `packages/core` (rules, clock, protocol, no DOM), `apps/web`, `apps/server`.

## Rules
- Server validates every online move and owns the clock.
- Animate only transform/opacity; load the engine only when a bot game starts.

## Build order
1. Board and two players on one device.
2. Style, animations, sounds.
3. Computer opponent.
4. Online rooms.
5. PWA, polish, deploy.

## Open questions
- Will it be commercial or closed source? Stockfish is GPL-3.0; check before launch and app stores.
