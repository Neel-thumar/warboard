# Small Wars

Chess with standard rules. The first page is a professional board: make a move and the game begins. Scroll,
and the same board turns into seven story worlds, where every move and capture is acted out:

- **The Brick Rebellion**: two armies of toy bricks on a bedroom floor; whoever is taken comes apart (3D, look around freely)
- **The Event Horizon**: a sky with a black hole in it
- **The Last Train**: a railway map where every move is a line
- **The Apprentice’s Mistake**: a spell book, and nobody who is taken stays what they were
- **The Breakfast War**: china against iron on a kitchen tablecloth, at twenty to six in the morning
- **The Paper Crown**: a pop-up book of folded, jointed actors under one lamp
- **The Unfinished Scroll**: ink and water; your finished game is a painting you keep

Play alone against five animals with their own characters, with someone beside you, or with a friend by link.
A hint against the computer, several premoves, a board that turns, every earlier position one press away. On the
professional board there is a full-screen focus mode, and a speed mode without animation for fast games.
After a game you can review it (evaluation bar and graph, a mark on every move, the engine's best move), copy it
for other chess programs and keep its picture. No accounts, no ads, nothing to collect.

## Run locally

```sh
npm install
npm run dev          # website only
npm run dev:online   # website and game server, needs Node 22.19 or newer
npm test
```

`/lab.html?world=ink&live` (also `paper`, `breakfast`, `rail`, `magic`, `cosmos`, `bricks`, `classic`) opens one world alone during development.
`tools/film.mjs` photographs any moment as a contact sheet, `tools/play.mjs` plays full games through the app.

## Add a world

The steps are in `docs/design/table.md`: one folder under `apps/web/src/worlds/`, one place on the first page.

## Deploy to Cloudflare (free plan)

One Worker serves the website and the game rooms (`wrangler.jsonc`). The free plan is enough:
rooms are Durable Objects with their own SQLite storage, and nothing has to be created by hand.

**From the dashboard (no local setup):** Workers & Pages → Create → import this GitHub repository.
Keep the project name `warboard`, then set

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Every push to `main` then deploys.

**Or from your computer** (Node 22.19 or newer):

```sh
npx wrangler login
npm run deploy
```

The site appears at `https://warboard.<your-subdomain>.workers.dev`.

## Layout

- `packages/core`: chess, clock, room and story rules (no DOM), shared by web, server and later mobile
- `packages/engine`: our own chess engine and the five opponents
- `apps/web`: the website
- `apps/server`: the Cloudflare Worker and game room
