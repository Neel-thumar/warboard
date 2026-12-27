# `paper`: The Paper Crown
Three inks (petrol, madder, straw) on cream card. Morning = pale card, round shears, scallops, suns. Evening = petrol card, straight shears, teeth, moons.

## How each actor moves, and why
- Pawn: a child's puppet on a stick. Crouch, hop, plop; the oversized head arrives last. Two squares = two hops. Four haircuts a house, by file.
- Knight: a rocking horse. Turns over if the road goes left, rears, one great leap, rocks to rest. It has no legs to walk on, only manners.
- Rook: a real folded box. Tips from boot to boot, neighbours jolt at every step, sinks once into its folds. Weight is what others feel.
- Bishop: drawn along a slot, leaning into it; the staff follows late. He never lifts off the page: he is above hopping.
- Queen: one full turn, edge-on for a moment, and she is there. King: small careful steps; the crown is too small and must not fall.
- Fright is mechanical: the back of every head carries the frightened face, and the puppeteer turns it over.

## Captures now
- Knight, bishop, queen tear: leap beside, held contact, resistance, rip; the lower half notices late and is posted into its slot; the upper half joins the pile on the table (Morning's fallen left, Evening's right, from White's chair).
- Pawn, rook, king knock flat; the white glove (its shadow first) lifts the card away by the collar. A crease stays.
- Always a torn strip on the square, printed as the fallen was. Everything lasting comes from `rng(ply + id)`, in `leave` and `bury`.

## Traps
- All cards are one `BatchedMesh` (`Deck`); bend, shade and tears live in a data texture per card, also read by the shadow pass. Geometry stays in the figure's own units, or tears and joints go wrong.
- Everything is in the reader's space: flipped turns the whole root, book and lamp included. Only `spot()` knows squares.
- `book.open` drives an exact V-fold; keep the fold `angle` negative or the closed castle sticks out of the book.
- Path strings: put a space between two interpolated numbers. `--query atlas --poster` shows the whole printed sheet.

## Plan
- Captures of their own: rook presses the card into an accordion, king cuts it out with the table's scissors, queen folds it into a paper boat, bishop turns the page corner over it. Alternatives so none repeats.
- Promotion: the pawn is laid flat and unfolded, and unfolded; the last fold opens into the queen (rook unfolds as a box). Choice = four folded notes.
- Day and night: the wheel already turns with the ply; next the lamp warms and cools with it and the Evening windows light up.
- Ending: the loser's king is folded down, the crown is lowered on its string, does not fit, is torn in two and shared; glove closes the book with the scraps between the pages. Draw: the wheel stops at the horizon.
- Words are printed into the near margin; pull strips, clouds, wheel, scissors and crown answer touch.
