# Small Wars: the production bible

Chess where the game is a film. The rules are standard; everything else is ours. "Small Wars" is the visible
name (working title); packages, storage keys and the deployed Worker keep the name `warboard`.

## The idea

You arrive at a good chessboard, ready to play (`docs/design/classic.md`). As you scroll, the same board turns into
a breakfast cloth, a pop-up book, a railway map, a spell book, a scroll and a sky (`docs/design/home.md`). Each holds the same old quarrel, told by a completely different production.

One storyteller, three voices. The storyteller has watched this game, knows every actor by name, remembers who
did what, and mostly keeps quiet.

## The rule of three questions (every scene must pass)

1. **Who is doing this?** A toaster and an egg may never move alike. If you swap two pieces' animations and
   nobody notices, both are wrong.
2. **What did it cost?** Anticipation, contact, consequence, recovery. Contact has a held beat. Consequence
   includes the others: neighbours flinch, a friend turns to the empty square.
3. **What stays?** Every capture leaves something on the board until the end (a stain, a torn scrap, a wash).
   Move 40 looks nothing like move 1. The same game always leaves the same marks (`rng(seed)`), so refresh and
   review rebuild them.

## Worlds

A black-and-white screenshot without text must show which world it is. Worlds share no animation, no layout of
the interface, no typeface and no sound.

### `bricks`: The Brick Rebellion
Two armies of toy bricks on a bedroom floor in the last sun, 3D, first after the plain board. Whoever is taken comes apart
and lies beside the board for the rest of the game. The one world in which the player may turn the camera. See `bricks.md`.

### Top view (3D worlds)
The plain board of `bricks`, `breakfast` and `paper` is their first page board, playable: `stage/TopView.tsx` paints the skin from `home/skins`, `Board.tsx` keeps touches and keys. Flat worlds keep the plain board. It also stands in when there is no WebGL.

### `breakfast`: The Breakfast War
05:40. A sleeping kitchen. Every morning before the house wakes, the China cupboard and the Iron shelf fight for
the right to serve breakfast. Real 3D objects, near and touchable, on a chequered tablecloth. Tone: dry comedy
played completely straight, like a war documentary about crockery.
- Pawns are eggs in egg cups (small, brave, wobbling). Rooks are toasters: tonnes, and they fire toast. Knights are
  horse-shaped creamers that gallop and spill. Bishops are tall shakers with a slanted slot; victims sneeze.
  Queens are teapots, always near boiling. Kings are old hand-cranked pepper mills, careful and creaky.
- White: china with one blue pattern. Black: dark enamel and cast iron with worn copper edges.
- Light tells the time: blue night at move 1, sunrise as pieces leave, full gold morning by the endgame.
- Yolk, crumbs, milk rings and shards stay on the cloth. The unforgettable moment: a pawn that arrives **hatches**.
- The cat lives behind the table. A paw, a tail, two ears; it decides how a mate ends.

### `paper`: The Paper Crown
A pop-up book opened under one theatre lamp. Everything is card, folded and cut: visible thickness, creases, hinges,
tabs, sticks and strings. Two royal houses quarrel over a paper crown that was cut too small for both. Tone: a
fairy tale read aloud; tender, a little tragic.
- Actors are flat cut-outs standing on the page, jointed with paper fasteners, casting large real shadows. They
  move as puppets do: hopping on a stick, sliding in a slot, unfolding, being turned over.
- Captures are paper things: fold, tear along a line, crumple, be cut out, blown over by breath. Gloved stagehands
  carry away the fallen.
- The set is part of the story: castles pop up, tabs can be pulled, day and moon are discs on strings.
- Promotion: the pawn is unfolded, and unfolded, and was a queen all along. The end: the book closes (or a page
  turns), and what remains between the pages is this game.

### `ink`: The Unfinished Scroll
Paper, water, one brush, one red seal. An old painter could not finish a scroll of two armies in the mist, so you
do. Almost no colour, much emptiness, and silence. Tone: few words, like short poems.
- Pieces are painted creatures and figures in few strokes, drawn stroke by stroke, never outlines filled in. One side
  is full black ink; the other is pale, left white by dark contour and wash. Unmistakable at a glance.
- A move is a brush stroke: the figure dissolves into its stroke and gathers again. Weight comes from stroke
  speed, dryness and pressure.
- A capture is water: ink blooms, runs, bleeds into the fibres. The trace stays and becomes landscape: mountains,
  reeds, birds, rain. The finished game is a painting you keep, different every time.
- The red seal is the only strong colour. It is used for check, and once at the end.

## Pieces are always readable
- The owner's rule (2026-12-27): pieces stay recognisable as normal chess pieces; style them lightly, never drastically.
  The three existing sets stay (a full redesign was declined as too much change); any further change moves towards the
  classic shapes (horse head, crown, cross, mitre, battlements), never away. New worlds start from the classic set.
- After a scene, type, side and square are clear at a glance on a 390 px wide phone: side by strong light/dark
  difference (not hue), type by silhouette. Kings and queens must never be confused, nor bishops and pawns.
- Marks: last move, selected, legal targets, capture targets (another shape, not only colour), check, focus. Each
  world makes them from its own material.
- One tap shows the tactical view: a plain, sharp 2D board. It is also the fallback without WebGL.

## Time
| Pace | When | Quiet move | Capture | Big moments |
|---|---|---|---|---|
| full | no clock | 450-900 ms | 1.2-2.6 s | first blood, queen, promotion up to 5 s; mate up to 9 s |
| brisk | clock running, or fast play | under 300 ms | under 650 ms | under 900 ms; mate up to 4 s |
| instant | catching up, off | 0-120 ms | 0-120 ms | same |
| film | replay | as full, camera close | as full | slower is allowed |

The move counts at once. Any press ends the scene in the same frame and still works as input. Most moves need a
small, exact touch and no camera at all. The camera is for first blood, a fallen queen, promotion, the end.
It always returns to the same steady view.

## Comfort
- `calm` (setting or reduced motion): no camera travel, shake or flying things; slow dissolves, light, small gestures.
  It must be beautiful on its own.
- Never more than 3 flashes a second, no full-screen flash. Sound only after the first touch; mute always one tap away.
- Idle life: one small thing every 5-12 s somewhere, never a loop on every piece. It must not draw the eye from thinking.

## Look
- One strong accent per world, small. No large saturated areas, no glow as decoration, no gold on black, no purple
  gradients, no glass cards, no particles in place of an idea.
- Everything sharp at pixel ratio 1 and 2, during and after movement.
- Faces and poses are alert and full of character. Never tired, blank or panicked by accident.

## Touch
Every visible thing answers a touch in its own way, quickly, and some touches leave a mark that stays for the game.
Each world hides at least four things to find, one of which needs patience. A touch for scenery never swallows a move.

## Around the game
- **Opponents** are characters with a face, a mood and a style of play. They react to what happened, never to what is
  good or bad, and never tell who is winning.
- **After a game**: the result and a **game review** (evaluation bar and graph, a mark on every move, best-move arrow).
  No film, no ending scene, no closing story (owner's decision 2026-12-28: unnecessary).
- **Sound**: only a move, a capture, a check and a clock running low; no music, no world's own sounds (owner's decision 2026-12-28).
- **Story**: chapters through the worlds, each a real position with a reason to fight.
- **Online**: two players by link, with a few silent gestures. One player's scene never delays the other.
