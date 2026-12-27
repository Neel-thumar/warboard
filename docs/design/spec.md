# Design spec: battle chess, two players on one device
Implements `docs/design/psychology.md` (the "PSY" doc). Where the two differ, PSY's [M] rules win. Working title: **Warboard**.

## 0. Scope
**Build now:** new look, 3 SVG armies, 4 battlefields, animation and particles, synth audio, match setup, clocks, move list with review, fallen trays, chronicle, resign/draw, recap, settings, accessibility, resume after refresh, battle scars, veterans, rare feats.
**Later:** online, bot, takeback, battle honours, haptics, ambient music, Classic flat piece set, bespoke rare-feat animations, more armies, PWA.
Traditional rules only. Nothing cosmetic affects play or is locked.

## 1. Visual identity
- A war table at dusk: carved stone and metal frame, heraldic banners, firelit margins. Rich around the board, calm on it.
- Tokens: `--bg`, `--panel`, `--panel-edge`, `--gold #d9a441`, `--text #f1eadb`, `--muted #a89f8e`, `--danger #d65a4a`, `--focus #5ab0ff`.
- Type: system serif for headings and banners (`Georgia, "Iowan Old Style", serif`, small caps, letter-spaced); system sans for UI; `tabular-nums` for clocks. No web fonts.
- Frame: 2% board width, CSS gradients only, four corner bosses (inline SVG), coordinates engraved in the frame, not on squares.

### Layout
- **Desktop (>= 900px wide):** centred board (`min(100dvh - 190px, 100vw - 420px, 760px)`). Player plate above and below. Right column 320px: tabs *Chronicle* / *Moves*, review arrows, action bar (Draw, Resign, Flip, New battle). Header: title, mute, settings.
- **Phone portrait:** header 44px; far player's plate; board at full width (8px gutter); near plate; one-line latest chronicle entry (tap opens a bottom sheet with both tabs); action bar, 44px+ targets. No page scroll at 360x640.
- **Phone landscape:** board left at full height; plates and actions stacked right.
- **Player plate:** banner with sigil, name, fallen tray (enemy pieces taken, grouped, 22px), material `+3` (neutral fact), clock. Side to move gets a lit gold edge and the word "to move".
- **Banner strip:** event banners replace only the name/sigil area of the plate on the side opposite the destination square. They never cover the board, a clock, the turn marker or the fallen tray. One line, no layout shift, `pointer-events: none`, max 900ms. In tabletop mode both plates show it, each facing its player.

## 2. Armies (pieces)
Side decides body metal (light or dark), so contrast is guaranteed. The player chooses **army** (ornament), **banner colour** and **sigil**.

### Construction
- `viewBox="0 0 100 100"`; feet on y=92; heights: pawn 62, rook 70, knight 76, bishop 80, queen 84, king 88.
- Layers, back to front: (1) contact shadow ellipse (black, 35%); (2) plinth: two stacked bevelled ellipses/bands; (3) body with a 3-stop left-to-right gradient (lit from upper left); (4) shade shape on the right third (black 22%); (5) rim highlight path (white 55%, 1.5u); (6) army ornament, **clipped inside the outline**; (7) banner-colour accent (collar band, plume or gem); (8) outline 3u.
- Silhouettes stay classic and are shared by all armies: pawn = round head, collar, flared skirt; rook = three merlons, stone courses, arrow slit; knight = horse head facing inward, layered mane, eye, bridle; bishop = mitre with slash and finial orb; queen = five-point coronet with orbs, waisted gown; king = cross, banded crown, broad mantle.
- Gradients live once in `<ArmyDefs>`: a zero-size SVG (not `display:none`, which breaks gradient refs) with ids per side (`w-body`, `b-body`, `w-accent`, `b-accent`). CSS variables inside defs resolve at the defs element, so banner colours are set per id, not inherited by the piece.
- No SVG filters. Each piece has at most about 15 nodes.

### Sides
- Light: body `#fffaec -> #f4ead2 -> #b9a67f`, outline `#17110d`.
- Dark: body `#5a5762 -> #2b2a30 -> #121116`, outline `#e6dcc4` (rim is what gives contrast on dark squares; never remove it).

### Armies (each a `{ornament per piece, particle shard colour, voice}` record)
| id | Name | Ornament | Voice (sound) |
|---|---|---|---|
| `crown` | Crown Guard | gold filigree bands, gems, plumed knight | bright brass, metal clink |
| `iron` | Iron Legion | rivets, plate seams, visor slits, spiked rook | low anvil, dull clang |
| `jade` | Jade Dynasty | curved roof-like crowns, scale pattern, tassels | wood block, gong |

Banner colours (6): crimson, azure, emerald, violet, amber, ivory-grey. Sigils (6, original paths): sun, tower, wolf head, oak leaf, crescent, star. Both players may pick the same army; the second player's picker disables the first's banner colour.

## 3. Battlefields
"Surprise me" (default) draws a different mood from the previous game; the player can pin one.

| id | light / dark square | backdrop | ambient particles (margins only) |
|---|---|---|---|
| `dawn` | `#e8d9b8` / `#8a6f52` | peach to indigo, distant ridge silhouette | slow dust motes |
| `storm` | `#c5ced6` / `#566676` | slate cloud gradients | thin rain streaks |
| `ember` | `#d9c3a5` / `#8b5b4c` | charred red-black, low glow | rising embers |
| `frost` | `#dfe9ee` / `#5f7f92` | deep teal night, pines | snow |

- Backdrops are CSS gradients plus one inline SVG skyline. Squares get a faint static texture (CSS gradient, under 6% alpha).
- **Escalation** from non-pawn material left (both sides, start 62): stage 0 `> 40`, stage 1 `> 20`, stage 2 otherwise. Stage raises particle rate (6, 10, 14 live), warms a vignette over 2s, and deepens the drone if enabled.
- A unit test checks every theme: on each square colour, each side's body mid-tone **or** outline has >= 3:1 contrast. (Outline alone would fail: the dark side's pale rim on a light square.)
- Markers (static, all levels): last move = gold inset frame both squares; selected = gold fill; target = dot; capture = four corner brackets; check = red inset ring with slow glow (the only idle loop; static under reduced motion).
- **Battle scars** (Epic): each capture leaves a faint crack or scorch on its square (the victim's square for en passant), so every game builds its own battlefield. 3 SVG path shapes, rotation seeded by ply, alpha <= 0.15, under markers and pieces, no animation after impact, at most one per square (newest wins). Derived from the events, so review and resume show them for free.
- **Veterans:** a piece that has captured wears 1-3 tiny gold pips on its plinth. Decoration only; never enlarge or power up the piece.

## 4. Animation
### Event description (`packages/core/src/events.ts`, pure)
```ts
type PieceState = Piece & { id: string };            // id = color+type+start square; survives promotion
type MoveEvent = {
  ply: number; san: string; color: Color; piece: PieceSymbol; id: string;
  from: Square; to: Square;
  capture?: { id: string; type: PieceSymbol; square: Square; enPassant: boolean };
  castle?: { side: 'k' | 'q'; rookId: string; from: Square; to: Square };
  promotion?: PromotionPiece;
  check?: { king: Square; from: Square[] };          // chess.attackers(); length 2 = double check
  end?: Status;                                      // set when not 'playing'
  firsts: ('firstBlood' | 'firstQueenFall' | 'lastStand')[];
  feats: ('underpromotion' | 'kingCaptures' | 'pawnMate' | 'knightMate' | 'castleMate' | 'smotheredMate')[];
  tier: 0 | 1 | 2 | 3 | 4;
};
getTimeline(state): { events: MoveEvent[]; pieces: PieceState[][] } // pieces[n] = position after n plies
```
Tiers: T0 quiet; T1 capture; T2 capture of q/r, check, castle; T3 promotion, first blood, any feat; T4 mate, draw, resign, timeout. Take the highest that applies.

### Decoupling
1. A move updates `GameState` at once. The piece layer renders final positions immediately; rules never wait for animation.
2. The *director* receives the new event, plays offsets *from the old square back to the final one* (FLIP), and owns a temporary "doomed" copy of any captured piece until impact.
3. Any `pointerdown`/key press calls `director.finishAll()` (`animation.finish()`, clear timers and particles, within one frame), then the input is handled normally. Two exceptions, where the press is consumed: skipping the mate/result animation (result buttons also ignore input for 400ms), and a press while an auto-flip is pending (it finishes effects and flips, so nobody taps a square that just moved).
4. Review, resume and undo of the view render snapshots with no effects.

### Piece layer
Absolute layer over the square grid, `pointer-events: none`, keyed by piece id. Three nested nodes: `.slot` (12.5% box, `translate(col*100%, row*100%)`), `.motion` (director's WAAPI target), `.art` (SVG). Squares stay real buttons beneath with the current aria labels. Drag moves the real `.motion` node; a dropped piece skips travel and plays only the impact.

### Travel by moving piece (two variants each, picked by shuffle bag; transform/opacity only)
| Piece | ms | Variant A / Variant B |
|---|---|---|
| pawn | 200 | two quick steps / short hop, squash on landing |
| knight | 260 | high arc with tilt / low leap with twist |
| bishop | 220 | smooth glide with lean / glide with fading afterimage |
| rook | 230 | heavy ease-in, slam, dust / grind with side dust, slam |
| queen | 240 | sweeping glide, light trail / short vanish-streak-arrive |
| king | 260 | slow measured step / step with mantle sway (tiny scale) |

Jitter: duration +/-10%, tilt +/-4deg, particle angle. Never the end position.

### Capture
Anticipation 70ms (pull back 8%), travel, hit-stop 60ms (both frozen, attacker at 1.12), impact, settle 150ms. Effects gone by 600ms (T1) or 800ms (T2). Victim style from a bag of three, biased 2:1 by attacker (pawn/king: slash; rook/knight: shockwave; bishop/queen: shatter):
- **slash:** bright arc across the square; victim splits into two `clip-path` halves that slide and fade.
- **shatter:** victim fades as 14 triangle shards in its metal colour fly and fall.
- **shockwave:** ring expands to 1.6 squares; victim is knocked flat and sinks; dust.

Victim then flies (small icon, 300ms) to the captor's fallen tray.
Additions: big capture = board shake 5px/220ms and backdrop dim 150ms. Lesser takes greater = gold ring and rising tone. En passant = slash drawn through the victim's square before it disappears. 1 in 20 = an extra star-shaped spark.

### Other events
| Event | Choreography | ms |
|---|---|---|
| Game start | pieces drop in by file from the back ranks, banners unfurl; skippable | <= 1200 |
| Select | lift 6% (+shadow), legal marks fan out by distance | 100 |
| Check | line(s) on the effects canvas from checker to king, horn, king ring; "Check" banner only the first time; from the third consecutive check 250ms | 450 |
| Castle | king and rook move together, shield arc flashes over the pair | 420 |
| Promotion | light column (gradient, ramps 120ms), pawn shrinks, new piece forms with ring and rising motes; dialog shows the army's art | 700 (gone by 1200) |
| First blood / first queen / last stand | one-time banner | 900 |
| Checkmate | 300ms silence, king topples 80deg, winner's pieces rise 6% in a wave, confetti-like embers in banner colour, banner, result card | 2400, tap skips |
| Draw | both plate banners lower together, soft chord, result card | 1200 |
| Resign / timeout | loser's banner lowers (king stays upright), result card | 1200 |
| Rare feat | the event's normal effect plus a gold ring, its own fanfare and banner line ("Crowned a humble knight", "Smothered!"). Facts from the rules, never random | as base |
| Mate, by mating piece | same sequence; the final strike reuses that piece's capture style (rook shockwave, bishop shatter, others slash) and the banner names the piece | 2400 |

Banner copy: shuffle bag of 3 lines per event ("First blood", "Steel meets steel", ...), never repeated within a game, never mocking. Once a bag is used up, stay silent ("Check" excepted). Shuffle bags carry over between games, so a rematch does not replay the same opening sequence.

### Levels
`Epic` as above. `Calm`: travel variant A, small puff, no shake/shards/dim, plain-text banners, 30 particles. `Off`: 100ms glide, static markers only, no canvas.

### Particles (`canvas`)
One canvas over board plus 10% margin, DPR capped at 2; a second low-rate ambient canvas behind the board (30fps). Fixed pool of 80 (Calm 30), types `spark | shard | dust | ember | ring | line`. rAF only while something is alive; pause on `visibilitychange`; resize via `ResizeObserver`. Never more than 3 flashes per second; no full-screen flash.

## 5. Sound (WebAudio, synthesized, `apps/web/src/audio/`)
Create the context on first gesture. Chain: voices -> master gain (default 0.6) -> compressor. One shared 1s noise buffer. Attack >= 5ms. Pitch jitter +/-2 semitones; 3 variants per cue by shuffle bag; cap 6 voices.

| Cue | Recipe |
|---|---|
| select | 1.8kHz sine tick, 40ms |
| move | low-passed noise thud + sine 140Hz->70Hz; weight scales by piece |
| capture | bandpassed noise 2.5kHz 90ms + army voice (two inharmonic partials) |
| big capture | capture + sine 60Hz, 400ms |
| upset | triangle arpeggio up, 250ms |
| check / double | two detuned saws through low-pass, horn swell 500ms / two notes; 200ms from the third consecutive check |
| castle | two thuds 90ms apart + clink |
| promotion | rising major arpeggio with shimmer, 900ms |
| mate | silence, drum hits, then brass-like chord, under 3s |
| draw | soft open fifth, 1.2s |
| low time | one tick at 20s and at 10s |

## 6. Features
- **First visit:** board is immediately playable with defaults. **New battle** opens one sheet: names, army, banner, sigil, time control, battlefield, "swap colours"; previous choices prefilled; `Start` always enabled.
- **Clocks:** None (default), 1+0, 3+2, 5+0, 10+0, 15+10, custom (1-180 min, 0-60s). Start after White's first move. Pure reducer in core taking `now`; UI ticks at 4Hz (tenths under 20s). Flag fall and resignation (FIDE 6.9 and 5.1.2): a loss, unless the opponent cannot possibly checkmate, then a draw. A pure `canMate(position, color)` in core returns false only when that side has: a lone king; king + one knight while the other side has nothing but king and queens; or king + bishops all on one square colour while the other side has no pawn, no knight and no bishop on the other colour. Every other case can mate (e.g. king + knight vs king + pawn). Blocked dead positions are a known, rare gap.
- **Draw offer:** "Black, do you accept?" card. One offer per player per move; declining has no effect or fanfare.
- **Pause** (timed games): stops both clocks until Continue. **Resign:** hold button 1s (keyboard: confirm dialog).
- **Moves:** SAN pairs; tap a ply or use arrow keys to review; review is read-only with a "Return to battle" button. The clock keeps running and stays visible.
- **Chronicle:** one factual line per T1+ event plus opening line ("12. The white knight fells the black bishop on c6."). Phrase bags in web, facts from core.
- **Recap (result card):** result, captures, checks, first blood, longest quiet spell, champion ("The b1 knight took 3", omitted if no piece took 2). "View board" shows the scarred field. Buttons: Rematch (swaps colours; names and armies follow their player and the board turns so nobody changes seat), New battle, View board, Copy PGN. Card is dismissable.
- **Session score:** only when both players entered names; shown only on the result card, as plain "Asha 2 - 1 Ben" (draw = half each), keyed to the pair of names, with a reset button. No streaks, ranks, "revenge" prompts or comment on who leads.
- **Resume:** current `Match` saved on every move and on `pagehide`; on reload a running clock resumes paused with "Continue".

## 7. User choices (settings panel, live preview, `localStorage` key `warboard.v1`)
Spectacle Epic/Calm/Off; sound, volume (mute also in header); battlefield or surprise; flip after each move (default off, after effects, instant swap with 150ms fade, never mid-capture); **tabletop mode** (far side's pieces and plate rotated 180deg for players facing each other; static, overrides auto-flip; the far player's promotion dialog and draw card are rotated too); legal-move hints; battle scars; coordinates; banners on/off; army, banner, sigil, names, time control (in setup sheet). Parse stored JSON defensively and merge over defaults.

## 8. Accessibility and safety
- `prefers-reduced-motion`: default `Calm` with no shake, lunge, debris or ambient motion; explicit user choice overrides.
- `role="status"` announces move, capture, check, result in words. Effects and piece layers `aria-hidden`.
- Board is one tab stop: arrows move focus (roving tabindex), Enter selects/moves, Esc cancels. Visible focus ring above pieces.
- Controls >= 44px; panel text >= 4.5:1; colour is never the only signal (banner has sigil; check has text and horn).
- Dialogs use `<dialog>`; focus returns to the board.

## 9. Architecture
No new dependencies: WAAPI, canvas and WebAudio cover it (replaces the plan's "Motion").
```
packages/core/src/  (no DOM; reusable by server and mobile)
  game.ts        existing; keep API
  events.ts      MoveEvent, getTimeline, piece ids, material, tier
  match.ts       Match = {game, clock, timeControl, outcome?}: move/resign/draw/flag reducer
  clock.ts       pure clock maths
  choreography.ts  planCues(event, level, rng) -> Cue[] {at, kind, params}; ShuffleBag
  themes.ts      theme, army and banner colour data (hex only)
apps/web/src/
  App.tsx        layout and wiring only
  state/         useMatch.ts, settings.ts, storage.ts
  board/         Board.tsx (squares, input), PieceLayer.tsx, markers.css
  art/           ArmyDefs.tsx, Piece.tsx, armies/{crown,iron,jade}.tsx, sigils.tsx, Backdrop.tsx
  fx/            director.ts (cues -> WAAPI, particles, audio; finishAll), motions.ts, particles.ts, Banner.tsx
  audio/         engine.ts, cues.ts
  panels/        PlayerPlate, SidePanel, SetupSheet, Settings, ResultCard, PromotionDialog
  styles/        tokens.css, layout.css
```
- `choreography` is data only; mobile reuses it and writes its own renderer.
- The director is imperative (refs, not React state) so effects cause no re-renders. It must be idempotent under StrictMode: trigger by `ply` increase only.
- `getTimeline` replays the game; memoize on `GameState`.
- Tests (vitest): piece ids through castle, en passant, promotion; event tiers, feats and double check; clock and `canMate`; shuffle bag no-repeat; theme contrast.

## 10. Build order (each step leaves a working app)
1. Core: events, match, clock, tests.
2. Art: defs, three armies, themes, tokens, layout, piece layer with drag/tap/keyboard.
3. Director: travel, capture styles, particles, banners, finishAll.
4. Audio.
5. Panels: plates, moves/chronicle, setup, settings, result, persistence.
6. Polish: check PSY's review checklist, reduced motion, 360px phone, 4x CPU throttle.

If time runs short, cut in this order: `jade` army, travel variant B, ambient particles, champion line, veteran pips, bespoke phone-landscape layout (let it reflow). Scars and rare feats are cheap and matter more than any of these for replay. Do not cut fast-forward, markers or accessibility.
