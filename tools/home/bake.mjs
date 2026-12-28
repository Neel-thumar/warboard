#!/usr/bin/env node
// Prints the paper cast flat, calm and frightened, onto one sheet for the first page. Needs `npm run dev`.
//   node tools/home/bake.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
if (!process.env.FILM_LOCKED) {
  const r = spawnSync('flock', ['/tmp/warboard-film.lock', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, FILM_LOCKED: '1' } });
  process.exit(r.status ?? 1);
}
const { chromium } = await import('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(process.env.URL ?? 'http://localhost:5173/lab.html?world=classic');
  const data = await page.evaluate(async () => {
    const [{ portrait }, { Ink }] = await Promise.all([import('/src/worlds/paper/cast.ts'), import('/src/worlds/paper/ink.ts')]);
    const W = 210, H = 240, sheet = Object.assign(document.createElement('canvas'), { width: W * 6, height: H * 4 }), s = sheet.getContext('2d');
    const cell = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
    let row = 0;
    for (const color of ['w', 'b']) for (const mood of ['calm', 'fright']) {
      ['p', 'n', 'b', 'r', 'q', 'k'].forEach((type, i) => {
        // Measured first, then drawn as large as the cell allows, feet on the lower edge.
        const probe = cell(), p = probe.getContext('2d', { willReadFrequently: true });
        p.translate(W / 2, H * 0.8);
        portrait(new Ink(p), color, type, 0, 'calm');
        const d = p.getImageData(0, 0, W, H).data;
        let x0 = W, x1 = 0, y0 = H, y1 = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const tall = { p: 0.72, n: 0.86, b: 0.93, r: 0.8, q: 0.97, k: 0.97 }[type], k = Math.min((H * tall - 22) / (y1 - y0), (W - 22) / (x1 - x0));
        const art = cell(), a = art.getContext('2d');
        a.translate(W / 2 - ((x0 + x1) / 2 - W / 2) * k, H - 12 - (y1 - H * 0.8) * k);
        a.scale(k, k);
        portrait(new Ink(a), color, type, 0, mood);
        // The white margin the scissors leave, and a thin edge so that white stands on white.
        const white = cell(), w = white.getContext('2d');
        const ring = (g, src, r) => { for (let j = 0; j < 28; j++) g.drawImage(src, Math.cos(j / 28 * 6.2832) * r, Math.sin(j / 28 * 6.2832) * r); };
        ring(w, art, 6.5); w.globalCompositeOperation = 'source-in'; w.fillStyle = '#fdf9ee'; w.fillRect(0, 0, W, H);
        const edge = cell(), e = edge.getContext('2d');
        ring(e, white, 1.6); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#1d334099'; e.fillRect(0, 0, W, H);
        for (const c of [edge, white, art]) s.drawImage(c, i * W, row * H);
      });
      row++;
    }
    return sheet.toDataURL('image/webp', 0.78).split(',')[1];
  });
  const file = new URL('../../apps/web/src/home/skins/paper-cast.webp', import.meta.url).pathname;
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(file, `${(data.length * 0.75 / 1024).toFixed(0)} KB`);
} finally { await browser.close(); }
