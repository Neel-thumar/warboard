# Player psychology: battle board (two players, one device)

[M] = must-have, [N] = nice-to-have (only after every [M] works).

## Core principles
1. [M] Drama follows the game. Quiet moves stay quiet, so captures and mate feel big. If everything explodes, nothing does.
2. [M] Spectacle never delays play. The move commits instantly; effects are a layer on top. Any new press fast-forwards running effects (under 80 ms) and still counts as input.
3. [M] The position is always readable. After 800 ms (mate excepted) only the pieces and static markers remain.
4. [M] Celebrate facts, never judge or coach. Show only what the rules make public (capture, check, castle, promotion, mate). No fork, pin, hanging-piece, threat or "blunder" effects: they play the game for someone.
5. [M] Both players share the screen. Hype the event, never humiliate the loser: no laughing, "defeated!" taunts or gore. A beaten piece is shattered, banished or falls with honour.

## What makes each moment exciting
Anatomy of a strong hit: anticipation (short wind-up), impact (1-3 frames of hold), aftermath (debris, ring, sound tail). The hold matters more than particle count.

| Moment | Feeling | Direction |
|---|---|---|
| Pick up | "my soldier is ready" | lift 6%, shadow grows, soft tick, legal marks fan out in under 120 ms |
| Quiet move | weight, control | glide and settle by piece weight: knight leaps in an arc, rook slams flat, bishop slides light, queen leaves a brief trail, pawn steps, king is slow |
| Capture | clash | attacker lunges, hit-stop 60 ms, victim breaks apart in its army colour, joins the fallen tray |
| Big capture (queen, rook) | shock | as capture, plus small board shake, deeper sound, board dims 150 ms |
| Lesser takes greater | upset | extra gold ring and rising sound |
| Check | danger | alarm horn, one line from checker(s) to king, king square stays marked. Double check: two lines, two-note horn |
| Castle | fortify | king and rook move together, shield or gate flourish |
| Promotion | transformation | the biggest non-ending effect: light column, pawn reforges into the chosen piece |
| En passant | ambush | side slash at the victim's square, so a new player sees why the pawn vanished |
| Checkmate | climax | silence 300 ms, king topples, winner's army pulses, banner, then Rematch |
| Draw / stalemate | standoff | calm, both banners lower together. Not a failure sound |

## Against habituation
- [M] Tiers: T0 quiet, T1 capture, T2 big capture/check/castle, T3 promotion/first blood/rare feat, T4 ending. Higher tier means longer, louder, wider. Never inflate a lower tier.
- [M] Shuffle bag: 3 capture styles (slash, shatter, shockwave) and 3 sound variants; no immediate repeat. The attacker's type may bias the style.
- [M] Cheap procedural jitter every time: angle, particle spread, pitch (+/-2 semitones), timing (+/-10%). Jitter never changes where a piece ends up.
- [M] Escalation: the arena reflects the battle. As material leaves the board, ambient light, embers and drone shift in 3 stages (opening, clash, last stand). Gradual and outside the squares.
- [M] Once-per-game moments: first blood, first queen to fall, "last stand" (a side has only king and pawns). One banner each, never again that game.
- [M] Each new game draws a different battlefield mood (dawn, storm, ember, frost): background and particles only. It avoids the previous one, and the user can pin one.
- [N] Rare feats with unique effects: underpromotion, mate by pawn, knight or castling, smothered mate, double check, king takes a piece. Rarity is real (the rules decide), never a random drop.
- [N] 1 in 20 captures gets a harmless flourish (extra spark shape, different horn). Purely cosmetic.
- [N] "Battle honours": localStorage list of rare feats this device has seen. No counters to fill, streaks or locks.
- [N] End-of-game recap: captures, checks, longest quiet spell, who drew first blood. Facts only.
- [N] Army ability names or piece battle cries as text: at most once per piece type per game.
- Repetition guard [M]: the same banner text never appears twice in a game, except "Check" (small, no banner after the first). Many checks in a row: shorten each to 250 ms from the third.

## Time budgets (normal level)
| Event | Motion | Effects gone by |
|---|---|---|
| Selection feedback | under 100 ms | - |
| Quiet move | 180-260 ms | 350 ms |
| Capture | 250 ms travel + 60 ms hold | 600 ms |
| Big capture, check, castle | up to 450 ms | 800 ms |
| Promotion (after choice) | up to 700 ms | 1.2 s |
| Game start | up to 1.2 s, skippable | - |
| Checkmate | 2-3 s, tap to skip | result card stays |

Banners: under 900 ms, `pointer-events: none`, never covering the destination square (put them on the board edge or outside). Only the game-over card may sit over the board, and it must be dismissable to view the final position.

## Readability [M]
- Pieces keep the classic recognisable silhouettes (crown, cross, horse head). Armour detail must not change the outline. Both armies share shapes and differ strongly in light/dark, not only hue, in every theme.
- Every theme keeps piece-to-square contrast of at least 3:1 (outline counts) and light/dark squares clearly distinct.
- Static markers survive every effect level: last move, selected, legal targets, check. Capture targets differ in shape from empty targets.
- No perspective tilt, camera zoom or rotation of the board during play. Shake: board only, at most 6 px and 250 ms, big events only.
- No idle looping motion on pieces or squares. Motion pulls the eye and reads as "something happened". The one exception: a slow, subtle glow on a checked king.
- Ambient effects live in the margins, low contrast. Effects over squares are brief and translucent.

## User control
One panel, live preview, saved in localStorage, good defaults, never shown as a gate before first play.
- [M] Spectacle: Epic / Calm / Off (one switch, not ten). Calm: moves plus a small capture puff, no shake, banners as plain text. Off: short glide or instant, markers only.
- [M] Sound on/off and volume; a mute button always visible on the game screen.
- [M] Board/battlefield theme (3-4, with "surprise me" as default).
- [M] Flip the board after each move: on/off, default off. Flip only after the effects finish, and never during a capture.
- [N] Army colours/banner per player (pairs checked for contrast), piece style (Battle / Classic), player names, ambient music (default off), legal-move hints on/off, haptics.
- All cosmetics are available from the start.

## Accessibility and safety
- [M] `prefers-reduced-motion`: default to Calm with no shake, lunge, flying debris or parallax; fades and short glides only. The user's explicit choice overrides it.
- [M] Photosensitivity: never more than 3 flashes per second (WCAG 2.3.1), no full-screen white or saturated-red flash or strobe. Glows ramp up over at least 100 ms.
- [M] Sound is never the only signal, nor is colour or motion. Status text and `role="status"` announce move, capture, check and result in words.
- [M] Keyboard play and visible focus keep working; effect layers are `aria-hidden` and ignore pointers. Targets stay at least 44 px for controls.
- [M] Audio starts only after the first gesture; no sound at page load. Moderate default volume, soft attacks, a compressor on the master, sounds under 1 s (ending under 3 s). No harsh buzzer for illegal moves.
- [N] Haptics: one short pulse on capture and check, only where supported, off in Calm.

## Performance as experience
- [M] A dropped frame kills impact. One canvas for particles, at most about 80 live (30 in Calm), rAF stops when idle, animate only transform/opacity, no animated SVG filters or large blurs, pause when the tab is hidden.
- [M] Effects take an event description (type, piece, squares, tier) derived from move data. Derive events in `packages/core` (pure, no DOM) so mobile can reuse them.

## Do NOT
- Change rules, add health bars, damage, abilities or random outcomes that look like they affect play.
- Block input, require a tap to continue, or play an unskippable cinematic.
- Add streaks, daily rewards, loot, unlock grinds, countdown pressure, notifications or "one more game" nags.
- Judge moves, hint tactics, or predict who is winning. A material count is fine only as a neutral fact.
- Loop music by default, stack overlapping sounds, or restart a long effect on each rapid move.
- Copy recognisable game or film characters, fonts or sounds.

## Review checklist
1. Two fast players moving every 300 ms: nothing lags, queues or piles up.
2. Screenshot at any moment after 800 ms: position fully readable in every theme.
3. 10 captures in a row do not look or sound identical.
4. A quiet move is clearly calmer than a capture; promotion and mate clearly top everything.
5. Off and reduced-motion are fully playable and still show last move, check and result.
