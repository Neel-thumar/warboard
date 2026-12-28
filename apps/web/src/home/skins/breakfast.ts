/** Breakfast: china against iron on a chequered cloth, seen from above on a butter-coloured table. */
import type { Color, PieceSymbol } from '@chess/core';
import { chance, clamp, each, letters, type G, type Layout, type Skin } from './types';

type Ware = { fill: [string, string, string]; line: string; trim: string; soft: string; shell: [string, string]; toast: [string, string] };
const WARE: Record<Color, Ware> = {
  w: { fill: ['#ffffff', '#f7f6f1', '#cdd8e4'], line: '#20376f', trim: '#3560ae', soft: '#a9c0e2', shell: ['#fff9ee', '#ecd9bd'], toast: ['#e3a75b', '#a8662a'] },
  b: { fill: ['#596274', '#303848', '#1b202c'], line: '#0f131c', trim: '#dc8d51', soft: '#8b5a38', shell: ['#8a5534', '#4d2b19'], toast: ['#8f5427', '#5a3115'] },
};
const horse = new Path2D('M25 86Q21 86 21 81Q21 76 27 74C28 63 37 58 43 50C41 51 36 52 33 55C30 59 25 60 21 57C16 54 15 49 18 45C22 39 26 34 28 28C29 23 32 19 36 17L37 7L47 14C66 15 79 32 79 55C79 63 78 69 76 74Q82 76 82 81Q82 86 78 86Z');

function cast(g: G, type: PieceSymbol, c: Color, act: number, hurt: number) {
  const o = WARE[c], glaze = g.createLinearGradient(24, 0, 78, 0);
  glaze.addColorStop(0, o.fill[0]); glaze.addColorStop(0.45, o.fill[1]); glaze.addColorStop(1, o.fill[2]);
  g.lineJoin = g.lineCap = 'round';
  const shape = (d: string | Path2D, fill: string | CanvasGradient | null = glaze, w = 3, pen = o.line) => {
    const p = typeof d === 'string' ? new Path2D(d) : d;
    if (fill) { g.fillStyle = fill; g.fill(p); }
    if (w) { g.lineWidth = w; g.strokeStyle = pen; g.stroke(p); }
  };
  const ball = (x: number, y: number, r: number, fill: string | CanvasGradient = glaze, w = 2.6) => { const p = new Path2D(); p.arc(x, y, r, 0, 7); shape(p, fill, w); };
  const line = (d: string, w = 2.4, pen = o.trim) => shape(d, null, w, pen);
  /** A small painted flower, as on the good service; a row of rivets on the iron. */
  const flower = (x: number, y: number, k = 1) => {
    g.fillStyle = o.trim;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + Math.cos(i * 1.2566 - 1.57) * 3.4 * k, y + Math.sin(i * 1.2566 - 1.57) * 3.4 * k, 2 * k, 0, 7); g.fill(); }
    g.fillStyle = c === 'w' ? '#f2c14e' : o.line; g.beginPath(); g.arc(x, y, 1.5 * k, 0, 7); g.fill();
  };
  const shine = (d: string, w = 3.2) => line(d, w, c === 'w' ? '#ffffff' : 'rgba(255,255,255,.34)');

  switch (type) {
    case 'p': {
      const shell = g.createLinearGradient(32, 24, 70, 64);
      shell.addColorStop(0, o.shell[0]); shell.addColorStop(1, o.shell[1]);
      const whole = 'M50 21C62 21 70 39 70 52C70 64 61 71 50 71C39 71 30 64 30 52C30 39 38 21 50 21Z';
      if (hurt >= 3 || act > 0.02) {
        // The lid of the shell lifts, and somebody looks out.
        const up = Math.max(act, hurt >= 3 ? 0.35 : 0) * 13;
        shape('M30 52C30 47 31 42 33 38H67C69 42 70 47 70 52C70 64 61 71 50 71C39 71 30 64 30 52Z', '#2b1a14');
        for (const x of [42.5, 57.5]) { ball(x, 46 - up * 0.25, 5.6, '#fffdf6', 1.6); g.fillStyle = '#1b1513'; g.beginPath(); g.arc(x + 1, 46.4 - up * 0.25, 2.5, 0, 7); g.fill(); }
        shape('M30 52L36 47L42 54L49 48L56 54L63 47L70 52C70 64 61 71 50 71C39 71 30 64 30 52Z', shell);
        g.save(); g.translate(0, -up); g.rotate(-0.01 * up);
        shape('M33 38C36 28 42 21 50 21C58 21 64 28 67 38L60 43L55 37L48 43L41 37Z', shell);
        g.restore();
      } else {
        shape(whole, shell);
        shine('M40 36C41 32 43 29 46 28', 3.4);
        if (hurt) line(hurt > 1 ? 'M54 22L50 30L57 36L52 43L58 48' : 'M54 22L50 30L57 36', 1.9, o.line);
      }
      shape('M27 56H73C73 68 66 75 57 77L57.5 81C65 82 69 84 69 88H31C31 84 35 82 42.5 81L43 77C34 75 27 68 27 56Z');
      line('M29.500 62.500Q50 66 70.500 62.500');
      line('M35 85.500H65', 1.8);
      break;
    }
    case 'r': {
      const crust = g.createLinearGradient(0, 24, 0, 48);
      crust.addColorStop(0, o.toast[0]); crust.addColorStop(1, o.toast[1]);
      g.save(); g.translate(0, -act * 26);
      for (const x of [27, 53]) shape(`M${x} 52V32C${x - 3} 24 ${x + 5} 23 ${x + 10} 23C${x + 15} 23 ${x + 23} 24 ${x + 20} 32V52Z`, crust, 2.8, c === 'w' ? '#6d3c17' : '#241107');
      g.restore();
      shape('M80 54H88V62H80', o.trim);
      shape('M25 42H75Q82 42 82 50V80Q82 85 77 85H23Q18 85 18 80V50Q18 42 25 42Z');
      shape('M24 85H36V89H24ZM64 85H76V89H64Z', o.line, 1);
      line('M19 74H81'); line('M19 78.500H81', 1.4);
      if (c === 'w') { flower(50, 60, 1.35); line('M34 60H42M58 60H66', 1.7); } else for (const x of [30, 40, 50, 60, 70]) ball(x, 60, 2, o.trim, 0);
      shine('M25 66V52Q25 48 29 48');
      break;
    }
    case 'n': {
      // A cream jug that has always been a horse. The lip is its mouth.
      line('M77 34C98 32 99 66 78 66', 11, o.line); line('M77 34C98 32 99 66 78 66', 5.4, c === 'w' ? '#f7f6f1' : o.trim);
      shape(horse);
      line('M50 18C64 24 71 38 70 58', 4.4);
      for (const [x, y] of [[56, 24], [64, 33], [68.500, 44], [70, 55]] as const) ball(x, y, 3.6, o.trim, 0);
      if (c === 'w') flower(52, 63, 1.2);
      line('M27 74.500H76'); line('M43 50C47 47 49 43 49 39', 2.4, o.line);
      g.fillStyle = c === 'w' ? o.line : '#f3dcbd'; g.beginPath(); g.arc(37, 29, 3.2, 0, 7); g.arc(22, 49, 1.8, 0, 7); g.fill();
      break;
    }
    case 'b':
      shape('M50 13C61 13 67 21 67 30C67 37 64 41 60 43.500V48C62 60 68 70 72 82Q72 88 66 88H34Q28 88 28 82C32 70 38 60 40 48V43.500C36 41 33 37 33 30C33 21 39 13 50 13Z');
      ball(50, 10, 4.4, o.trim);
      line('M59 20L47 35', 5, o.line);
      line('M39 44H61', 3.4); line('M37.500 60H62.500', 2);
      if (c === 'w') flower(50, 72, 1.25); else for (const x of [40, 50, 60]) ball(x, 72, 2, o.trim, 0);
      shine('M39 28C39 24 41 20 44 19', 2.8);
      break;
    case 'q': {
      line('M25 52C2 45 3 82 27 77', 9.500, o.line); line('M25 52C2 45 3 82 27 77', 4.4, c === 'w' ? '#f7f6f1' : o.trim);
      shape('M69 60C82 60 78 44 90 38L97 43C90 52 89 74 68 78Z');
      shape('M33 82H63L67 88H29Z');
      shape('M48 44C68 44 77 54 77 65C77 77 65 84 48 84C31 84 19 77 19 65C19 54 28 44 48 44Z');
      g.save(); g.translate(0, -act * 9); g.rotate(act * 0.05);
      shape('M30 47Q48 53 66 47C63 39 57 38 48 38C39 38 33 39 30 47Z');
      shape('M34 39L28 19L40 28L48 13L56 28L68 19L62 39Q48 43 34 39Z', o.trim, 2.6);
      for (const [x, y] of [[28, 18], [48, 11.500], [68, 18]] as const) ball(x, y, 3.4, glaze, 2.2);
      g.restore();
      if (c === 'w') { flower(48, 65, 1.9); line('M29 65Q36 59 40 65M56 65Q61 59 68 65', 1.9); } else { line('M21 62Q48 69 75 62'); line('M22 68Q48 75 74 68', 1.5); }
      shine('M27 62C27 56 31 52 36 50');
      break;
    }
    case 'k':
      g.save(); g.translate(50, 0); g.scale(Math.cos(act * Math.PI * 2), 1); g.translate(-50, 0);
      line('M50 36V8M38 17H62', 9.500, o.line); line('M50 36V8M38 17H62', 4.6, c === 'w' ? o.trim : o.trim);
      g.restore();
      shape('M50 31C65 31 73 42 69 53L66 59H34L31 53C27 42 35 31 50 31Z');
      shape('M35 59H65V65H35Z', o.trim, 2.6);
      shape('M37 65C41 73 33 79 29 88H71C67 79 59 73 63 65Z');
      if (c === 'w') flower(50, 77, 1.2); else for (const x of [42, 50, 58]) ball(x, 78, 1.9, o.trim, 0);
      line('M36 50Q50 55 64 50', 1.8);
      shine('M37 45C38 40 41 37 45 36');
  }
}

/** The coffee stands at the right edge, on a phone behind the board's corner. */
const cup = (l: Layout) => (l.wide ? { x: Math.min(l.w - 18, l.x + l.cell * 9.7), y: l.y + l.cell * 1.1, r: l.cell * 0.95 } : { x: l.w - 26, y: l.h - 26, r: 46 });

function plate(g: G, x: number, y: number, r: number) {
  const ring = (k: number, fill: string, pen = '', w = 1) => { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.fillStyle = fill; g.fill(); if (pen) { g.strokeStyle = pen; g.lineWidth = w; g.stroke(); } };
  g.save(); g.translate(r * 0.08, r * 0.14); ring(1.01, 'rgba(120,78,20,.22)'); g.restore();
  ring(1, '#fbfaf5', '#c9d3df', 1.5); ring(0.93, '#fbfaf5', '#3560ae', r * 0.03); ring(0.86, '#fbfaf5', '#a9c0e2', r * 0.014); ring(0.66, '#f1f1ec', '#d5dce3', 1.2);
}

export const breakfast: Skin = {
  id: 'breakfast', mark: 'rgba(28,47,92,.55)', last: 'rgba(246,205,98,.8)',
  ground(g, l) {
    const { w, h, x, y, cell } = l, size = cell * 8;
    g.fillStyle = '#efd9a6'; g.fillRect(0, 0, w, h);
    // Morning comes through a window with four panes.
    g.save();
    g.transform(1, 0, -0.42, 1, w * 0.2, 0);
    g.fillStyle = 'rgba(255,246,214,.62)';
    const pw = Math.max(150, w * 0.17), ph = h * 0.44;
    for (const i of [0, 1, 2, 3]) for (const j of [0, 1]) g.fillRect(i * (pw + 16) + w * 0.02, j * (ph + 16) + h * 0.03, pw, ph);
    g.restore();
    const r = chance(11);
    // A plate that somebody has nearly finished with.
    const px = l.wide ? -cell * 0.1 : -30, py = l.wide ? h + cell * 0.2 : h + 26, pr = l.wide ? cell * 2.1 : 100;
    plate(g, px, py, pr);
    // The cloth: woven, with a drawn blue border and a hem of lace.
    const m = cell * 0.52, o = { x: x - m, y: y - m, s: size + m * 2 };
    const lace = new Path2D(), n = 26, step = o.s / n;
    for (const side of [0, 1, 2, 3]) for (let i = 0; i <= n; i++) {
      const a = o.x + i * step, b = o.y + i * step;
      const [cx, cy] = [[a, o.y], [o.x + o.s, b], [a, o.y + o.s], [o.x, b]][side]!;
      lace.moveTo(cx! + step * 0.56, cy!); lace.arc(cx!, cy!, step * 0.56, 0, 7);
    }
    g.save(); g.shadowColor = 'rgba(120,78,20,.38)'; g.shadowBlur = cell * 0.35 * g.getTransform().a; g.shadowOffsetY = cell * 0.1 * g.getTransform().a;
    g.fillStyle = '#fdfaf0'; g.fill(lace); g.restore();
    g.fillStyle = '#fdfaf0'; g.fill(lace); g.fillRect(o.x, o.y, o.s, o.s);
    g.fillStyle = '#e6cf9d';
    for (const side of [0, 1, 2, 3]) for (let i = 0; i <= n; i++) {
      const a = o.x + i * step, b = o.y + i * step, [cx, cy] = [[a, o.y - step * 0.12], [o.x + o.s + step * 0.12, b], [a, o.y + o.s + step * 0.12], [o.x - step * 0.12, b]][side]!;
      g.beginPath(); g.arc(cx!, cy!, step * 0.17, 0, 7); g.fill();
    }
    g.strokeStyle = '#4a6fae'; g.lineWidth = cell * 0.05; g.strokeRect(x - m * 0.72, y - m * 0.72, size + m * 1.44, size + m * 1.44);
    each((i, j, dark) => { g.fillStyle = dark ? '#8fabd2' : '#fbf6e8'; g.fillRect(x + i * cell, y + j * cell, cell + 0.5, cell + 0.5); });
    // Threads.
    g.save(); g.beginPath(); g.rect(x, y, size, size); g.clip();
    g.lineWidth = 1;
    for (let i = 0; i < size; i += 3) {
      g.strokeStyle = i % 2 ? 'rgba(32,55,111,.07)' : 'rgba(255,255,255,.2)';
      g.beginPath(); g.moveTo(x + i + 0.5, y); g.lineTo(x + i + 0.5, y + size); g.moveTo(x, y + i + 0.5); g.lineTo(x + size, y + i + 0.5); g.stroke();
    }
    g.restore();
    g.strokeStyle = '#4a6fae'; g.lineWidth = 1.5; g.strokeRect(x, y, size, size);
    letters(g, l, "'Alegreya Variable', serif", '#3b5689', 0.2);
    // Crumbs lead from the plate to the cloth.
    for (let i = 0; i < 34; i++) {
      const u = r(), cx = px + pr * 0.9 + u * u * Math.max(120, x - px - pr), cy = Math.min(h - 6, py - pr * 0.5 + r() * pr * 0.6), s = 1 + r() * 2.6;
      g.fillStyle = r() < 0.5 ? '#b9782f' : '#d79a4c'; g.beginPath(); g.ellipse(cx, cy, s, s * 0.7, r() * 3, 0, 7); g.fill();
    }
    const c = cup(l);
    plate(g, c.x, c.y, c.r * 1.45);
  },
  piece: cast,
  trace(g, seed, color) {
    const r = chance(seed), x = 42 + r() * 16, y = 58 + r() * 14;
    if (color === 'w' || seed % 3 === 0) {
      g.fillStyle = 'rgba(255,253,240,.85)'; g.strokeStyle = 'rgba(160,150,120,.35)'; g.lineWidth = 1.4;
      g.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.2832, k = 25 + Math.sin(a * 3 + seed) * 5; g.lineTo(x + Math.cos(a) * k * 1.2, y + Math.sin(a) * k * 0.86); } g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#f0a92f'; g.beginPath(); g.ellipse(x - 3, y - 2, 11, 9.5, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(x - 6, y - 5, 3, 2, -0.5, 0, 7); g.fill();
    } else for (let i = 0; i < 16; i++) { g.fillStyle = r() < 0.5 ? '#8a5534' : '#4d2b19'; g.save(); g.translate(20 + r() * 60, 40 + r() * 48); g.rotate(r() * 6); g.fillRect(-2.500, -1.500, 3 + r() * 5, 2 + r() * 3); g.restore(); }
  },
  life(g, l, t, mess) {
    const c = cup(l), { x, y, r } = c;
    g.fillStyle = 'rgba(120,78,20,.2)'; g.beginPath(); g.arc(x + r * 0.1, y + r * 0.14, r, 0, 7); g.fill();
    g.strokeStyle = '#20376f'; g.lineCap = 'round';
    g.lineWidth = r * 0.3; g.beginPath(); g.moveTo(x - r * 0.7, y + r * 0.7); g.lineTo(x - r * 1.02, y + r * 1.02); g.stroke();
    g.strokeStyle = '#fbfaf5'; g.lineWidth = r * 0.21; g.stroke();
    g.fillStyle = '#fbfaf5'; g.strokeStyle = '#3560ae'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
    g.save(); g.beginPath(); g.arc(x, y, r * 0.84, 0, 7); g.clip();
    g.fillStyle = '#5a3218'; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.fillStyle = 'rgba(190,128,70,.55)'; g.beginPath(); g.arc(x + r * 0.1, y + r * 0.12, r * 0.8, 0, 7); g.arc(x + r * 0.02, y + r * 0.02, r * 0.74, 0, 7, true); g.fill();
    if (mess.ripple < 2.4) for (const i of [0, 1, 2]) {
      const k = mess.ripple * 0.9 - i * 0.28;
      if (k > 0) { g.strokeStyle = `rgba(236,196,148,${clamp(1 - k) * 0.8})`; g.lineWidth = r * 0.05; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
    }
    g.restore();
    g.lineWidth = r * 0.12;
    for (const i of [0, 1, 2]) {
      const k = (t * 0.16 + i / 3) % 1, up = k * r * 2.1;
      g.strokeStyle = `rgba(255,255,255,${Math.sin(k * Math.PI) * 0.5})`;
      g.beginPath(); g.moveTo(x - r * 0.3 + i * r * 0.3, y - up); g.quadraticCurveTo(x - r * 0.3 + i * r * 0.3 + Math.sin(t + i * 2) * r * 0.35, y - up - r * 0.35, x - r * 0.3 + i * r * 0.3 + Math.sin(t * 0.8 + i) * r * 0.2, y - up - r * 0.7); g.stroke();
    }
  },
  edge(w) {
    const n = Math.max(8, Math.round(w / 46)), out: [number, number][] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < 12; j++) out.push([(i + j / 12) / n, -Math.sin((j / 12) * Math.PI) * 17]);
    return [...out, [1, 0]];
  },
  rim(g, line, w) {
    const n = Math.max(8, Math.round(w / 46)), s = w / n;
    const band = new Path2D(line); band.lineTo(w, 38); band.lineTo(0, 38); band.closePath();
    g.fillStyle = '#fdfaf0'; g.fill(band);
    g.lineWidth = 2; g.strokeStyle = '#c9d3df'; g.stroke(line);
    g.fillStyle = '#8fabd2';
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * s; for (const [dx, dy, r] of [[0, 2, 5], [-11, 9, 2.6], [11, 9, 2.6], [0, 17, 2.6]] as const) { g.beginPath(); g.arc(x + dx, dy, r, 0, 7); g.fill(); } }
    g.fillRect(0, 26, w, 3); g.fillRect(0, 32, w, 1.2);
  },
  touch(l, x, y, mess) {
    const c = cup(l);
    if (Math.hypot(x - c.x, y - c.y) > c.r * 1.4) return null;
    mess.ripple = 0;
    return 'cup';
  },
};
