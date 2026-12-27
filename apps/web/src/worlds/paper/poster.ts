/** The picture to keep: a page of the album. The last scene, mounted, and under it everyone who left early. */
import type { Beat, PieceState } from '@chess/core';
import { Vector3 } from 'three';
import { rng } from '../kit/timeline';
import { fibres } from './cards';
import { portrait } from './cast';
import { Ink, MADDER, PETROL, SAGE, STRAW } from './ink';
import type { PaperWorld } from './world';

const W = 1200;
const H = 1500;
export function paintPoster(w: PaperWorld, truth: { after: PieceState[]; past: readonly Beat[] }): HTMLCanvasElement {
  const { stage } = w;
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d')!;
  g.fillStyle = '#e7dfcd';
  g.fillRect(0, 0, W, H);
  const k = new Ink(g);

  // The scene, from a low chair, with the castle behind it.
  const pic = { x: 84, y: 78, w: 1032, h: 1016 };
  const before = { width: stage.width, height: stage.height, view: stage.view, ratio: stage.renderer.getPixelRatio() };
  const home = stage.home();
  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(pic.w, pic.h, false);
  stage.width = pic.w;
  stage.height = pic.h;
  stage.view = { target: new Vector3(0, 0.55, (home.yaw ? 1 : -1) * 0.95), yaw: home.yaw + 7, pitch: 41, roll: 0, fov: 27, distance: 22.4 };
  w.pose();
  stage.render();
  g.save();
  g.translate(W / 2, pic.y + pic.h / 2);
  g.rotate(-0.008);
  g.translate(-pic.w / 2, -pic.h / 2);
  g.shadowColor = 'rgba(40,28,18,.45)';
  g.shadowBlur = 16;
  g.shadowOffsetY = 7;
  g.fillStyle = '#fdf9ee';
  g.fillRect(-16, -16, pic.w + 32, pic.h + 32);
  g.shadowColor = 'transparent';
  g.drawImage(stage.renderer.domElement, 0, 0, pic.w, pic.h);
  k.line(`M0,0H${pic.w}V${pic.h}H0Z`, 3, PETROL);
  for (const [x, y, a] of [[-26, -26, 0], [pic.w + 26, -26, 90], [pic.w + 26, pic.h + 26, 180], [-26, pic.h + 26, 270]] as const) {
    g.save();
    g.translate(x, y);
    g.rotate((a * Math.PI) / 180);
    k.shape('M0,0H96L0,96Z', MADDER, 0).line('M12,12H66M12,12V66', 3, '#fdf9ee');
    g.restore();
  }
  g.restore();
  stage.renderer.setPixelRatio(before.ratio);
  stage.renderer.setSize(before.width, before.height, false);
  Object.assign(stage, { width: before.width, height: before.height, view: before.view });
  stage.render();

  // Under it, in two rows, the fallen of both houses: Morning first, in the order they were put to bed.
  const base = 1330;
  k.line(`M84,${base + 78}H1116`, 3, PETROL).line(`M84,${base + 86}H1116`, 1.4, PETROL);
  g.save();
  g.translate(W / 2, base + 62);
  g.scale(1.55, 1.55);
  k.shape('M-30,0L-38,-38L-18,-22L0,-52L18,-22L38,-38L30,0Q0,8 -30,0Z', STRAW, 3);
  for (const x of [-38, 0, 38]) k.oval(x, x ? -42 : -57, 5.5, 5.5, MADDER, 2.2);
  k.line('M-28,-8Q0,0 28,-8', 2);
  g.restore();
  for (const color of ['w', 'b'] as const) {
    const list = truth.past.filter((b) => b.capture && b.victim!.color === color);
    const side = color === 'w' ? -1 : 1;
    const room = 400;
    const back = list.slice(0, Math.ceil(list.length / 2));
    const rows = list.length > 6 ? [back, list.slice(back.length)] : [list];
    rows.forEach((row, j) => {
      const size = list.length > 6 ? 0.86 : 1.12;
      const step = Math.min(92, room / Math.max(1, row.length));
      row.forEach((b, i) => {
        const r = rng(b.capture!.id);
        g.save();
        g.translate(W / 2 + side * (132 + step * (i + 0.5) + (j ? step * 0.3 : 0)), rows.length > 1 ? base - 38 + j * 98 : base + 58);
        g.rotate((r() - 0.5) * 0.14);
        g.scale(size, size);
        portrait(new Ink(g), color, b.capture!.type, 'abcdefgh'.indexOf(b.capture!.id[2]!) % 4);
        g.restore();
      });
    });
    if (!list.length) k.line(`M${W / 2 + side * 150},${base + 30}h${side * 260}`, 2, SAGE);
  }
  fibres(g, W, H);
  return c;
}
