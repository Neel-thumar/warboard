# The Breakfast War: how it is played
One idea: they are objects, and they know it. Nothing has a face. China and iron never bend (squash stays under 10 %; only the sneeze swells);
character comes from tilt, weight, loose parts (egg, lid, crank, slices) and timing. Never add eyes or mouths. Only the cat has eyes.

## Rules
- After changing `models.ts` or `geo.ts`, run `bake.ts` again (command at its top); otherwise the site keeps showing the old `models.bin`.
  The site never sculpts: doing it at load took seconds. `measure.ts` holds the pivots that both sides need.
- A scene only flies things *to* what `traceOf(past, i)` says will remain. `skip()` and a reload show exactly that.
- Read `f.w` after `approach()`: it brings the attacker round to the side and changes the direction of the fight.
- Colours in the bin are square roots (dark iron would band otherwise); the shaders square them.
- `busy()` ends with the deed (`act.until`), while wobbling and sweeping go on; the next move cuts that short. So a scene must return the
  time when its deed is done, and everything later must be harmless to skip.
- The room is photographed and blurred once per view. After moving anything in it call `place.touched()`, or nothing changes.
- A fight must leave `acts.duel` (where the two stand): the first queen's fall and the film aim the camera with it.
- `caption()` replays the film from its first picture so no line is said twice. Any line that claims something about the board (who is left, a first check, a
  teapot) must return null when it is not so. The China lives in the cupboard, the Iron on the shelf. Every win names the winner in its title.

## Who moves how
- **Egg** (pawn): hops with its cup; the egg leaves the cup and lands late. **Creamer** (knight): rears, one bound; its milk arrives after it.
- **Shaker** (bishop): glides on the slant with one turn. **Toaster** (rook): cannot hop, lurches and folds the cloth up in front.
- **Teapot** (queen): sails and settles, only the lid betrays her. **Pepper mill** (king): one crank click, one shuffle.

## Scenes
- Arrival: moonlight, a brawl; somebody pulls the lamp cord; everybody is crockery. One egg (e2) is late.
- Captures, two ways each (`variantOf`, never the same twice running for one kind of piece):
  egg taps egg, once or three times; egg headbutts others, or bowls them over without its cup. Creamer stamps, or empties itself.
  Shaker: a sneeze, or its cap comes off and buries them. Toaster: shoots a slice, or bulldozes. Teapot pours, or boils over. Mill grinds, or hits with the handle.
- Promotion (`hatch.ts`): a knock from inside, cracks, steam, the piece stands up in its own shell. The knight falls over; the rook toasts its shell.
- Small ones (`moments.ts`): castling, check, double check, first blood, the fallen teapot's silence, jam for the third capture, a king alone.
- Endings (`finale.ts`): mate: the cat pushes the king off the table while looking at us. Resignation: a tea towel.
  Time: the king runs down. Draw: both kings share a plate of toast at sunrise.
- The cat comes nearer as the table empties (`Cat.at`); the window goes from night to dawn with it (26 left = night, 8 left = day).

## Why
- 2026-12 Models are baked in three levels (near, play, shade), because shadows of the full ones cost half the triangles.
- 2026-12 In motion the shadow map is drawn every other frame, because it is half the work and nobody sees one late frame.
- 2026-12 On wide screens the room is lowered, because the window and the cat were cut off above.
- 2026-12 On a phone the opponent's words replace the row of taken pieces, because two lines of both made the shelf jump; the row for them keeps its height.
- 2026-12 No fixed angle for close-ups: `camera.ts` tries many and takes the one where nobody covers the actors. Every fixed one was blocked in some game.
- 2026-12 Dried stains are a rim with a pale middle, egg white is not kept at all: filled patches looked like creatures or pieces.
- 2026-12 The phone's action rows keep the height of two, because "Take back" appears after the first move and the board jumped.
