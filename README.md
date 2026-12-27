# Warboard

Chess with traditional rules and a battle theme: two players on one device, or online by invite link.

**Play:** https://neel-thumar.github.io/warboard/

- Three armies, four battlefields, animated captures and synthesized sound
- Clocks, move review, draw and resign, resume after refresh
- No accounts. Online games need the Cloudflare server below; the GitHub Pages demo is one-device only

## Run locally

```sh
npm install
npm run dev          # website only
npm run dev:online   # website and game server, needs Node 22.19 or newer
npm test
```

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

- `packages/core`: chess, clock and room rules (no DOM), shared by web, server and later mobile
- `apps/web`: the website
- `apps/server`: the Cloudflare Worker and game room

Pushing to `main` also deploys the one-device version to GitHub Pages.
