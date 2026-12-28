#!/usr/bin/env node
// Photographs a world as a sequence of frames on one contact sheet. Needs `npm run dev`, port 5173.
// One browser at a time on this machine: runs wait for each other (flock).
//
//   node tools/film.mjs <world> <out.png> [options]
//   --game "e4 d5 exd5"  moves in SAN        --fen "<fen>"  other start
//   --do   "play 3"      what to film: arrive | play <ply> [pace] | end w|b|draw [reason] | still <ply>
//                        | select <square> <ply> | poke <x> <y> | js <expression using lab>
//   --before <js>        run first (e.g. "lab.shot({kind:'close',squares:['d5']})")
//   --from 0 --every 120 --frames 12         milliseconds
//   --size 390x844 --dpr 1 --cols 6 --scale 0.5   --crop x,y,w,h (CSS px of the page)
//   --query "calm&flipped"  extra lab parameters   --gray   --fps (measure real frame rate while it plays)
//   --poster (save the world's poster instead)
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

if (!process.env.FILM_LOCKED) {
  const r = spawnSync('flock', ['/tmp/warboard-film.lock', process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit', env: { ...process.env, FILM_LOCKED: '1' },
  });
  process.exit(r.status ?? 1);
}
const { chromium } = await import('playwright');
const [world, out, ...rest] = process.argv.slice(2);
const o = { game: '', do: 'still 0', from: '0', every: '120', frames: '12', size: '390x844', dpr: '1', cols: '6', scale: '0.5', query: '' };
for (let i = 0; i < rest.length; i++) {
  const key = rest[i].replace(/^--/, '');
  if (['gray', 'fps', 'poster'].includes(key)) o[key] = true;
  else o[key] = rest[++i];
}
const [width, height] = o.size.split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(o.dpr) });
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && console.error(r.status(), r.url()));
  page.on('pageerror', (e) => console.error('PAGE ERROR', e.stack ?? e));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|vite|WebSocket/i.test(m.text()) && console.error(m.type(), m.text()));
  // Another builder saving a file must not reload the page halfway.
  await page.addInitScript(() => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(u, p) { super(u, p); if (String(p).includes('vite')) this.close(); } }; });
  await page.goto(`${(process.env.URL ?? 'http://localhost:5173').replace(/\/$/, '')}/lab.html?world=${world}&${o.query}`);
  await page.waitForFunction(() => window.lab?.ready, null, { timeout: 15000 });
  const plies = await page.evaluate(([g, f]) => lab.load(g, f), [o.game, o.fen]);
  const [verb, ...args] = o.do.split(' ');
  const run = {
    arrive: () => 'lab.show(0); lab.arrive()',
    play: () => { const p = args[0] === 'last' ? plies : Number(args[0]); return `lab.show(${p - 1}); lab.step(50); ${o.before ?? ''}; lab.play(${p}, '${args[1] ?? 'full'}')`; },
    end: () => `lab.show(${plies}); lab.step(50); lab.end({winner: ${args[0] === 'draw' ? null : `'${args[0]}'`}, reason: '${args[1] ?? (args[0] === 'draw' ? 'agreement' : 'checkmate')}'})`,
    still: () => `lab.show(${args[0] === 'last' ? plies : Number(args[0])}); ${o.before ?? ''}`,
    select: () => `lab.show(${args[1] ?? plies}); lab.select('${args[0]}', ${args[1] ?? plies})`,
    poke: () => `lab.show(${plies}); lab.step(50); lab.log.push('answered: ' + lab.poke(${args[0]}, ${args[1]}))`,
    js: () => `lab.show(${plies}); lab.step(50); ${args.join(' ')}`,
  }[verb]();
  await page.evaluate(run);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  if (o.fps) console.log('frame rate', await page.evaluate((ms) => lab.measure(ms), Number(o.every) * Number(o.frames)), await page.evaluate(() => lab.drawn()));
  else if (o.poster) {
    const url = await page.evaluate(() => lab.poster());
    writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  } else {
    const clip = o.crop ? (([x, y, w, h]) => ({ x, y, width: w, height: h }))(o.crop.split(',').map(Number)) : undefined;
    const shots = [];
    if (Number(o.from)) await page.evaluate((ms) => lab.step(ms), Number(o.from));
    for (let i = 0; i < Number(o.frames); i++) {
      if (i) await page.evaluate((ms) => lab.step(ms), Number(o.every));
      else await page.evaluate(() => lab.step(1));
      shots.push((await page.screenshot({ clip, type: 'jpeg', quality: 92 })).toString('base64'));
    }
    const sheet = await browser.newPage({ viewport: { width: 400, height: 300 } });
    const data = await sheet.evaluate(async ({ shots, cols, scale, from, every, gray }) => {
      const images = await Promise.all(shots.map(async (s) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + s; await i.decode(); return i; }));
      const w = Math.round(images[0].width * scale), h = Math.round(images[0].height * scale);
      const c = document.createElement('canvas');
      const n = Math.min(cols, images.length);
      c.width = n * (w + 4); c.height = Math.ceil(images.length / n) * (h + 4);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      if (gray) g.filter = 'grayscale(1)';
      images.forEach((im, i) => {
        const x = (i % n) * (w + 4), y = Math.floor(i / n) * (h + 4);
        g.drawImage(im, x, y, w, h);
        if (images.length > 1) { g.fillStyle = '#000'; g.fillRect(x, y, 50, 14); g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(`${from + i * every}ms`, x + 3, y + 11); }
      });
      return c.toDataURL('image/png');
    }, { shots, cols: Number(o.cols), scale: Number(o.scale), from: Number(o.from), every: Number(o.every), gray: !!o.gray });
    writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'));
  }
  const log = await page.evaluate(() => lab.log);
  if (log.length) console.log(log.join('\n'));
  console.log('saved', out);
} finally {
  await browser.close();
}
