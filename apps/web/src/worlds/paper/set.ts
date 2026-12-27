/**
 * The place: a book on a dark table under one lamp. Everything here is in the reader's space: +z is
 * towards the reader, whichever army they lead. `open` drives the whole mechanism, 0 = closed, 1 = flat.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, Mesh,
  MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping, SpotLight, SRGBColorSpace, Vector3, type Scene as Scene3,
} from 'three';
import { clamp, rng } from '../kit/timeline';
import { fibres, type Deck, type Slip } from './cards';
import { cutProps } from './props';
import { hem, Ink, MADDER, MIST, PAPER, PETROL, SAGE, SLATE, STRAW } from './ink';

export const W = 6.1;
export const FAR = -6.5;
export const NEAR = 5.7;
export const TABLE = -0.5;
export const LAMP = new Vector3(-8.5, 11.5, 4.2);
const LIGHT = 5.2;
const SKY = 1.9;
const PAGE = '#e0d9c8';
const D = NEAR - FAR;
/** The one face printed in the book. The app loads it, regular only, before create(): no bold, no italic here. */
const FACE = "'Sorts Mill Goudy', Georgia, serif";

const canvasOf = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  return [c, c.getContext('2d', { willReadFrequently: true, alpha: false })!] as const;
};
const textureOf = (c: HTMLCanvasElement, anisotropy = 8) => Object.assign(new CanvasTexture(c), { colorSpace: SRGBColorSpace, anisotropy });

// ------------------------------------------------------------------------------------------- the cards
/** Left: the Morning wing, all domes. Right: the Evening wing, all spires. One castle, torn by a quarrel. */
function castle(k: Ink) {
  const window = (x: number, y: number, w: number, h: number, dark: boolean) =>
    dark ? k.shape(`M${x - w},${y}L${x - w},${y - h}L${x},${y - h - w * 1.6}L${x + w},${y - h}L${x + w},${y}Z`, STRAW, 2, PETROL)
      : k.shape(`M${x - w},${y}L${x - w},${y - h}Q${x},${y - h - w * 2} ${x + w},${y - h}L${x + w},${y}Z`, SLATE, 2.4);
  const wall = (x0: number, x1: number, h: number, dark: boolean, fill: string) => {
    const n = Math.max(2, Math.round((x1 - x0) / 16));
    const s = (x1 - x0) / n;
    let d = `M${x0},140L${x0},${-h}`;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * s;
      d += dark ? `L${a + s / 2},${-h - 12}L${a + s},${-h}` : `L${a},${-h - 9}L${a + s * 0.55},${-h - 9}L${a + s * 0.55},${-h}L${a + s},${-h}`;
    }
    k.shape(`${d}L${x1},140Z`, fill, 3, dark ? MIST : PETROL);
  };
  const tower = (x: number, w: number, h: number, dark: boolean, fill: string, roof: string) => {
    k.shape(`M${x - w},140L${x - w},${-h}L${x + w},${-h}L${x + w},140Z`, fill, 3, dark ? MIST : PETROL);
    if (dark) {
      k.hatch(`M${x},140L${x},${-h}L${x + w},${-h}L${x + w},140Z`, 6, -0.9, 1.2, PETROL, 520);
      k.shape(`M${x - w - 9},${-h}L${x},${-h - w * 3.6}L${x + w + 9},${-h}L${x + w * 0.5},${-h + 7}L${x},${-h}L${x - w * 0.5},${-h + 7}Z`, roof, 3, MIST);
      k.line(`M${x},${-h - w * 3.6}v-20`, 3, PETROL).shape(`M${x},${-h - w * 3.6 - 22}l24,8l-24,8Z`, MADDER, 2, PETROL);
    } else {
      k.hatch(`M${x + w * 0.3},140L${x + w * 0.3},${-h}L${x + w},${-h}L${x + w},140Z`, 6, -0.9, 1.1, SAGE, 520);
      k.shape(`M${x - w - 7},${-h}C${x - w * 1.9},${-h - w * 1.4} ${x - w * 0.4},${-h - w * 1.9} ${x},${-h - w * 2.7}C${x + w * 0.4},${-h - w * 1.9} ${x + w * 1.9},${-h - w * 1.4} ${x + w + 7},${-h}Z`, roof, 3);
      k.line(`M${x - w * 0.6},${-h - 5}Q${x - w * 0.9},${-h - w * 1.3} ${x - 2},${-h - w * 2.3}M${x + w * 0.6},${-h - 5}Q${x + w * 0.9},${-h - w * 1.3} ${x + 2},${-h - w * 2.3}`, 1.8);
      k.oval(x, -h - w * 2.7 - 7, 6, 6, STRAW, 2.4);
    }
    window(x, -h + 48, w * 0.32, 18, dark);
    if (h > 170) window(x, -h + 108, w * 0.32, 18, dark);
  };
  k.pen = PETROL;
  wall(-400, -300, 62, false, PAPER);
  wall(-300, -60, 104, false, PAPER);
  tower(-340, 25, 118, false, PAPER, MADDER);
  tower(-236, 32, 172, false, PAPER, STRAW);
  tower(-140, 27, 222, false, PAPER, MADDER);
  wall(300, 400, 62, true, SLATE);
  wall(60, 300, 104, true, SLATE);
  tower(340, 23, 128, true, SLATE, PETROL);
  tower(236, 30, 160, true, SLATE, MADDER);
  tower(140, 25, 218, true, SLATE, PETROL);
  // The keep they share, half and half.
  k.g.save();
  k.g.beginPath();
  k.g.rect(-90, -500, 90, 700);
  k.g.clip();
  wall(-66, 66, 268, false, PAPER);
  k.shape('M-40,140L-40,-40Q0,-120 40,-40L40,140Z', MADDER, 3.4);
  window(-36, -150, 9, 30, false);
  window(-36, -214, 9, 22, false);
  k.g.restore();
  k.g.save();
  k.g.beginPath();
  k.g.rect(0, -500, 90, 700);
  k.g.clip();
  wall(-66, 66, 268, true, SLATE);
  k.shape('M-40,140L-40,-44L0,-96L40,-44L40,140Z', PETROL, 3, MIST);
  window(36, -150, 9, 30, true);
  window(36, -214, 9, 22, true);
  k.g.restore();
}
/** Round trees for one house, firs for the other. */
function grove(k: Ink) {
  k.pen = PETROL;
  k.shape(`M-560,120L-560,-22${hem(-560, 0, -26, 18, -7, false)}L0,120Z`, SAGE, 3);
  k.shape(`M0,120L0,-26${hem(0, 560, -22, 24, -15, true)}L560,120Z`, SLATE, 3, MIST);
  const r = rng('grove');
  for (const [x, h] of [[-505, 74], [-436, 110], [-372, 66], [-300, 92], [-214, 60]] as const) {
    k.line(`M${x},-20v${-h * 0.5}`, 6);
    for (const [dx, dy, s] of [[-0.24, 0.62, 0.27], [0.24, 0.64, 0.26], [0, 0.9, 0.3]] as const) k.oval(x + dx * h, -20 - dy * h, s * h, s * h, r() < 0.4 ? STRAW : PAPER, 3);
    k.oval(x - 5, -20 - h * 0.78, 4, 4, MADDER, 0).oval(x + 10, -20 - h * 0.6, 4, 4, MADDER, 0).oval(x + 3, -20 - h * 1.02, 4, 4, MADDER, 0);
  }
  for (const [x, h] of [[505, 100], [440, 134], [378, 84], [304, 116], [220, 78]] as const) {
    k.shape(`M${x - 4},0L${x - 4},${-h * 0.3}L${x - h * 0.27},${-h * 0.3}L${x - h * 0.1},${-h * 0.58}L${x - h * 0.2},${-h * 0.58}L${x - h * 0.06},${-h * 0.86}L${x - h * 0.12},${-h * 0.86}L${x},${-h * 1.2}L${x + h * 0.12},${-h * 0.86}L${x + h * 0.06},${-h * 0.86}L${x + h * 0.2},${-h * 0.58}L${x + h * 0.1},${-h * 0.58}L${x + h * 0.27},${-h * 0.3}L${x + 4},${-h * 0.3}L${x + 4},0Z`, PETROL, 2.6, MIST);
  }
}
const crown = (k: Ink) => {
  k.shape('M-30,0L-38,-38L-18,-22L0,-52L18,-22L38,-38L30,0Q0,8 -30,0Z', STRAW, 3);
  for (const x of [-38, 0, 38]) k.oval(x, x ? -42 : -57, 5.5, 5.5, MADDER, 2.2);
  k.line('M-28,-8Q0,0 28,-8', 2);
};
/** One wheel, a sun and a moon, turned by the length of the game. */
const wheel = (k: Ink) => {
  k.oval(0, 0, 150, 150, SAGE, 3.4);
  k.g.save();
  k.g.beginPath();
  k.g.arc(0, 0, 148, 0, 7);
  k.g.clip();
  k.shape('M-160,0H160V160H-160Z', PETROL, 0);
  k.hatch('M-160,-160H160V0H-160Z', 7, 0, 1.1, PAPER, 160);
  k.g.restore();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const p = (r: number, b: number) => `${Math.cos(b) * r},${-76 + Math.sin(b) * r}`;
    if (i % 2) k.line(`M${p(47, a)}L${p(60, a)}`, 4, MADDER);
    else k.shape(`M${p(44, a - 0.17)}L${p(68, a)}L${p(44, a + 0.17)}Z`, STRAW, 2.4, PETROL);
  }
  k.oval(0, -76, 42, 42, STRAW, 3.2, PETROL);
  k.line('M-20,-82q7,-8 14,0M8,-82q7,-8 14,0M-14,-64q14,13 28,0', 3, PETROL).dots(-24, -66, 7).dots(24, -66, 7);
  k.shape('M22,42a46,46 0 1,0 0,72a54,54 0 0,1 0,-72Z', MIST, 3, PETROL).line('M-22,74q6,5 12,0M-12,92q8,6 14,-1', 2.6, PETROL);
  for (const [x, y] of [[62, 42], [82, 84], [40, 74], [-84, 40], [-96, 78], [-62, 118], [56, 118], [108, 40]] as const) k.shape(`M${x},${y - 8}l2.6,5.4l5.4,2.6l-5.4,2.6l-2.6,5.4l-2.6,-5.4l-5.4,-2.6l5.4,-2.6Z`, STRAW, 0);
  k.brad(0, 0, 11);
};
const cloud = (seed: number) => (k: Ink) => {
  const s = seed ? 1 : -1;
  k.shape(`M-70,10C-92,8 -92,-22 -66,-22C-62,-46 -24,-52 ${-8 * s},-34C6,-54 48,-48 50,-24C80,-26 84,8 60,10Z`, seed === 1 ? MIST : PAPER, 3, PETROL);
  k.line('M-54,-4q10,-14 24,-6M-10,-8q12,-16 30,-6M34,0q9,-10 20,-4', 2, SAGE);
  k.oval(-34, -26, 2.6, 2.6, PETROL, 0).oval(34, -28, 2.6, 2.6, PETROL, 0);
};
const topiary = (k: Ink) => {
  k.line('M0,0V-70', 7).oval(0, -48, 25, 22, PAPER, 3).oval(0, -92, 20, 18, STRAW, 3).oval(0, -124, 12, 12, PAPER, 3);
  for (const [x, y] of [[-10, -52], [8, -42], [6, -94], [-8, -88], [1, -124]] as const) k.oval(x, y, 3, 3, MADDER, 0);
};
const fir = (k: Ink) => {
  k.pen = MIST;
  k.shape('M-5,0V-22H-34L-14,-56H-26L-8,-92H-18L0,-140L18,-92H8L26,-56H14L34,-22H5V0Z', PETROL, 2.8).line('M0,-120V-30M0,-44l14,10M0,-78l9,8M0,-44l-14,10M0,-78l-9,8', 1.6);
};
const strip = (moon: boolean) => (k: Ink) => {
  const d = 'M-28,-250L-28,-10Q-28,0 -18,0H18Q28,0 28,-10V-250Z';
  k.shape(d, moon ? PETROL : PAPER, 0);
  k.hatch('M-28,-250H28V-66H-28Z', 7, moon ? 0.785 : -0.785, 2.6, moon ? SLATE : STRAW, 270).line('M-28,-66H28', 2.4, MADDER).line(d, 3, moon ? MIST : PETROL);
  if (moon) k.shape('M9,-54a20,20 0 1,0 0,32a24,24 0 0,1 0,-32Z', MIST, 0);
  else {
    k.oval(0, -38, 12, 12, STRAW, 2.4);
    for (let i = 0; i < 8; i++) k.line(`M${Math.cos(i * 0.785) * 16},${-38 + Math.sin(i * 0.785) * 16}l${Math.cos(i * 0.785) * 6},${Math.sin(i * 0.785) * 6}`, 2.4, MADDER);
  }
  k.line('M-12,-16L0,-8L12,-16', 3, moon ? MIST : PETROL);
};
/** The stagehand: a white cotton glove, a black sleeve. Finger and thumb make an O and meet at (0, 0). */
const COTTON = '#fffdf4';
const glove = (k: Ink) => {
  // Three fingers curled out of the way, each behind the other, then the palm.
  for (const [x, y] of [[-52, -92], [-39, -80], [-25, -74]] as const) k.shape(`M${x - 11},-150L${x - 11},${y}Q${x - 9},${y + 13} ${x + 1},${y + 13}Q${x + 11},${y + 12} ${x + 12},${y}L${x + 13},-150Z`, COTTON, 3.2);
  k.shape('M-46,-250L-50,-228C-62,-196 -66,-170 -62,-134Q-30,-118 -2,-128L36,-122C52,-150 54,-190 48,-228L46,-250Z', COTTON, 3.4);
  k.line('M-22,-214L-25,-172M2,-216L2,-170M26,-214L29,-174', 2.4).line('M-60,-140Q-52,-126 -40,-128Q-32,-120 -20,-124', 2.2);
  // The index finger, bowed like a bracket, with the crease of its knuckle.
  k.shape('M-18,-138C-28,-112 -28,-70 -16,-34C-11,-17 -8,-6 -5,0Q2,4 5,-4C7,-14 2,-26 1,-42C-1,-70 4,-98 12,-128Z', COTTON, 3.2);
  k.line('M-24,-86q7,4 14,1M-23,-79q6,3 11,1', 1.8);
  k.shape('M-52,-256L-56,-230Q0,-218 55,-230L52,-256Q0,-246 -52,-256Z', PAPER, 3).brad(32, -240, 6);
};
const thumb = (k: Ink) => k.shape('M22,-150C44,-150 60,-128 56,-98C53,-64 34,-28 12,-3Q4,6 0,-2C-2,-10 8,-24 17,-42C27,-62 30,-82 26,-100C16,-108 12,-134 22,-150Z', COTTON, 3.2).line('M49,-88q-8,0 -13,-5M46,-79q-7,0 -10,-4', 1.8).line('M10,-16q4,1 6,4', 1.6);

/** What the maker left on the table. */
const scissors = (k: Ink) => {
  const blade = (s: number) => {
    k.shape(`M${-6 * s},6C${-16 * s},-60 ${-9 * s},-150 ${3 * s},-214C${11 * s},-150 ${12 * s},-60 ${7 * s},6Z`, '#aeb9b8', 2.4).line(`M${2 * s},-196C${5 * s},-130 ${4 * s},-70 ${1 * s},-10`, 1.4);
    k.line(`M${2 * s},0C${8 * s},34 ${14 * s},46 ${24 * s},62`, 15, PETROL);
    k.g.save();
    k.g.translate(34 * s, 98);
    k.g.rotate(-0.35 * s);
    k.oval(0, 0, 21, 38, undefined, 13, PETROL);
    k.g.restore();
  };
  k.g.save();
  k.g.rotate(-0.09);
  blade(-1);
  k.g.restore();
  blade(1);
  k.brad(0, 0, 7);
};
const half = (s: number) => (k: Ink) => {
  k.shape(`M${-6 * s},6C${-16 * s},-60 ${-9 * s},-150 ${3 * s},-214C${11 * s},-150 ${12 * s},-60 ${7 * s},6Z`, '#aeb9b8', 2.4).line(`M${2 * s},-196C${5 * s},-130 ${4 * s},-70 ${1 * s},-10`, 1.4);
  k.line(`M${2 * s},0C${8 * s},34 ${14 * s},46 ${24 * s},62`, 15, PETROL).oval(34 * s, 92, 20, 32, undefined, 13, PETROL).brad(0, 0, 7);
};
const offcuts: ((k: Ink) => void)[] = [
  (k) => k.shape('M-40,10L-26,-14L-14,8L0,-16L12,6L28,-18L42,4L30,18L-34,22Z', PAPER, 0),
  (k) => k.shape('M-30,16L4,-30L34,20Z', PETROL, 0),
  (k) => k.shape('M-60,4Q-30,-22 0,-4T62,-10L60,4Q30,10 2,8T-58,16Z', STRAW, 0),
  (k) => k.shape('M-24,-20L22,-26L30,18L-18,26Z', MADDER, 0),
];

export function cutScenery(deck: Deck, prints: Deck) {
  const halves = (name: string, box: [number, number, number, number], draw: (k: Ink) => void, res: number) => {
    deck.add(`${name}L`, { draw, box: [box[0], box[1], 12, box[3]], res, side: 'left', thick: 0.05, margin: 4 });
    deck.add(`${name}R`, { draw, box: [-12, box[1], box[2], box[3]], res, side: 'right', thick: 0.05, margin: 4 });
  };
  halves('castle', [-404, -360, 404, 142], castle, 1.15);
  halves('grove', [-564, -190, 564, 122], grove, 0.9);
  halves('crown', [-48, -70, 48, 12], crown, 1.8);
  deck.add('wheel', { draw: wheel, box: [-156, -156, 156, 156], res: 1.2, margin: 5 });
  for (const i of [0, 1, 2]) deck.add(`cloud${i}`, { draw: cloud(i), box: [-100, -64, 100, 20], res: 1.1, margin: 5 });
  deck.add('topiary', { draw: topiary, box: [-34, -144, 34, 6], res: 1.3 });
  deck.add('fir', { draw: fir, box: [-44, -150, 44, 6], res: 1.3 });
  deck.add('stripW', { draw: strip(false), box: [-40, -256, 40, 6], res: 1.4 });
  deck.add('stripB', { draw: strip(true), box: [-40, -256, 40, 6], res: 1.4 });
  deck.add('glove', { draw: glove, box: [-74, -270, 70, 10], res: 1.6, margin: 1.6 });
  deck.add('sleeve', { draw: (k) => k.shape('M-50,-232L-62,-1150H62L48,-232Z', '#16242d', 0).line('M-30,-240L-36,-1140M44,-240L55,-1140', 2, SLATE), box: [-70, -1160, 70, -220], res: 0.5, margin: 2 });
  deck.add('thumb', { draw: thumb, box: [-20, -160, 66, 14], res: 1.6, margin: 1.6 });
  deck.add('scissors', { draw: scissors, box: [-80, -224, 80, 150], margin: 0.6, thick: 0.07, res: 1.2 });
  deck.add('bladeL', { draw: half(-1), box: [-64, -224, 24, 140], margin: 0.6, thick: 0.05, res: 1.2 });
  deck.add('bladeR', { draw: half(1), box: [-24, -224, 64, 140], margin: 0.6, thick: 0.05, res: 1.2 });
  offcuts.forEach((draw, i) => deck.add(`offcut${i}`, { draw, box: [-66, -34, 66, 30], margin: 2, res: 1 }));
  // The dark squares are cut by hand and pasted on, no two the same.
  const r = rng('squares');
  for (let i = 0; i < 4; i++) {
    const j = () => (r() - 0.5) * 2.4;
    const d = `M${-47 + j()},${-47 + j()}L${j() * 4},${-47 + j() * 0.6}L${47 + j()},${-47 + j()}L${47 + j()},${47 + j()}L${j() * 4},${47 + j() * 0.6}L${-47 + j()},${47 + j()}Z`;
    deck.add(`square${i}`, { draw: (k) => k.shape(d, '#7f9a99', 0).hatch(d, 5.2, 0.78 + i * 1.57, 1.1, '#6f8c8d'), box: [-50, -50, 50, 50], margin: 1.5, thick: 0.02, res: 1.2 });
  }
  cutProps(deck, prints);
  // Marks: a pasted frame, punched dots, photo corners, a warning star.
  deck.add('patch', { draw: (k) => k.shape('M-45,-45H45V45H-45Z', MADDER, 0).line('M-39,-39H39V39H-39Z', 2, PAPER), box: [-48, -48, 48, 48], margin: 1.5, thick: 0.02, res: 1.2 });
  deck.add('dot', { draw: (k) => k.oval(0, 0, 12, 12, MADDER, 0), box: [-15, -15, 15, 15], margin: 2.6, thick: 0.05, res: 1.4 });
  deck.add('corner', { draw: (k) => k.shape('M-46,-46H-12L-46,-12Z', MADDER, 0).line('M-41,-41H-22M-41,-41V-22', 2, PAPER), box: [-50, -50, 0, 0], margin: 2.4, thick: 0.05, res: 1.4 });
  deck.add('alarm', {
    draw: (k) => {
      let d = '';
      for (let i = 0; i < 24; i++) d += `${i ? 'L' : 'M'}${Math.cos(i * 0.2618) * (i % 2 ? 50 : 73)},${Math.sin(i * 0.2618) * (i % 2 ? 50 : 73)}`;
      k.shape(`${d}Z`, MADDER, 0).oval(0, 0, 41, 41, undefined, 2.4, PAPER);
    },
    box: [-76, -76, 76, 76], margin: 2.4, thick: 0.03, res: 1,
  });
  // Pencil and wear, printed straight on the page.
  const flat = (name: string, box: [number, number, number, number], draw: (k: Ink) => void) => prints.add(name, { draw, box, res: 1.5, decal: true });
  flat('shade', [-50, -20, 50, 20], (k) => {
    k.g.scale(1, 0.32);
    const g = k.g.createRadialGradient(0, 0, 4, 0, 0, 48);
    g.addColorStop(0, 'rgba(22,30,36,.62)');
    g.addColorStop(0.45, 'rgba(22,30,36,.34)');
    g.addColorStop(1, 'rgba(22,30,36,0)');
    k.g.fillStyle = g;
    k.g.fillRect(-50, -60, 100, 120);
  });
  flat('cutline', [-50, -50, 50, 50], (k) => {
    k.g.setLineDash([7, 5.5]);
    k.g.strokeStyle = 'rgba(29,51,64,.82)';
    k.g.lineWidth = 2.6;
    k.g.strokeRect(-43, -43, 86, 86);
  });
  flat('pencil', [-50, -50, 50, 50], (k) => {
    for (const o of [0, 1.6]) k.line(`M${-45 + o},-44L45,${-45 + o}L${44 + o * 0.5},45L-45,${44 + o}Z`, 1.7, 'rgba(29,51,64,.75)');
  });
  flat('crease', [-50, -50, 50, 50], (k) => {
    const g = k.g;
    for (const [a, l] of [[0.62, 47], [2.02, 40]] as const) {
      g.save();
      g.rotate(a);
      for (const [y, c] of [[-1.1, 'rgba(255,252,240,.75)'], [0.5, 'rgba(29,51,64,.5)']] as const) {
        g.strokeStyle = c;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(-l, y);
        g.quadraticCurveTo(-l * 0.2, y + 2.4, l, y - 1);
        g.stroke();
      }
      g.restore();
    }
  });
}

// ------------------------------------------------------------------------------------------- the pages
/** Prints the spread. `flipped` only changes the letters round the board. */
function printPages(c: HTMLCanvasElement, g: CanvasRenderingContext2D, flipped: boolean) {
  const s = c.width / (2 * W);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PAGE;
  g.fillRect(0, 0, c.width, c.height);
  // Drawing units again, origin at the middle of the board.
  g.setTransform(s / 100, 0, 0, s / 100, W * s, -FAR * s);
  const k = new Ink(g);
  k.shape('M-400,-400H400V400H-400Z', '#ded7c6', 0);
  k.line('M-406,-406H406V406H-406Z', 3).line('M-416,-416H416V438H-416Z', 1.4);
  const r = rng('meadow');
  for (let i = 0; i < 420; i++) {
    const x = (r() - 0.5) * 1180;
    const y = -640 + r() * 210;
    k.line(`M${x},${y}l${(r() - 0.5) * 5},${-5 - r() * 7}`, 1.4, SAGE);
  }
  // Morning's suns down the left margin, Evening's moons down the right.
  for (let i = 0; i < 9; i++) {
    const y = -350 + i * 88;
    k.oval(-444, y, 5, 5, MADDER, 0).shape(`M447,${y - 7}a7.5,7.5 0 1,0 0,14a9,9 0 0,1 0,-14Z`, SLATE, 0);
    k.line(`M-444,${y + 16}v52M444,${y + 16}v52`, 1.2, SAGE);
  }
  g.fillStyle = PETROL;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `25px ${FACE}`;
  for (let i = 0; i < 8; i++) {
    g.fillText('abcdefgh'[flipped ? 7 - i : i]!, -350 + i * 100, 422);
    g.fillText(String(flipped ? i + 1 : 8 - i), -411, -350 + i * 100);
  }
  // Not wider than the squares above it, or a phone cuts it off.
  g.font = `28px ${FACE}`;
  g.fillText('Once there was one paper crown,', -207, 480, 384);
  g.fillText('and two who had measured for it.', 207, 480, 384);
  // The slots of the two pull strips.
  for (const x of [-205, 205]) k.line(`M${x - 36},506h72`, 4, PETROL).line(`M${x - 36},510h72`, 2, PAPER);
  // Age: the gutter is darker, the corners are thumbed.
  const edge = g.createLinearGradient(-60, 0, 60, 0);
  edge.addColorStop(0, 'rgba(60,45,30,0)');
  edge.addColorStop(0.5, 'rgba(60,45,30,.4)');
  edge.addColorStop(1, 'rgba(60,45,30,0)');
  g.fillStyle = edge;
  g.fillRect(-60, -700, 120, 1400);
  fibres(g, c.width, c.height, 1);
}
function printCover(): HTMLCanvasElement {
  const [c, g] = canvasOf(640, 1280);
  g.fillStyle = '#7d2f26';
  g.fillRect(0, 0, 640, 1280);
  g.strokeStyle = 'rgba(0,0,0,.12)';
  for (let i = 0; i < 1280; i += 4) g.strokeRect(-2, i, 644, 1);
  const k = new Ink(g);
  k.line('M34,34H606V1246H34Z', 5, STRAW).line('M50,50H590V1230H50Z', 2, STRAW);
  g.save();
  g.translate(320, 470);
  // The title window is cut through the board; paper shows behind it.
  k.oval(0, 0, 196, 196, PAPER, 6, STRAW);
  g.save();
  g.translate(0, 72);
  g.scale(3.5, 3.5);
  crown(k);
  g.restore();
  g.restore();
  g.fillStyle = PAPER;
  g.textAlign = 'center';
  g.font = `102px ${FACE}`;
  g.fillText('The Paper', 320, 800);
  g.fillText('Crown', 320, 900);
  g.font = `42px ${FACE}`;
  g.fillText('a quarrel in two houses', 320, 990);
  fibres(g, 640, 1280);
  return c;
}

const NIGHT_LAMP = new Color('#ffe3bd');
const NIGHT_SKY = new Color('#86a0d0');
export class Book {
  readonly root = new Group();
  readonly lamp = new SpotLight('#fff3e3', LIGHT, 60, 0.74, 0.75, 0);
  private readonly sky = new HemisphereLight('#c3d0da', '#7a6a58', SKY);
  private readonly slide = new Group();
  private readonly left = new Group();
  private readonly strings: LineSegments;
  private readonly pageCanvas;
  private pageMap: CanvasTexture;
  private folds: { name: string; l: Slip; r: Slip; z: number; angle: number; tilt: number; up: number; tall: number }[] = [];
  /** `wob` tips a tree, in radians. */
  readonly flaps: { slip: Slip; x: number; z: number; size: number; late: number; wob: number }[] = [];
  /** `drop` 0 hangs, 1 lies on the table with its string cut; `push` is a finger in its side. */
  readonly clouds: { slip: Slip; x: number; y: number; z: number; size: number; drop: number; push: number }[] = [];
  private wheel: Slip;
  private readonly windows: Slip;
  /** The table's own scissors, for hands that cannot leave them alone. */
  readonly shears: { l: Slip; r: Slip; open: number };
  /** The crown hangs on the keep until the ending takes it down. */
  crowned = true;
  crownSwing = 0;
  /** How much the castle has suffered, 0..1; the same for both halves. */
  wear = 0;
  /** How late it is in the story, 0 morning .. 1 night: lamplight, and Evening's windows. */
  late = 0;
  /** Knocked: somebody holds a candle to every window, 0..1. */
  peek = 0;
  /** A finger in the wood behind the page: how far each half leans, in radians. */
  rustle = { l: 0, r: 0 };
  /** The maker's scraps. `hop` 0..1..0 is one jump. */
  readonly scraps: { slip: Slip; x: number; z: number; turn: number; hop: number }[] = [];
  /** A finger on the sky wheel. */
  spin = 0;
  /** The film has closed the book; whatever lies on the squares is between the pages. */
  shut = false;
  /** 1: only a small circle of lamplight is left, for a king by himself. */
  lonely = 0;
  strips: { w: Slip; b: Slip };
  /** Everything that moves by itself. */
  open = 1;
  up = 1;
  sky01 = 1;
  turn = 0;
  pulled = { w: 1, b: 1 };
  sway = 0;
  /** The lamp hangs on a cord; a blow makes every shadow shiver. */
  swing = 0;
  light = 1;
  /** The page under x: the left page swings while the book opens. */
  readonly page = { left: new Matrix4(), right: new Matrix4() };
  private flipped: boolean | undefined;

  constructor(scene: Scene3, deck: Deck) {
    scene.add(this.root);
    this.root.add(this.slide, this.lamp, this.lamp.target, this.sky);
    this.lamp.target.position.set(0.2, 0, 0.1);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.camera.near = 5;
    this.lamp.shadow.camera.far = 30;
    this.lamp.shadow.radius = 2.2;
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.normalBias = 0.02;

    this.pageCanvas = canvasOf(2048, 2048);
    this.pageMap = textureOf(this.pageCanvas[0]);
    const paper = new MeshLambertMaterial({ map: this.pageMap });
    const [ec, eg] = canvasOf(8, 64);
    for (let y = 0; y < 64; y++) {
      eg.fillStyle = y % 5 < 2 ? '#b5a88f' : y % 3 ? '#e4d9c1' : '#cfc3aa';
      eg.fillRect(0, y, 8, 1);
    }
    const edges = new MeshLambertMaterial({ map: textureOf(ec) });
    const cloth = new MeshLambertMaterial({ color: '#6e2a22' });
    const coverMap = new MeshLambertMaterial({ map: textureOf(printCover()) });
    const put = (parent: Object3D, m: Mesh, x = 0, y = 0, z = 0) => {
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    this.slide.add(this.left);
    const mid = (FAR + NEAR) / 2;
    for (const side of [-1, 1]) {
      const to = side < 0 ? this.left : this.slide;
      put(to, new Mesh(leaf(side), paper)).castShadow = false;
      put(to, new Mesh(new BoxGeometry(W - 0.3, 0.4, D - 0.02), edges), side * (W / 2 + 0.14), -0.212, mid);
      put(to, new Mesh(new BoxGeometry(0.34, 0.3, D - 0.02), edges), side * 0.17, -0.27, mid);
      put(to, new Mesh(new BoxGeometry(W + 0.16, 0.07, D + 0.36), cloth), side * (W / 2 + 0.08), -0.455, mid);
    }
    const front = put(this.left, new Mesh(new PlaneGeometry(W + 0.16, D + 0.36), coverMap), -(W / 2 + 0.08), -0.492, mid);
    front.rotation.set(Math.PI / 2, 0, Math.PI);
    front.castShadow = false;

    const [tc, tg] = canvasOf(512, 512);
    tg.fillStyle = '#4a3c39';
    tg.fillRect(0, 0, 512, 512);
    const r = rng('table');
    for (let i = 0; i < 260; i++) {
      tg.strokeStyle = `rgba(${r() < 0.5 ? '24,17,20' : '120,96,84'},${0.1 + r() * 0.22})`;
      tg.lineWidth = 0.5 + r() * 2;
      const y = r() * 512;
      tg.beginPath();
      tg.moveTo(0, y);
      tg.bezierCurveTo(170, y + (r() - 0.5) * 14, 340, y + (r() - 0.5) * 14, 512, y);
      tg.stroke();
    }
    for (const y of [2, 172, 342]) {
      tg.fillStyle = 'rgba(6,4,6,.8)';
      tg.fillRect(0, y, 512, 2.4);
    }
    const wood = textureOf(tc);
    wood.wrapS = wood.wrapT = RepeatWrapping;
    wood.repeat.set(4, 6);
    const table = put(this.root, new Mesh(new PlaneGeometry(56, 56), new MeshLambertMaterial({ map: wood })), 0, TABLE, 0);
    table.rotation.x = -Math.PI / 2;
    table.castShadow = false;

    const fold = (name: string, z: number, angle: number, tilt: number, up = 0, tall = 1) => this.folds.push({ name, l: deck.deal(`${name}L`), r: deck.deal(`${name}R`), z, angle, tilt, up, tall });
    fold('castle', -5.0, -0.3, 0.42, 0, 0.84);
    fold('grove', -4.55, -0.1, 0.4);
    fold('crown', -4.96, -0.3, 0.42, 2.34);
    this.windows = deck.deal('windows');
    this.wheel = deck.deal('wheel');
    for (const [x, z, size] of [[5.15, -3.2, 1], [5.45, -1.2, 0.86], [5.2, 0.9, 1.1], [5.5, 2.9, 0.9]] as const) {
      this.flaps.push({ slip: deck.deal('topiary'), x: -x, z, size, late: z, wob: 0 }, { slip: deck.deal('fir'), x, z: z + 0.3, size, late: z + 0.5, wob: 0 });
    }
    [[-2.9, 2.75, -5.1, 0.95], [2.5, 3.0, -5.2, 1.05], [4.6, 2.2, -4.9, 0.8]].forEach(([x, y, z, size], i) => this.clouds.push({ slip: deck.deal(`cloud${i}`), x: x!, y: y!, z: z!, size: size!, drop: 0, push: 0 }));
    this.strips = { w: deck.deal('stripW'), b: deck.deal('stripB') };
    // The maker has only just got up from the table.
    const lay = (name: string, x: number, z: number, turn: number, size = 1) => deck.deal(name).m.makeRotationY(turn).multiply(new Matrix4().makeRotationX(-Math.PI / 2)).scale(new Vector3(size, size, 1)).setPosition(x, TABLE + 0.04, z);
    lay('scissors', -3.35, 8.6, 0.62, 1.05);
    this.shears = { l: deck.deal('bladeL'), r: deck.deal('bladeR'), open: 0.12 };
    for (const [i, x, z, a] of [[0, -0.9, 6.75, 0.3], [1, 0.8, 7.0, 2], [3, 3.7, 7.1, 0.5], [2, 7.3, 6.3, 0.2], [0, 8.8, 7.2, 1.4], [1, 1.9, 8.3, 0.7]] as const) this.scraps.push({ slip: deck.deal(`offcut${i}`), x, z, turn: a, hop: 0 });
    const thread = new BufferGeometry();
    thread.setAttribute('position', new BufferAttribute(new Float32Array(this.clouds.length * 12), 3));
    this.strings = new LineSegments(thread, new LineBasicMaterial({ color: '#b9b4a6', transparent: true, opacity: 0.55 }));
    this.strings.frustumCulled = false;
    this.root.add(this.strings);
  }

  face(flipped: boolean) {
    if (this.flipped === flipped) return;
    this.flipped = flipped;
    this.root.rotation.y = flipped ? Math.PI : 0;
    printPages(...this.pageCanvas, flipped);
    this.pageMap.needsUpdate = true;
  }

  /** Works out every hinge from `open`: nothing here is stretched, the paper only turns. */
  update() {
    const phi = Math.PI * clamp(this.open);
    const slide = (-W / 2) * (1 - clamp(this.open * 1.25));
    this.slide.position.x = slide;
    this.left.rotation.z = phi - Math.PI;
    this.page.right.makeTranslation(slide, 0, 0);
    this.page.left.makeTranslation(slide, 0, 0).multiply(new Matrix4().makeRotationZ(phi - Math.PI));

    for (const f of this.folds) {
      // A V-fold: two rigid halves, each glued to its own page along a line that leaves the gutter at
      // `angle`. The crease must keep its angle to both glue lines, which gives its height exactly.
      const gr = new Vector3(Math.cos(f.angle), 0, Math.sin(f.angle));
      const gl = new Vector3(Math.cos(phi) * Math.cos(f.angle), Math.sin(phi) * Math.cos(f.angle), Math.sin(f.angle));
      const m = new Vector3(Math.cos(phi / 2), Math.sin(phi / 2), 0);
      const A = Math.cos(f.angle) * Math.cos(phi / 2);
      const B = Math.sin(f.angle);
      const C = -Math.sin(f.tilt) * B;
      const t = Math.atan2(B, A) + Math.acos(clamp(C / Math.hypot(A, B), -1, 1));
      const crease = m.multiplyScalar(Math.cos(t)).add(new Vector3(0, 0, Math.sin(t)));
      for (const [slip, glue, s] of [[f.r, gr, 1], [f.l, gl, -1]] as const) {
        const x = glue.clone().addScaledVector(crease, -glue.dot(crease)).normalize().multiplyScalar(s);
        const z = x.clone().cross(crease);
        slip.m.makeBasis(x, crease, z).setPosition(crease.clone().multiplyScalar(f.up).add(new Vector3(slide, 0, f.z))).scale(new Vector3(1, f.tall, 1));
        slip.on = this.open > 0.02;
        if (f.name === 'castle') {
          // Every quarrel costs the house another ragged strip from the top; it is the same house.
          const n = Math.PI / 2 + s * 0.13;
          Object.assign(slip, this.wear > 0.08 ? { hi: 4.1 - this.wear * 1.75, angle: n, seed: 11 } : { hi: 99 });
          if (s > 0) {
            this.windows.m.copy(slip.m).multiply(new Matrix4().makeTranslation(0, 0, 0.035));
            const lit = Math.max(this.late, this.peek);
            this.windows.on = slip.on && lit > 0.02 && this.open > 0.9;
            Object.assign(this.windows, { hi: slip.hi, angle: slip.angle, seed: slip.seed, shade: 0.5 + lit * 1.25 });
          }
        }
        if (f.name === 'grove') slip.m.multiply(new Matrix4().makeRotationX(s > 0 ? this.rustle.r : this.rustle.l));
        if (f.name === 'crown') {
          slip.on = slip.on && this.crowned;
          if (this.crownSwing) slip.m.multiply(new Matrix4().makeRotationZ(this.crownSwing));
        }
      }
    }
    // The wheel rides on a slider behind the keep and is drawn up by its string.
    const lean = -0.3;
    const rise = -2 + 4.25 * this.up;
    this.wheel.m.makeRotationX(lean).setPosition(0, rise * Math.cos(lean), -5.9 + rise * Math.sin(lean)).multiply(new Matrix4().makeRotationZ(this.turn + this.spin)).scale(new Vector3(0.82, 0.82, 1));
    this.wheel.on = this.open > 0.95;
    for (const f of this.flaps) {
      const late = (f.late + 4) / 9;
      const u = clamp((this.up * 1.5 - late * 0.5) / 1);
      const page = f.x < 0 ? this.page.left : this.page.right;
      f.slip.m.makeRotationX(-(1.53 - 1.13 * u)).multiply(new Matrix4().makeRotationZ(f.wob)).scale(new Vector3(f.size, f.size, 1)).setPosition(f.x, 0.01, f.z).premultiply(page);
      f.slip.on = this.open > 0.05;
    }
    for (const o of this.scraps) o.slip.m.makeRotationY(o.turn + o.hop * 1.1).multiply(new Matrix4().makeRotationX(-Math.PI / 2 + o.hop * 0.9)).scale(new Vector3(0.8, 0.8, 1)).setPosition(o.x, TABLE + 0.04 + o.hop * 0.7, o.z);
    const p = this.strings.geometry.getAttribute('position') as BufferAttribute;
    this.clouds.forEach((c, i) => {
      const a = Math.sin(this.sway + i * 2) * 0.05 + c.push;
      const hang = c.y + (1 - this.sky01) * 7;
      const x = c.x + a * 5 * (1 - c.drop) + (c.x < 0 ? -1.4 : 1.2) * c.drop;
      const y = c.drop >= 1 ? 0.06 : hang + (0.06 - hang) * c.drop;
      const z = c.z + c.drop * 0.75;
      c.slip.m.makeRotationZ(a * (1 - c.drop)).multiply(new Matrix4().makeRotationX(-0.5 - c.drop * 0.9)).scale(new Vector3(c.size, c.size, 1)).setPosition(x, y, z);
      c.slip.on = c.drop > 0 || this.sky01 > 0.02;
      for (const [j, dx] of [-0.34, 0.34].entries()) {
        const at = x + dx * c.size;
        // A cut string hangs where it was cut.
        const low = c.drop > 0 ? c.y + 1.4 : y + 0.26 * c.size;
        p.setXYZ(i * 4 + j * 2, c.drop > 0 ? c.x + dx * c.size + a : at, low, c.z);
        p.setXYZ(i * 4 + j * 2 + 1, c.x + dx * c.size, Math.max(y, c.y) + 14, c.z + 3);
      }
    });
    for (const [slip, k] of [[this.shears.l, 1], [this.shears.r, -1]] as const) slip.m.makeRotationY(-0.75 + k * this.shears.open).multiply(new Matrix4().makeRotationX(-Math.PI / 2)).scale(new Vector3(1.15, 1.15, 1)).setPosition(-7.4, TABLE + (k > 0 ? 0.04 : 0.1), 6.6);
    p.needsUpdate = true;
    this.strings.visible = this.sky01 > 0.02;
    for (const c of ['w', 'b'] as const) {
      const side = c === 'w' ? -1 : 1;
      // Slightly steeper than the page, so that it dives through its slot.
      const z = 5.62 + this.pulled[c] * 0.8;
      this.strips[c].m.makeRotationX(-Math.PI / 2 - 0.1).setPosition(side * 2.05, -0.022 + (z - 5.08) * 0.1, z).premultiply(side < 0 ? this.page.left : this.page.right);
      this.strips[c].on = this.open > 0.05;
    }
    this.lamp.position.set(LAMP.x + this.swing, LAMP.y - this.swing * 0.3, LAMP.z + this.swing * 0.5);
    this.lamp.intensity = LIGHT * this.light * (1 + 0.12 * this.lonely);
    this.lamp.color.set('#fff3e3').lerp(NIGHT_LAMP, this.late);
    this.lamp.angle = 0.74 - 0.38 * this.lonely;
    // The smaller the circle, the softer its edge: nobody ever sees where the light stops.
    this.lamp.penumbra = 0.75 + 0.25 * clamp(this.lonely * 2.5);
    this.sky.color.set('#c3d0da').lerp(NIGHT_SKY, this.late);
    this.sky.intensity = SKY * (0.25 + 0.75 * this.light) * (1 - 0.18 * this.late) * (1 - 0.45 * this.lonely);
  }
}

/** One page: flat under the board, dipping into the gutter. */
function leaf(side: number) {
  const xs = [0, 0.03, 0.06, 0.09, 0.13, 0.18, 0.25, 0.34, W].map((x) => x * side);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  xs.forEach((x, i) => {
    const y = -0.11 * Math.exp(-((x / 0.1) ** 2));
    for (const z of [FAR, NEAR]) {
      pos.push(x, y, z);
      uv.push((x + W) / (2 * W), 1 - (z - FAR) / D);
    }
    if (i) idx.push(...(side > 0 ? [i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1] : [i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1]));
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
