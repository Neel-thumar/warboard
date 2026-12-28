# The Brick Rebellion (`bricks`)

A child has been called to dinner. On the bedroom floor, in low sun, two armies built from the same bricks go on without them. 3D. Only what the code does not say at once.

## Look
- Our own bricks. Never the name, the logo or the yellow figures of any toy maker; nothing is printed on the knobs.
- White is the Booklet (built by the instructions), Black is the Leftovers (built from what was in the box).
- Pieces are lists of bricks in `parts.ts` (units: studs and plates). The 3D world, the interface, the booklet and the first page all build from that list, so a change there changes all four.
- The rook is laid like a wall, knobs run round the base plates: without that the round pieces look turned, not built.
- One sun, from behind on the left. Nothing else is worked out at run time: the light of the room is baked.

## The room is baked
- `tools/bricks/room.py` models and lights the bedroom in Blender 5.3 (free, not part of the project; portable copy in `~/.cache/warboard-blender`), bakes it, `tools/bricks/slim.mjs` thins the meshes, and then `tools/bricks/pack.py` writes `worlds/bricks/room/*`. About 40 minutes on the owner's laptop.
- Light and colour are baked apart: only the light is denoised, so the grain of the wood stays. A new colour of the floor needs no new light.
- `SUN` and the sun's colour and strength stand in `room.py` and in `place.ts`. They must be the same, or the shadows of bricks and furniture disagree.
- The floor is baked with and without sun. `shade.webp` is the part that is left without it; the shadow of a brick takes away exactly the sun (`floor` in `place.ts`).
- `WHITE` in `pack.py` and `place.ts`: the brightest light the pictures can hold.

## How things move
- A piece is a stack held together only by its knobs. In every movement the upper bricks come later than the lower ones, and joints open and click shut (`travel`, `click` in `acts.ts`). Each kind has its own `STYLE`.
- A captured piece breaks into its own bricks. Where each comes to lie is decided first (`heap.ts`, the same for the same game), then `toss` throws it exactly there in three arcs. So skipping, reloading and walking back always show the same pile.
- `lay.ts` finds the places: a brick lies on the floor or flat on another one, never inside one. `yard.ts` shares out the floor (heaps, columns, tower, box, snail); a new toy needs its own part there. `heap.test.ts` checks both.
- One base plate of each captured piece goes on a column: one plate per piece taken.
- On tall screens the piles lie behind the board, on wide ones beside it.
- Standing pieces are drawn as one mesh per kind; only an `open` actor is drawn brick by brick. Always `close()` it, or it stays expensive.

## Looking around
- Drag anywhere that is not your own piece to turn, wheel or two fingers to come nearer. The view stays until the player resets it (button `view`) and never moves by itself.
- `safe` in `world.ts` keeps the eye out of the bed, the desk and the walls. It knows the furniture by numbers from `room.py`.
- `shift` in the framing moves the lens, not the camera, to the middle of the free area. Without it the board leans beside the panel and slides behind it when turned.
- While turned, captures do not move the camera.
- `Stage` tells the game when the view has come to rest (`onTurn`), because arrows and premove squares lie on top of the picture.

## Traps
- The world sleeps between the snail's walks and may be woken early by a mouse. Count the time that really passed (`since` in `world.ts`), never the planned sleep: that made the snail shake.
- `index.ts` waits for the room files (top-level await), so that nobody sees the board without its floor. If they fail, the game goes on without the room.
- The dark spot under a piece is painted into one small picture each frame (`touch` in `place.ts`), not baked.
- Quality 0 (set when frames are slow) means a smaller shadow map and, on large screens, a coarser picture. Full HD on the owner's laptop needs it for 60 frames a second.

## Secrets
tidy (tip the box, then touch it again), seven (a seventh brick on the small tower), step (turn the booklet to its last page), snail, bear (it sits by the bed; turn the view), column (spin one column three times).
