# The Event Horizon (`cosmos`)

A board as a sheet of a star atlas, laid over a real sky. At one edge a black hole. Only what the code does not say at once.

## Look
- Ink blue, warm white, dust brown. Ember `#e08a50` means one thing: heat near the hole, and danger to a king (check). Never decoration.
- The hole is computed, not painted: `hole.ts` follows every pixel's ray of light round the mass (Luminet 1979) once per size; turning the disc is a table lookup. That is why the far side of the disc stands over the shadow.
- Stars near the hole are moved by the lens equation and become arcs. Clouds are bent the same way.
- Day is pale with a dark outline, Night is dark with a pale rim: both are read on both squares, and in the holes a mate leaves.
- Eight pawns are eight moons (look 1–8 by file). After three captures a piece keeps a small moon.

## Time
- The sky stands still. It turns only when something happens (`stir`), so an idle game costs nothing.
- The disc is redrawn at half the frame rate; pieces are not.

## Rules of the fall
- First blood, a queen, and a giant felled by a small one go into the hole. All others get a small fate (`fates.ts`), the same for the same game.
- Those in the hole never arrive: they stand at the rim, small, red, for the rest of the game.
- The hole grows with every capture, ever more slowly (`grow`).
- The ripple after a big fall moves the picture itself (rings of the still canvas), so it needs no second drawing.
- Mate (7 s): the camera goes close, a hole wider than the board's edge opens under the king and drags sky, lines and pieces round itself (`vortex`), half a second in which even the disc stands still, then he is the longest thread of the game. Calm: he fades, no camera. Brisk: no camera, 3 s.
- Mate removes the squares round the king for good. Pieces there float, a little askew. The square of the king keeps a new star.

## Traps
- `lost` (fallen squares) changes the still picture: call `repaint()` after it.
- The bent picture is the dearest thing here: smaller while it moves, made once in full for the held beat (`bent`). It paints discs from the outside in; clipping rings instead costs three times as much.
- In a close view the hole and planets of the sky keep their normal size of map. Sharpening them took the mate down to 10 frames a second.
- A hole that opens uses one map for all its sizes (`holeAhead`), made before anything moves.
- Marks are drawn a second time after a ripple, or the bent picture would hide them.
- Every effect goes through `paint()`: it is gone when a scene is skipped.
- `closing` hides the check ring until the piece has landed.
- Idle and patience use real time (`performance.now()`), because the loop sleeps between events.
- The home page may import `pieces`, `board`, `sky`, `hole`, `bodies`, `fates` only. Never `world.ts`.

- Home page: at the final mate an orbit closes round the dark king and a small hole opens behind him. It runs by `mateAge`, set back when the reader scrolls up.
- The story line is empty when there is nothing to tell.
- Board colours stand in `board.ts`; `home/Quarrel.tsx` has a copy.

## Secrets
figure (join the stars in order), gift (feed the hole five times), rim (touch it after somebody fell), moon (push it four times), eclipse (touch both kings), comet (70 seconds without touching anything, then touch it).
