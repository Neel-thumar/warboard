# Small Wars

Chess with standard rules. The first page is a professional board: make a move and the game begins. Scroll,
and the same board turns into three story worlds, where a game is told as a short film:

- **The Breakfast War**: china against iron on a kitchen tablecloth, at twenty to six in the morning
- **The Paper Crown**: a pop-up book of folded, jointed actors under one lamp
- **The Unfinished Scroll**: ink and water; your finished game is a painting you keep

Play alone against five animals with their own characters, with someone beside you, or with a friend by link.
After a game you can watch its film and keep its picture. No accounts, no ads, nothing to collect.

## Run locally

```sh
npm install
npm run dev          # website only
npm run dev:online   # website and game server, needs Node 22.19 or newer
npm test
```

`/lab.html?world=ink&live` (also `paper`, `breakfast`, `classic`) opens one world alone during development.
`tools/film.mjs` photographs any moment as a contact sheet, `tools/play.mjs` plays full games through the app.

## Add a world

The steps are in `docs/design/table.md`: one folder under `apps/web/src/worlds/`, one object on the table.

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

Pushing to `main` also deploys the one-device version to GitHub Pages.
