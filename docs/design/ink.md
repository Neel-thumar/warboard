# ink: The Unfinished Scroll
One brush, water. Emptiness is the main material; every mark comes from the game.
## How it is made
- `shaders.ts`: strokes are ribbons in WebGL2. The shader makes hairs, dry gaps, pooled rims and bleeding, so it is sharp at any size.
- Layers hold ink density, not colour: dry ink (painted once) and living ink (every frame). Paper and light come last.
- The board has its own channel in the dry layer: stains are capped there and can never drown the grid. Keep it so.
- Stains, hills and moons are closed functions of age. That is why skip, refresh and a full scene end in the same picture.
- Black: a full brush. Pale: water in the belly, ink at the edges, so one stroke leaves bare paper inside a dark contour.

## Who moves how (the figure becomes the hairs of one stroke, then gathers)
- Walker (pawn): a short, soft push, always leaning forward; the scarf is late.
- Horse: gathers low, leaps in an arc and lands from above; dry, because it is fast.
- Pilgrim (bishop): one thin line, whipped; no weight, all direction.
- Wall (rook): the widest flat brush, blunt at both ends, slow to start; leaves a dry band and the neighbours shake.
- Dancer (queen): a long S that crosses her own line once.
- Old man (king): short, full, unhurried.
- Captures: breath in, stroke, contact, 120 ms of nothing, then water. Horse: a splash from above. Wall and dancer: the fallen is swept on as a smear.

## How the landscape grows
- Every move: a faint trace of its path. Every capture: a stain on the square, drops in the direction of the blow.
- The fallen go to the margins: walkers are reeds (each fourth capture a small bird), horses long hills, pilgrims herons, walls crags.
- The first queen is the moon, left bare in the cloud; the second is its light on the water below.
- File and turn decide the place, the side decides how dark. A phone has far land above and water below; a desktop has both on each side.

## Plan
1. Own captures for walker, pilgrim, dancer and old man (now one shared scene); rain for checks, mist for a long hush, a worn path for a veteran.
2. End: the last stroke, the seal, the scroll rolls up. A poster composed for its format. Film camera (`shot`).
3. Narration as short poems; interface as notes in the margin; promotion painted on a loose sheet.
4. Sound: brush on paper, water, silence. Four secrets, one of them patient (a drop that dries into something).
