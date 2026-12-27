/** Everything a scene needs besides the cast: boats, darts, tape, tabs, stamps, and one patient pencil. */
import type { Color } from '@chess/core';
import { Matrix4, Vector3 } from 'three';
import { rng } from '../kit/timeline';
import type { Deck, Slip } from './cards';
import type { Figure } from './figure';
import { hem, type Ink, MADDER, MIST, PAPER, PETROL, SAGE, SLATE, STRAW } from './ink';

const RAD = Math.PI / 180;
const T = new Matrix4();
const S = new Vector3();
/** One loose card (or folded object) on the stage. Degrees; x, y, z in squares. */
export class Thing {
  x = 0;
  y = 0;
  z = 0;
  /** tilt: 0 stands, 90 lies on its back; turn: round the vertical; roll: in its own plane. */
  tilt = 0;
  turn = 0;
  roll = 0;
  size = 1;
  on = true;
  /** Worn on a head: then it goes where the head goes. [x, y, size, tip] in the wearer's units. */
  wearer?: Figure;
  perch?: [number, number, number, number];
  readonly slip: Slip;
  constructor(deck: Deck, card: string, at: Partial<Pick<Thing, 'x' | 'y' | 'z' | 'tilt' | 'turn' | 'roll' | 'size' | 'on'>> = {}) {
    this.slip = deck.deal(card);
    Object.assign(this, at);
  }
  update() {
    this.slip.on = this.on;
    if (!this.on) return;
    if (this.wearer && this.perch) {
      const [x, y, size, tip] = this.perch;
      this.slip.m.copy(this.wearer.slips.find((l) => l.limb.name === 'head')!.slip.m).multiply(T.makeTranslation(x, y, 0.07)).multiply(T.makeRotationZ(tip * RAD)).scale(S.set(size, size, 1));
      return;
    }
    this.slip.m.makeTranslation(this.x, this.y, this.z).multiply(T.makeRotationY(this.turn * RAD)).multiply(T.makeRotationX(-this.tilt * RAD)).multiply(T.makeRotationZ(this.roll * RAD)).scale(S.set(this.size, this.size, this.size));
  }
  remove() { this.slip.remove(); }
}

// ----------------------------------------------------------------------------------------- handwriting
const HAND: Record<string, [width: number, path: string]> = {
  a: [11, 'M8,-8Q2,-12 1,-5Q1,1 5,0Q8,-2 8,-9L8,-2Q8,0 10,0'], b: [10, 'M1,-18L1,-1Q8,3 8,-5Q7,-12 1,-7'], c: [9, 'M8,-8Q2,-12 1,-5Q1,1 8,-1'],
  d: [11, 'M8,-7Q2,-12 1,-5Q1,1 5,0Q8,-2 8,-18L8,-1L10,0'], e: [10, 'M1,-5Q8,-5 8,-7Q6,-12 2,-8Q-1,0 5,0L8,-2'], f: [8, 'M8,-17Q3,-20 3,-12L3,3M0,-10L7,-10'],
  g: [10, 'M8,-8Q2,-12 1,-5Q2,0 5,-1Q8,-3 8,-9L8,4Q6,9 1,6'], h: [10, 'M1,-18L1,0M1,-6Q7,-13 8,-5L8,0'], i: [5, 'M2,-9L2,-1L4,0M2,-14L2.6,-13.2'],
  k: [10, 'M1,-18L1,0M8,-10L1,-4L8,0'], l: [5, 'M2,-18L2,-2Q2,0 5,0'], m: [13, 'M1,-9L1,0M1,-6Q5,-12 6,-6L6,0M6,-6Q10,-12 11,-6L11,0'],
  n: [10, 'M1,-9L1,0M1,-6Q7,-13 8,-5L8,0'], o: [10, 'M5,-10Q0,-9 1,-4Q2,1 6,0Q9,-2 8,-7Q7,-10 4,-10'], p: [10, 'M1,-9L1,8M1,-7Q8,-13 8,-5Q7,2 1,-1'],
  r: [8, 'M1,-9L1,0M1,-5Q4,-11 8,-9'], s: [9, 'M7,-9Q1,-12 2,-7Q8,-5 7,-1Q4,1 1,-1'], t: [8, 'M3,-15L3,-2Q4,1 7,-1M0,-10L7,-10'],
  u: [11, 'M1,-9L1,-3Q2,1 5,0Q8,-2 8,-9L8,-1L10,0'], v: [9, 'M1,-9L4,0L8,-9'], w: [13, 'M1,-9L3,0L6,-7L9,0L11,-9'], y: [9, 'M1,-9L5,-1M8,-9L3,8'],
  "'": [4, 'M2,-17L1,-13'], '!': [5, 'M2,-17L1.6,-5M1.6,-1L1.8,-0.6'], '?': [9, 'M1,-14Q3,-19 7,-16Q9,-12 4,-8L4,-5M4,-1L4.3,-0.6'], '.': [4, 'M1,-0.5L1.4,0'], ' ': [7, ''],
};
const LEAD = 'rgba(38,52,60,.8)';
/** Writes in pencil. (x, y) is the start of the baseline. */
export function write(k: Ink, text: string, x: number, y: number, size: number, pen = LEAD) {
  const { g } = k;
  const r = rng(text);
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.strokeStyle = pen;
  g.lineWidth = 1.7;
  for (const c of text) {
    const [w, d] = HAND[c] ?? HAND[' ']!;
    g.save();
    g.translate(0, (r() - 0.5) * 1.6);
    g.rotate((r() - 0.5) * 0.07);
    g.stroke(new Path2D(d));
    g.restore();
    g.translate(w * 1.08, -0.12);
  }
  g.restore();
}
const widthOf = (text: string, size: number) => [...text].reduce((w, c) => w + (HAND[c] ?? HAND[' ']!)[0] * 1.08, 0) * size;

/** What somebody wrote beside the board, years ago or just now. */
export const NOTES = {
  first: 'it starts here', queen: 'oh no.', grown: 'i knew it!', veteran: 'watch this one', castle: 'safe as houses', walks: 'where is he off to?',
  again: 'not again', giant: 'and so small!', hush: 'so quiet...', both: 'both at once!', alone: 'all alone', passing: 'did you see that?', stand: 'he sent her back',
} as const;
export type Note = keyof typeof NOTES;

/** The mark each kind of capture leaves on its square. */
export const MARKS = ['tear', 'kick', 'poke', 'ball', 'post', 'slip', 'press', 'box', 'boat', 'dart', 'snip', 'tab', 'door'] as const;
export type Manner = (typeof MARKS)[number];

const own = (c: Color) => (c === 'w' ? { base: PAPER, pen: PETROL, trim: STRAW, second: SAGE } : { base: PETROL, pen: MIST, trim: SLATE, second: MADDER });

export function cutProps(deck: Deck, prints: Deck) {
  deck.add('rosette', {
    draw: (k) => {
      k.shape('M-7,2L-10,25L-4,20L0,27L4,20L10,25L7,2Z', PAPER, 1.6);
      let d = '';
      for (let i = 0; i < 20; i++) d += `${i ? 'L' : 'M'}${Math.cos(i * 0.314) * (i % 2 ? 10.5 : 14)},${Math.sin(i * 0.314) * (i % 2 ? 10.5 : 14)}`;
      k.shape(`${d}Z`, MADDER, 1.6).oval(0, 0, 6.4, 6.4, STRAW, 1.4);
    },
    box: [-16, -16, 16, 30], margin: 1.8, thick: 0.03, res: 2.4,
  });
  for (const c of ['w', 'b'] as const) {
    const { base, pen, trim, second } = own(c);
    const house = (k: Ink) => { k.pen = pen; return k; };
    // A dart: two wings and a keel, nose upwards in the drawing.
    deck.add(`${c}Wing`, { draw: (k) => house(k).shape('M0,-104L44,2L0,2Z', base, 2.4).shape('M10,-80L44,2L31,2Z', trim, 1.6).line('M6,-88L20,2', 1.4), box: [-2, -108, 48, 6], side: 'right', margin: 1.6, thick: 0.02 });
    deck.add(`${c}Keel`, { draw: (k) => house(k).shape('M0,-104L20,2L0,2Z', base, 2).line('M8,-60L8,2', 1.4), box: [-2, -108, 24, 6], side: 'right', margin: 1.4, thick: 0.02 });
    const y = (a: number) => new Matrix4().makeRotationY(a);
    deck.build(`${c}Dart`, [[`${c}Wing`, y(-0.2)], [`${c}Wing`, y(Math.PI + 0.2)], [`${c}Keel`, y(Math.PI / 2)]]);
    // The boat every child can fold.
    const lace = c === 'w' ? hem(-50, 50, -34, 7, 3, false) : hem(-50, 50, -34, 9, 6, true);
    deck.add(`${c}Hull`, { draw: (k) => house(k).shape(`M-50,-34${lace}L30,0L-30,0Z`, base, 2.4).line('M-44,-22L44,-22', 1.6).shape('M-34,-6L34,-6L30,0L-30,0Z', second, 1.2), box: [-56, -46, 56, 5], margin: 2, thick: 0.02 });
    deck.add(`${c}Sail`, { draw: (k) => house(k).shape('M0,-72L26,-10L-26,-10Z', base, 2.4).shape('M0,-72L26,-10L0,-10Z', trim, 1.4), box: [-30, -78, 30, -4], margin: 2, thick: 0.02 });
    const lean = (a: number) => new Matrix4().makeRotationX(a);
    deck.build(`${c}Boat`, [[`${c}Hull`, lean(0.36)], [`${c}Hull`, lean(-0.36)], [`${c}Sail`, new Matrix4()]]);
    // A small arm of cloth to wave from inside a tower.
    deck.add(`${c}Flag`, { draw: (k) => k.line('M0,0V-52', 4.5, MADDER).shape('M0,-52L30,-46L2,-28Z', PAPER, 2, PETROL), box: [-5, -58, 36, 2], margin: 2, thick: 0.02 });
  }
  deck.add('tab', { draw: (k) => k.shape('M-17,-46Q-17,-56 -8,-56H8Q17,-56 17,-46V0H-17Z', MADDER, 2, PETROL).line('M0,-8V-34M-8,-26L0,-36L8,-26', 3.4, PAPER), box: [-20, -60, 20, 4], margin: 2, thick: 0.03 });
  deck.add('erratum', {
    draw: (k) => {
      k.shape('M-43,-36L42,-38L44,35L-41,37Z', '#fffaf0', 1.4, SAGE).line('M-36,-30H36V30H-36Z', 1.2, SLATE);
      k.oval(0, -14, 9, 9, undefined, 1.6, SLATE).line('M-6,-8L6,-20', 1.6, SLATE);
      for (const [i, w] of [54, 46, 50].entries()) k.line(`M${-w / 2},${4 + i * 9}h${w}`, 2.6, SLATE);
    },
    box: [-48, -42, 48, 42], margin: 1.4, thick: 0.02, res: 1.5,
  });
  deck.add('letter', { draw: (k) => k.shape('M-32,-22H32V22H-32Z', PAPER, 2).line('M-32,-22L0,6L32,-22', 2).shape('M0,12C-8,2 -13,8 -9,14L0,23L9,14C13,8 8,2 0,12Z', MADDER, 1.4), box: [-36, -26, 36, 28], margin: 1.6, thick: 0.05 });
  deck.add('crown', { draw: (k) => {
    k.shape('M-30,0L-38,-38L-18,-22L0,-52L18,-22L38,-38L30,0Q0,8 -30,0Z', STRAW, 3);
    for (const x of [-38, 0, 38]) k.oval(x, x ? -42 : -57, 5.5, 5.5, MADDER, 2.2);
    k.line('M-28,-8Q0,0 28,-8', 2);
  }, box: [-48, -70, 48, 12], margin: 3, thick: 0.03, res: 1.8 });
  deck.add('dash', { draw: (k) => k.shape('M-11,-4L10,-4.6L11,4L-10,4.4Z', MADDER, 0), box: [-13, -7, 13, 7], margin: 1.8, thick: 0.02, res: 1.6 });
  // Evening lights its windows late in the story.
  deck.add('windows', {
    draw: (k) => {
      const w = (x: number, y: number, a: number, h: number) => k.shape(`M${x - a},${y}L${x - a},${y - h}L${x},${y - h - a * 1.6}L${x + a},${y - h}L${x + a},${y}Z`, '#ffd489', 1.6, PETROL);
      for (const [x, half, h] of [[340, 23, 128], [236, 30, 160], [140, 25, 218]] as const) {
        w(x, -h + 48, half * 0.32, 18);
        if (h > 170) w(x, -h + 108, half * 0.32, 18);
      }
      w(36, -150, 9, 30);
      w(36, -214, 9, 22);
    },
    box: [20, -260, 360, -40], margin: 0.4, thick: 0.01, res: 1,
  });
  // The black cat of the house, asleep between two trees.
  deck.add('cat', { draw: (k) => k.shape('M-40,0C-46,-20 -30,-34 -6,-32C4,-31 8,-34 12,-42L16,-54L22,-46L30,-46L36,-54L39,-40C44,-28 36,-20 28,-18C32,-10 32,-4 30,0Z', PETROL, 0).line('M18,-34q3,3 6,0M29,-34q3,3 6,0', 1.6, STRAW).line('M-38,-2C-56,2 -58,-14 -48,-18', 6), box: [-64, -58, 46, 6], margin: 2.2, res: 1.6 });
  deck.add('mouse', { draw: (k) => k.shape('M-20,0C-22,-16 -8,-22 4,-16L8,-24Q16,-24 13,-14Q22,-8 24,-2Q12,2 -20,0Z', SAGE, 1.8, PETROL).oval(14, -8, 1.6, 1.6, PETROL, 0).line('M-20,-2q-16,4 -22,-8', 2, PETROL), box: [-46, -28, 28, 4], margin: 1.8, res: 1.8 });

  // ---------------------------------------------------------------- printed or drawn straight on the page
  const draw = (name: string, box: [number, number, number, number], art: (k: Ink) => void, res = 1.4) => prints.add(name, { draw: art, box, res, decal: true });
  const sq: [number, number, number, number] = [-50, -50, 50, 50];
  const pencil = 'rgba(38,52,60,.62)';
  const faint = 'rgba(38,52,60,.4)';
  const line = (k: Ink, d: string, w = 2, pen = pencil) => k.line(d, w, pen);
  const fold = (k: Ink, d: string) => {
    k.g.save();
    k.g.lineWidth = 2.2;
    k.g.strokeStyle = 'rgba(255,253,244,.85)';
    k.g.translate(1.2, 1.4);
    k.g.stroke(new Path2D(d));
    k.g.restore();
    line(k, d, 1.6, faint);
  };
  const tapeOn = (k: Ink, x: number, y: number, a: number, l: number, w = 11) => {
    const { g } = k;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    let d = `M${-l},${-w}`;
    d += `L${l},${-w}`;
    for (let i = 0; i < 6; i++) d += `L${l + (i % 2 ? 0 : 3)},${-w + ((i + 1) * w) / 3}`;
    d += `L${-l},${w}`;
    for (let i = 0; i < 6; i++) d += `L${-l - (i % 2 ? 0 : 3)},${w - ((i + 1) * w) / 3}`;
    k.shape(`${d}Z`, 'rgba(236,208,146,.62)', 0);
    k.line(`M${-l},${-w + 3}H${l}`, 1.4, 'rgba(255,250,232,.7)');
    k.line(`M${-l},${w}H${l}`, 1, 'rgba(120,90,40,.35)');
    g.restore();
  };
  const ragged = (seed: string, x0: number, y0: number, x1: number, y1: number, n: number, rough: number) => {
    const r = rng(seed);
    let d = `M${x0},${y0}`;
    for (let i = 1; i <= n; i++) d += `L${x0 + ((x1 - x0) * i) / n + (r() - 0.5) * rough},${y0 + ((y1 - y0) * i) / n + (r() - 0.5) * rough}`;
    return d;
  };
  draw('mark-tear', sq, (k) => {
    const d = ragged('tear', -44, 22, 42, -20, 13, 11);
    k.line(d, 6, 'rgba(255,253,244,.95)').line(d, 2, 'rgba(38,52,60,.75)');
    tapeOn(k, -14, 8, 1.1, 20);
    tapeOn(k, 20, -11, 1.25, 20);
  });
  draw('mark-kick', sq, (k) => { for (const y of [-26, -4, 18]) line(k, `M-40,${y + 8}Q0,${y + 26} 40,${y + 4}`, 3); for (const [x, y] of [[-36, -34], [-28, -42], [38, -30]] as const) line(k, `M${x},${y}l-7,-6`, 2); });
  draw('mark-poke', sq, (k) => { k.oval(0, 6, 5, 5, PETROL, 0); line(k, 'M-18,6a18,18 0 1,0 36,0a18,18 0 1,0 -36,0M-34,8a34,33 0 1,1 67,2'); });
  draw('mark-ball', sq, (k) => fold(k, 'M-44,-10L-18,4L-6,-30L16,-8L42,-22M-18,4L-26,36L4,20L16,-8M4,20L34,38M4,20L44,12M-6,-30L-14,-46M-18,4L-46,20'));
  draw('mark-post', sq, (k) => {
    line(k, 'M-38,30H38', 4, 'rgba(29,51,64,.85)');
    const red = 'rgba(195,77,56,.8)';
    k.oval(-10, -10, 25, 25, undefined, 2.6, red).oval(-10, -10, 17, 17, undefined, 1.6, red);
    for (let i = 0; i < 4; i++) k.line(`M16,${-24 + i * 9}q8,-6 15,0t15,0`, 2.4, red);
    k.shape('M-10,-20l3,7l7,0l-6,4l3,7l-7,-4l-7,4l3,-7l-6,-4l7,0Z', red, 0);
  });
  draw('mark-slip', sq, (k) => { line(k, 'M-46,-34L-46,-44H-36M46,-34V-44H36M-46,36V44H-36M46,36V44H36', 2.6); });
  draw('mark-press', sq, (k) => { for (let i = 0; i < 7; i++) fold(k, `M${-42 + (i % 2) * 5},${-36 + i * 12}H${42 - (i % 2) * 4}`); });
  draw('mark-box', sq, (k) => {
    k.g.save();
    k.g.setLineDash([6, 4]);
    line(k, 'M-14,-14H14V14H-14Z', 1.8);
    k.g.restore();
    line(k, 'M-14,-14V-42H14V-14H42V14H14V42H-14V14H-42V-14Z', 2.2);
  });
  draw('mark-boat', sq, (k) => { fold(k, 'M-42,-42L42,42M42,-42L-42,42M0,-44V44M-44,0H44M0,-44L-44,0L0,44L44,0Z'); line(k, 'M-34,40q8,-7 16,0t16,0t16,0t16,0', 2.4); });
  draw('mark-dart', sq, (k) => { fold(k, 'M0,44V-44L-30,-14M0,-44L30,-14M0,-44L-18,44M0,-44L18,44'); k.g.setLineDash([3, 6]); line(k, 'M8,-40Q30,-46 44,-34', 2.4); });
  draw('mark-snip', sq, (k) => {
    k.g.setLineDash([7, 5]);
    line(k, 'M-26,30C-34,-2 -18,-8 -14,-16C-24,-44 24,-44 14,-16C18,-8 34,-2 26,30', 2.6, 'rgba(29,51,64,.8)');
  });
  draw('mark-tab', sq, (k) => { line(k, 'M-22,34H22M-22,38H22', 2.4, 'rgba(29,51,64,.85)'); k.line(ragged('stub', -15, 32, 15, 30, 7, 6), 3, 'rgba(195,77,56,.85)'); line(k, 'M0,20V-26M-10,-14L0,-28L10,-14', 2.4, faint); });
  draw('mark-door', sq, (k) => { line(k, 'M0,2C6,-6 14,4 4,12C-10,20 -26,4 -14,-12C2,-32 36,-18 30,10C24,38 -18,42 -36,18', 2.4); line(k, 'M-42,28L-36,18L-26,24', 2.4); });
  draw('taped', sq, (k) => { tapeOn(k, 0, 0, 0.72, 46, 10); tapeOn(k, 0, 0, -0.78, 46, 10); });
  draw('tape', sq, (k) => tapeOn(k, 0, 0, 0.3, 40, 11));
  // Where too much has happened the page is worn through: another story shows underneath.
  draw('siege', [-54, -54, 54, 54], (k) => {
    const r = rng('siege');
    const ring = (rad: number, rough: number) => {
      let d = '';
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2;
        const s = Math.min(1.16, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))));
        const q = (rad + (r() - 0.5) * rough) * s;
        d += `${i ? 'L' : 'M'}${Math.cos(a) * q},${Math.sin(a) * q}`;
      }
      return `${d}Z`;
    };
    // Pale and flat, well inside the square: at a glance it must never be taken for somebody standing there.
    k.shape(ring(35, 5), 'rgba(255,253,244,.4)', 0);
    const hole = ring(30, 5);
    k.shape(hole, 'rgba(51,69,78,.3)', 0);
    k.g.save();
    k.g.clip(new Path2D(hole));
    k.oval(9, 10, 12, 12, 'rgba(230,192,120,.35)', 0).line('M-30,-16q8,-6 16,0t16,0t16,0t16,0M-30,-6q8,-6 16,0t16,0', 1.8, 'rgba(255,253,244,.4)');
    k.g.restore();
    // Stitches: somebody tried.
    for (let i = 0; i < 4; i++) k.line(`M${-38 + i * 3},${-20 + i * 14}l12,-5`, 2.6, 'rgba(195,77,56,.42)').line(`M${25 + i * 2},${-26 + i * 15}l11,5`, 2.6, 'rgba(195,77,56,.42)');
  });
  draw('notch', [-8, -14, 8, 14], (k) => k.line('M-2,-9L2,9', 2.6, 'rgba(38,52,60,.5)'));
  // A pencil line under the first sentence, drawn by a finger that reads along.
  draw('under', [-190, -8, 190, 8], (k) => line(k, 'M-186,1Q-90,-5 0,0T186,-2', 3, 'rgba(195,77,56,.8)'));
  // The castle's front door lets down like a bridge. Behind it lives something on wheels.
  const arch = 'M-38,0V-38Q-36,-72 0,-88L38,-42V0Z';
  deck.add('hollow', { draw: (k) => { k.shape(arch, '#101c24', 0); k.oval(0, -30, 20, 26, 'rgba(230,192,120,.3)', 0); }, box: [-42, -94, 42, 4], margin: 1.4, thick: 0.02 });
  deck.add('gate', {
    draw: (k) => {
      k.shape(arch, MADDER, 0);
      k.g.save();
      k.g.beginPath();
      k.g.rect(0, -100, 60, 110);
      k.g.clip();
      k.shape(arch, PETROL, 0);
      k.g.restore();
      k.line('M-26,-2V-62M-13,-2V-78M0,-2V-86', 1.8, PAPER).line('M13,-2V-68M26,-2V-54', 1.8, MIST).line('M-36,-14H36M-36,-40H34', 3, STRAW).oval(24, -28, 4, 4, STRAW, 1.4);
    },
    box: [-42, -94, 42, 4], margin: 2.2, thick: 0.05,
  });
  deck.add('duck', {
    draw: (k) => {
      k.shape('M-26,-34C-34,-44 -36,-52 -30,-58C-22,-46 -10,-48 0,-48C-4,-64 4,-78 18,-76C32,-74 34,-58 24,-50C32,-34 22,-14 0,-14C-16,-14 -24,-22 -26,-34Z', STRAW, 2.4);
      k.shape('M30,-68L46,-62L30,-56Z', MADDER, 2).shape('M-16,-36Q0,-44 10,-34Q4,-22 -10,-26Z', PAPER, 1.8).oval(20, -65, 4.4, 5, '#fffdf6', 1.4).oval(21.5, -65, 2, 2.6, PETROL, 0);
      k.line('M-22,-10H24', 4);
      for (const x of [-15, 17]) k.oval(x, -7, 7, 7, MADDER, 2).brad(x, -7, 2);
    },
    box: [-42, -84, 52, 4], margin: 3, thick: 0.05, res: 1.8,
  });
  deck.add('moonlet', { draw: (k) => k.shape('M6,-12a13,13 0 1,0 0,24a15,15 0 0,1 0,-24Z', SLATE, 0), box: [-16, -16, 14, 16], margin: 2.4, res: 1.4 });
  for (const [name, text] of Object.entries(NOTES)) {
    const size = text.length > 15 ? 0.88 : 1.12;
    const w = widthOf(text, size);
    draw(`note-${name}`, [-w / 2 - 4, -26, w / 2 + 4, 18], (k) => {
      write(k, text, -w / 2, 0, size);
      k.line(`M${-w / 2},13q${w / 4},-5 ${w / 2},-1t${w / 2},-2`, 1.4, faint);
    }, 1.5);
  }
}
/** Straw suns and slate moons used as wax seals by the interface and the poster. */
export const seal = (c: Color) => (c === 'w' ? STRAW : SLATE);
