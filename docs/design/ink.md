# ink: The Unfinished Scroll
One brush, water. Emptiness is the main material; every mark comes from the game. One red: check and the seal.
## How it is made
- Strokes are ribbons in WebGL2 (`shaders.ts`); hairs, dry gaps, pooled rims and bleeding are made there, so it is sharp at any size.
- Layers hold ink density, not colour: dry ink (repainted when anything ages or the camera moves) and living ink (every frame).
- The board has its own channel in the dry layer: stains are capped there and can never drown the grid. Keep it so.
- Stains, hills and moons are closed functions of age, and an act's `marks()` is separate from its `play()`. That is why skip, refresh and a full scene end in the same picture. A new act must keep that split.
- The range is one `Land` across the scroll, always painted first and never dried; `shape[3]` is where the line stops.
- The poster is the same painter with `Layout.plain`: the board lies back, the land gets the room.

## Who moves how
- A figure drains into separate hairs (`flight` in `figures.ts`) that run along its own spine, over the paper and into the spine of the next pose (`way.ts`). Never draw a closed outline in flight: it becomes an object.
- It is painted again gesture first (neck, back, hem), then masses. Pale is bare paper between broken hairlines.
- Walker soft push, horse dry leap, pilgrim one whipped line, wall flat brush, dancer an S, old man short and full.

## Captures (two each, in turn; `acts.ts`)
- Walker: a carried drop / the scarf unravels. Horse: splash / four hooves. Pilgrim: cut in two / ripples in a reflection. Wall: sweep / walled in. Dancer: a turn / a fan. Old man: crossed out / a bow that leaves a ghost. En passant: only wind.
- 120 ms of nothing between contact and water. First blood waits longer.
- The fallen: walkers are reeds (each fourth capture a bird), horses hills, pilgrims herons, walls crags, the first queen the moon, the second its reflection.

## Endings (`finale.ts`)
- The fallen or leaving king flies as the stroke that completes the range. Red seal for mate and resignation, pressed without ink for draw and time.
- `end()` may come during the last `play()`: it waits in `waiting`. A loaded game only gets `show()`, so mate and rule draws are read from the last beat.

## Traps
- `exp(-d/x)` with negative d gives black patches; clamp d. Dimmed pale figures must keep their reserve or they look like the other side.
