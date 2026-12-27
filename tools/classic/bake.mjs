#!/usr/bin/env node
// Paints the wooden board and table of the world `classic` into apps/web/src/worlds/classic/*.webp. Needs no server.
//   node tools/classic/bake.mjs [out folder]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
if (!process.env.FILM_LOCKED) {
  const r = spawnSync('flock', ['/tmp/warboard-film.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, FILM_LOCKED: '1' } });
  process.exit(r.status ?? 1);
}
const { chromium } = await import('playwright');
const [dir = new URL('../../apps/web/src/worlds/classic/', import.meta.url).pathname] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage();
  page.on('console', (m) => console.log(m.text()));
  await page.addScriptTag({ content: readFileSync(new URL('./page.js', import.meta.url), 'utf8') });
  const files = await page.evaluate(() => window.bake());
  for (const [name, data] of Object.entries(files)) { const b = Buffer.from(data, 'base64'); writeFileSync(`${dir}/${name}`, b); console.log(name, `${(b.length / 1024).toFixed(1)} KB`); }
} finally { await browser.close(); }
