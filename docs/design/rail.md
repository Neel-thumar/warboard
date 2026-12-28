# The Last Train (world `rail`)
A printed railway map of the 1930s in a station late in the evening; the board is part of it. The White Line and the Night Line run one network, and every move of the game is a line on it. Code: `apps/web/src/worlds/rail`, first page: `home/skins/rail.ts`.
## The idea
- The network is the memory of the game: a move lays its line, its train carries the piece, the line stays. At mate the station turns its lights down, the last train leaves with red lamps, the lamps of the pieces go out one by one, the clock stops. Then the map is printed in full, and that is the poster ("Keep the picture").
- A taken piece is a closed station: its sign is unscrewed, boarded up, driven off, folded, papered over. A pale ghost and the sign for "closed" stay.
- The interface is a departure board: only a new move flips the letters, never the clock.
- Palette: cream paper, navy ink, brick red (the accent), ochre, bottle green, slate blue. No gradients, no glow. Each kind of piece has its line colour (`LINE` in `pieces.ts`).
## Rules
- `pieces.ts`, `net.ts`, `map.ts` and `things.ts` are light and shared with the first page. Never import `world.ts`, `yard.ts` or a sound from them.
- `net.ts` is pure: lanes depend only on earlier moves, so refresh, review, poster and first page agree. White lines are open in the middle, Night lines solid: the companies must differ without colour.
- `strength()` lets old lines withdraw into the paper. Raise it and the board at move 40 can no longer be read.
- The bishop is tall and pointed with one cut, the pawn small and round. They were once alike in outline and got confused at 40 px.
- The slit of the bishop is a signal arm, the pawn carries a lantern, the rook has windows: `drawLamp` must follow every change of these shapes.
- Lines pass under the squares one may go to; those marks are painted whoever is to move (hint, planned move).
- Type on the map is at least 11 px: the key drops entries (`legend.rows`) when there is no room, and below a cell of 50 px a square has one large "closed" sign instead of up to four.
- Navy signs vanish on the navy panel: taken pieces lie on a strip of ticket paper.
- An announcement for a secret is made once (`Yard.find`); the small train comes by all evening.
- The announcer is dry and fond of everybody. No hint about who stands better.
## Traps
- The board is on `ground`, everything moving on `stage`, which is transparent between the pieces. `multiply` there is a solid coat of paint: `paintNight` shades what is drawn and what lies beneath in two passes.
- The app freezes the first moment of `arrive()` behind the setup sheet: nothing of the arrival may show in its first 40 ms.
- The runner sleeps between two things that happen; `Yard.live` counts the sleep itself, or the clock would lose time.
- `castle` must know whether the king was dropped by hand (`byHand`), else he drives twice.
- The first page calls `life` before `rim`: the train on the border uses the time stored there.
- `acts`, `captures`, `finale` and `world` import each other; use only functions across them, no values at load time.
## Secrets
A minute without a touch: a train is on time. The pigeon reaches her train if nobody hurries her. Five holes in the ticket. The points send the small train into the siding. The iron horse eats a bucket of coal. Three turns cure the compass of north.
## Open
- Trains that run along several lines after the game, and a second map (another town) are ideas, not started.
