#!/usr/bin/env node
// Plays whole games through the real app and checks every kind of move and ending.
// Needs the app at URL (default http://localhost:5173/). One browser at a time (flock).
//
//   node tools/play.mjs <world> [--only name,name] [--size 390x844] [--motion full|calm|off] [--shots dir]
//   Each game takes a few seconds; run groups with --only to stay under a minute.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
if (!process.env.FILM_LOCKED) {
  const r = spawnSync('flock', ['/tmp/warboard-film.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, FILM_LOCKED: '1' } });
  process.exit(r.status ?? 1);
}
const { chromium } = await import('playwright');
const { Chess } = await import('chess.js');
const [world, ...rest] = process.argv.slice(2);
const o = { only: '', size: '390x844', motion: 'full', shots: '' };
for (let i = 0; i < rest.length; i += 2) o[rest[i].slice(2)] = rest[i + 1];
const [width, height] = o.size.split('x').map(Number);

const GAMES = {
  mate: { moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', end: /won by checkmate/ },
  // Castling on both sides, en passant, promotion with capture, check.
  specials: { moves: 'e4 d5 e5 f5 exf6 Nc6 fxg7 Be6 gxh8=Q Qd6 Nf3 O-O-O Be2 Nf6 O-O Ng4 Qxh7 Nxh2 Qg6 Kb8 Nxh2 Qxh2+ Kxh2', then: 'resign', end: /by resignation/ },
  stalemate: { moves: 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6', end: /stalemate/ },
  repetition: { moves: 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8', end: /repetition/ },
  underpromotion: { moves: 'a4 b5 axb5 a6 bxa6 Bb7 axb7 Nc6 bxa8=N', then: 'draw', end: /Draw by agreement/ },
  rook: { moves: 'a4 h5 a5 h4 a6 h3 axb7 hxg2 bxa8=R', then: 'draw', end: /Draw by agreement/ },
  timeout: { clock: true, moves: 'e4 e5', then: 'flag', end: /on time/ },
  refresh: { moves: 'e4 e5 Nf3 Nc6', then: 'refresh', end: null },
  fast: { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O dxc3 Qb3 Qf6 e5 Qg6 Nxc3 Nge7', quick: true, end: null },
};
for (const g of Object.values(GAMES)) g.moves.split(' ').reduce((c, m) => (c.move(m), c), new Chess()); // throws on a typing mistake
const names = o.only ? o.only.split(',') : Object.keys(GAMES);
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
let failed = 0;
try {
  for (const name of names) {
    const game = GAMES[name];
    const errors = [];
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 700 });
    const page = await context.newPage();
    // Somebody saving a file must not reload the page halfway.
    await page.addInitScript(() => {
      const W = window.WebSocket;
      window.WebSocket = class extends W {
        addEventListener(type, f, ...rest) {
          super.addEventListener(type, type === 'message' && this.url.includes('token=') ? (e) => /"(connected|pong)"/.test(e.data) && f(e) : f, ...rest);
        }
      };
    });
    page.setDefaultTimeout(9000);
    page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
    page.on('console', (m) => (m.type() === 'error' || /cannot be shown/.test(m.text())) && errors.push(m.text().slice(0, 200)));
    page.on('dialog', (d) => d.accept());
    const started = Date.now();
    try {
      await page.addInitScript(([w, motion, clock]) => {
        if (localStorage.getItem('warboard.v2')) return;
        localStorage.setItem('warboard.v2', JSON.stringify({
          settings: { motion, sound: true },
          wish: { world: w, against: 'beside', you: 'w', names: { w: 'Ada', b: 'Ben' }, timeControl: clock ? { minutes: 1, increment: 0 } : null },
        }));
      }, [world, o.motion, !!game.clock]);
      if (game.clock) await page.clock.install();
      await page.goto(process.env.URL ?? 'http://localhost:5173/');
      const object = { classic: 'pass and play', breakfast: 'breakfast war', paper: 'paper crown', ink: 'unfinished scroll', magic: 'apprentice', rail: 'last train', cosmos: 'event horizon', bricks: 'brick rebellion' }[world];
      // The words of a world are on stage only while its place is scrolled to; the button works all the same.
      await page.getByRole('button', { name: new RegExp(object, 'i') }).first().evaluate((e) => e.click());
      await page.getByRole('button', { name: 'Begin', exact: true }).click();
      await page.locator('.board').waitFor({ state: 'attached' });
      const status = page.locator('.game > p[role=status]');
      const press = (s) => page.locator(`[data-square=${s}]`).evaluate((e) => e.click());
      const chess = new Chess();
      for (const san of game.moves.split(' ')) {
        const m = chess.move(san);
        await press(m.from);
        await press(m.to);
        if (m.promotion) await page.getByRole('dialog').getByRole('button', { name: new RegExp({ q: 'queen', n: 'knight', r: 'rook', b: 'bishop' }[m.promotion], 'i') }).first().click();
        await page.waitForFunction(([a, b]) => document.querySelector('.game > p[role=status]').textContent.includes(`${a} to ${b}`), [m.from, m.to]);
        if (!game.quick) await page.waitForTimeout(120);
      }
      const act = (label) => page.getByRole('button', { name: label }).first();
      if (game.then === 'resign') {
        await act('Resign').evaluate((e) => e.click());
        await page.locator('dialog[open]').getByRole('button', { name: 'Resign' }).click();
      }
      if (game.then === 'draw') { await act('Offer a draw').click(); await act('Agree').click(); }
      if (game.then === 'flag') await page.clock.runFor(61_000);
      if (game.then === 'refresh') {
        await page.reload();
        await page.getByRole('button', { name: /go on with your game/i }).click();
        await status.waitFor({ state: 'attached' });
        if (!(await page.locator('[data-square=c6]').getAttribute('aria-label')).includes('Black knight')) throw new Error('position lost');
      }
      if (game.end) {
        if (game.clock) await page.clock.runFor(12_000);
        // The ending may take up to 9 seconds plus a breath.
        await page.locator('.ending').waitFor({ timeout: 14_000 });
        const fact = await page.locator('.ending h2').innerText();
        if (!game.end.test(fact)) throw new Error(`ending says "${fact}"`);
      } else await page.waitForTimeout(400);
      const board = await page.locator('.board button').evaluateAll((all) => all.filter((b) => !b.getAttribute('aria-label').includes('empty')).length);
      const expected = chess.board().flat().filter(Boolean).length;
      if (board !== expected) throw new Error(`${board} pieces shown, ${expected} expected`);
      const slid = await page.evaluate(() => [...document.querySelectorAll('html, body, .game, .game *')].filter((e) => getComputedStyle(e).overflow === 'hidden' && e.scrollTop > 0).map((e) => `${e.className || e.tagName} ${e.scrollTop}px`));
      if (slid.length) throw new Error(`scrolled out of place: ${slid.join(', ')}`);
      if (errors.length) throw new Error(errors[0]);
      console.log(`ok    ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}: ${String(e.message).split('\n').slice(0, 3).join(' | ')} ${errors[0] ?? ''}`);
    }
    if (o.shots) {
      mkdirSync(o.shots, { recursive: true });
      await page.screenshot({ path: `${o.shots}/${world}-${name}.png` }).catch(() => {});
    }
    await context.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
