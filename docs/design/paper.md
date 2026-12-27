# The Paper Crown (world `paper`)
A pop-up book on a dark table, moved by its maker's glove. Everything is a cut card; nobody bleeds, everybody can be mended. Code: `apps/web/src/worlds/paper`.
## The idea
- Two houses want one crown. At mate it is tried on and is too small for a king; it was cut for a child, so the nearest pawn gets it. No pawn left: it is torn in two.
- Every head has a frightened print on its back. Fear is turning the head round. Promotion is unfolding: red lining, then who it was all along.
- Palette: cream, straw, madder (the one accent), petrol, sage. Flat inks, white cut margin, one lamp from the left.
## Rules
- All cards are one `BatchedMesh` and one atlas (`Deck`), decals a second one (`prints`). A new prop is a card in `cutProps`, never a new mesh.
- Scenes work in the reader's space; only `PaperWorld.spot()` and `real()` know that the board can be turned.
- Traces come from `past` beats (`Memory`), never from a scene. `stand()` sets the full truth after every scene; that is why skip equals show.
- `manner()` alternates two ideas per piece type over the whole game. A new idea needs a mark, a scene, a bed (`memory.ts`) and lines in `voice.ts`.
- The voice uses each template once per game, seeded by all moves so far; captions are chosen for the whole film at once. Never write "later" about somebody without checking `fell`.
- Pieces must read as normal chess pieces at phone size: only king and queen wear a crown, only the bishop a mitre (one point, one slit), all pawns share one round head and differ inside it. The crown on a pawn exists only after mate.
- `arrive()` starts on the closed book, whole inside the free insets (`front()`), in calm too: the app shows that moment, frozen, behind the setup sheet.
## The cover (the table shows the same book: change both or neither)
- Board 6.26 wide x 12.56 high (1 : 2), 0.98 thick; cloth `#6e2a22`, printed cover `#7d2f26` with fine dark weave. Drawn on 640 x 1280.
- Two straw frames (`STRAW` in `ink.ts`), 34 and 50 in from the edge. Cream oval window, radius 196 at (320, 470), straw rim, straw crown with three madder balls.
- "The Paper / Crown" 102 px at y 800 / 900, "a quarrel in two houses" 42 px at y 990, cream, `--font-title` regular.
## Traps
- Inside a scene, a figure made in `s.call()` does not exist while the scene is written: use a tween that reads it, never `go()`.
- Only the regular face is loaded before `create()`: no bold or italic on the book.
- `warm()` orders the shader programs before the cards are cut, and sheets are drawn with `willReadFrequently`; without either the first frame stalls for half a second.
- Do not trace outlines below about 1.15 pixels per unit: long cards (castle) get bridges of paper between their towers.
- `deal()` throws on unknown cards. The V-fold angle must stay negative. Adjacent interpolated numbers in SVG paths need a space.
- Bending is in the shader (`folded()`), so hit tests and shadows follow only through the patched depth material.
- Idle fidgets start on their own; compare pictures right after `skip()` with small steps only.
## Secrets
Scissors cut a cloud's strings (it stays cut); a mouse pulls the strips; the size inside the crown; a day in one turn of the wheel; eight trees, eight notes; Margin the cat, after a minute of patience.
