# AGENTS.md

You will not remember this session. The next agent has only the code and these notes.
Goal: every task loads a few small notes, however big the project gets.

## Where notes live

| Note | Holds | Max lines |
|---|---|---|
| `AGENTS.md` in the root (this file) | This protocol, plus the Project section at the bottom. Loaded in every session | 130 |
| `<folder>/AGENTS.md` | What to know before changing code in that folder | 60 |
| `_context/<topic>.md` | A flow or decision that crosses folders | 80 |
| `_context/now/<task>.md` | One unfinished task | 30 |

## Before you work

1. Check the Map at the bottom of this file. Open only the notes that match your task.
2. Before changing code in a folder, read every `AGENTS.md` between the root and that folder, unless your tool has already loaded it.
3. If `_context/now/` has a file for this task or branch, continue from it.
4. Need more? Search the `AGENTS.md` files and `_context/` for the exact name, then search the code. Never read all the notes.

## What to write

Write a line only if the code does not show it and a capable agent would get something wrong without it:

- a trap, a surprising behavior or a known bug
- why it is built this way, and what was tried and failed
- a rule that must hold across files
- the steps of a flow that crosses folders
- a project term, command or setup step that is not obvious

Do not write what a quick search answers: file lists, what each file does, exports, imports, who calls what. Those lines go stale, and every later agent pays to read them.
Never put secrets, keys or personal data in a note.

## After you work

- Learned something worth a line? Add it to the lowest folder it applies to, not the root.
- Changed something a note describes? Fix that line in the same task.
- Renamed, moved or deleted something? Search the notes for the old name and fix every hit.
- Found a wrong note? The code is what happens now, so fix the note. But if the note states a rule that the code breaks, do not pick a side: tell the user.
- Stopping in the middle? Write `_context/now/<task>.md`: what is done, what is next, where to start. Delete it when the task is finished.
- Nothing new? Change nothing. Most tasks end this way.

End your reply with `Context: <notes changed>` or `Context: no change`.

## How the tree grows

- Start with this file only. Create a folder note when you have its first real line. Most folders never need one.
- When you create a note, add one line to the Map of the nearest note above it.
- A Map lists only the notes directly below it and the topic notes its folder needs, never the whole project. If a Map gets long, create a note for a parent folder and point to that instead.
- Note over its limit? Delete stale lines first. Then move lines down into a subfolder note, or out into a topic note.
- One fact lives in one note. Do not repeat a parent's rule in a child.
- Write paths from the project root, in backticks and without `@`, because some tools load `@` paths automatically.

## Note format

One short line per item. Leave out sections that would be empty.

```markdown
# <folder or topic>
<one sentence: what this is for>

## Rules
- <what must hold>; otherwise <what breaks>

## Traps
- <what surprises people, and what to do instead>

## Why
- <YYYY-MM-DD> <choice>, because <reason>. Rejected: <what was tried or replaced, and why>

## Flow
1. <step>: `<path>`

## Map
- <when the task is about this>: `<path to note>`
```

## Commands the user may give

- **"init context"** (existing project): start with the folders that change most (`git log`). Write only lines that pass the test in "What to write", and mark guesses `(unverified)`. Fill in the Project section. Leave quiet folders until someone works there.
- **"check context"** (one folder or the whole project): for each note, use `git log` to see what changed in its folder since the note was last edited. Fix or delete stale lines, fix dead paths and enforce the limits. Report what you changed.
- **"setup check"**: write and test a small script in this project's language that fails on dead paths, notes over their limit, and notes (except `_context/now/`) that no Map points to. Run it in CI or a pre-commit hook.
- **"handoff"**: write the `_context/now/` file so the next agent can continue without asking.

Do not edit the protocol above this line yourself. Suggest changes to the user.

---

# Project

- What it is: "Small Wars" (code name `warboard`), standard chess: a professional board on the first page, which turns into the story worlds as one scrolls. Low server cost, mobile app later.
- Stack: TypeScript, React, Vite, three.js, chess.js, npm workspaces. Art, animation and sound are our own code; fonts are OFL.
- Install, run, test, build: `npm install`, `npm run dev`, `npm test`, `npm run build`. The online server needs Node 22.19+ (`npm run dev:online`).
- See one world alone: `/lab.html?world=<id>&live`. Photograph any moment as a contact sheet: `node tools/film.mjs` (usage in the file).

## Rules
- `packages/core` has no DOM or React, so the server and mobile app can reuse it.
- State updates first; a world only plays what already happened. Contract: `apps/web/src/worlds/types.ts`.
- A world draws and moves only inside `frame(dt)`: no own rAF, timers or Date, otherwise skipping, sleeping and filming break.
- Never push or deploy without the user's word. The site is a Cloudflare Worker: `npm run deploy` (Node 22.19+, `nvm use 24`).
- Sound is only a move, capture, check and low time (`play/sounds.ts`, owner's decision). Worlds get `audio()` = null and the first page has no tones; their sound code is unused.
- The app plays no ending: `Stage` strips `Beat.end` and never calls `World.end`; the worlds' ending, film and `caption` code is unused (owner's decision); otherwise the removed scenes come back.

## Map
- the first page: `docs/design/home.md`
- look, worlds, timings, comfort: `docs/design/spec.md`
- what makes it exciting and what to avoid: `docs/design/psychology.md`
- features, stack, build order: `_context/plan.md`
- computer opponents, their strength and search: `packages/engine/AGENTS.md`
- adding a world, or one place (worlds table, classic board, breakfast, paper, ink, rail, magic, cosmos, bricks): `docs/design/table.md`, `docs/design/classic.md`, `docs/design/breakfast.md`, `docs/design/paper.md`, `docs/design/ink.md`, `docs/design/rail.md`, `docs/design/magic.md`, `docs/design/cosmos.md`, `docs/design/bricks.md`
- a new flat (canvas 2D) world starts from `FlatWorld` in `apps/web/src/worlds/kit/flat.ts`
