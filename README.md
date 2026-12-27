# Warboard

Chess with traditional rules and a battle theme, for two players on one device.

**Play:** https://neel-thumar.github.io/warboard/

- Three armies, four battlefields, animated captures and synthesized sound
- Clocks, move review, draw and resign, resume after refresh
- No server, no accounts, no database: everything runs in the browser

## Run locally

```sh
npm install
npm run dev
npm test
npm run build
```

`packages/core` holds the chess logic (no DOM) and `apps/web` holds the website.
Pushing to `main` deploys to GitHub Pages.
