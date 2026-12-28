# The first page
One board stays in its place while you scroll, and six worlds are pulled over it, one after the other, while Morphy's opera game (1858) is played on it. Then the opponents on their stairs, the story on a clothes line, and a last pawn to push. Code: `apps/web/src/home`.

## Rules
- No three.js here, and nothing imported from a world that brings it. Canvas 2D (`stage.ts`) with one `Skin` per world (`skins/`, hooks in `skins/types.ts`).
- Everything on the board follows from the scroll position (`plan.ts`), so that scrolling back plays backwards. Touches lie on top.
- The words are cut along the same line as the picture (`clip-path` in `Home.tsx`, border in `stage.ts`): a change to one needs the other.
- `LINES` has one line for every move; a line belongs to the world in which its move is played.
- Large type, calm full colours, nothing tilted at rest: tilted text and pictures look soft.

- `STOPS` alternates pale and dark places; the plies of neighbours must join (`plan.test.ts`). A new stop moves the moves of the others, so read `LINES` again.

## Traps
- Grounds more than two places away are freed (one is a full-screen bitmap); do not keep references to them.
- `.film` belongs to the replay after a game (`styles/shell.css`); here the class is `.journey`.
- `skins/paper-cast.webp` is printed from `worlds/paper/cast.ts` by `node tools/home/bake.mjs` (needs the dev server). Run it again after changing that cast.
- Places further on are painted while the page rests (`ahead`); painting them during the scroll costs visible frames.
- A skin whose ground needs much arithmetic (cosmos: sky and hole) gives `prepare`, which runs 4 ms per frame while an earlier place is on stage. Without it the page stood still for 0.7 s.
- The breakfast set is drawn again in `skins/breakfast.ts`; the ink figures come straight from `worlds/ink/figures.ts`.

## Why
- 2026-12-28 Replaces the board above the dark 3D table (`table/scene`), because the owner found it did not look good: two styles met on one page, all of it brown, and the worlds were hidden behind props.

## Open
- `table/Home.tsx`, `table/home.css`, `table/Showcase.tsx`, `table/Table.tsx`, `table/Chapters.tsx` and `table/scene/` are no longer used. They wait for the owner's word before they are deleted.
