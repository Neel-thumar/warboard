/**
 * The cast: two houses cut from the same three inks. Morning is white paper, round shears, scallops and
 * suns; Evening is dark paper, straight shears, teeth and moons. Everyone looks to the right in the print;
 * the back of each head carries the frightened face, so a fright is the puppeteer turning the head over.
 */
import type { Color, PieceSymbol } from '@chess/core';
import { Matrix4 } from 'three';
import type { Deck } from './cards';
import { hem, Ink, MADDER, MIST, PAPER, PETROL, SAGE, SLATE, STRAW, type Draw } from './ink';

/** One loose part of a figure. The pivot is a paper fastener. */
export type Limb = { card: string; name: 'body' | 'head' | 'arm' | 'leg' | 'leg2' | 'skirt'; pivot: [number, number]; z: number; on?: Limb['name'] };
export type Role = { limbs: Limb[]; height: number; half: number; size: number; lean: number; yaw: number };
export const LEAN = 34;

type Mood = 'calm' | 'fright';
const house = (k: Ink, c: Color) => { k.pen = c === 'w' ? PETROL : MIST; return k; };
const base = (c: Color) => (c === 'w' ? PAPER : PETROL);
const skin = (c: Color) => (c === 'w' ? '#fdf3e2' : SLATE);

function eye(k: Ink, x: number, y: number, r: number, mood: Mood, brow = 0, look = 0.3) {
  const wide = mood === 'fright';
  k.oval(x, y, r * (wide ? 1.12 : 0.92), r * (wide ? 1.25 : 1), '#fffdf6', 1.5, PETROL);
  k.oval(x + r * look, y + (wide ? 0 : r * 0.08), r * (wide ? 0.3 : 0.52), r * (wide ? 0.34 : 0.62), PETROL, 0);
  if (!wide) k.oval(x + r * (look + 0.18), y - r * 0.24, r * 0.17, r * 0.17, '#fff', 0);
  // The brow carries the attitude.
  const lift = wide ? r * 1.1 : 0;
  k.line(`M${x - r * 1.1},${y - r * 1.38 - lift + (wide ? 0 : -brow)}Q${x},${y - r * 1.75 - lift} ${x + r * 1.15},${y - r * 1.38 - lift + (wide ? 0 : brow)}`, 2.5);
}
const mouth = (k: Ink, x: number, y: number, w: number, mood: Mood, smile = 2) =>
  mood === 'fright' ? k.oval(x, y + 1.5, w * 0.42, w * 0.55, MADDER, 1.6, PETROL) : k.line(`M${x - w / 2},${y - 0.5}Q${x + 1},${y + smile * 2} ${x + w / 2},${y - 1.2}`, 1.9);

// ---------------------------------------------------------------------------------------------- pawns
const pawnBody = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    const coat = `M-13,-44C-19,-30 -25,-14 -27,-3${hem(-27, 27, -3, 5, 3, false)}C25,-14 19,-30 13,-44Z`;
    k.shape(coat, PAPER);
    k.g.save();
    k.g.clip(new Path2D(coat));
    k.shape(`M-30,-13Q0,-7 30,-13L30,4L-30,4Z`, STRAW, 1.6);
    k.g.restore();
    k.line(coat);
    k.oval(1, -30, 2.2, 2.2, MADDER, 1).oval(1, -20, 2.2, 2.2, MADDER, 1);
    // A neckerchief tied too carefully.
    k.shape('M-14,-45Q0,-34 15,-45L13,-40Q0,-30 -12,-40Z', MADDER, 1.8).shape('M2,-37l-6,10l7,-3l5,6l2,-12Z', MADDER, 1.6);
  } else {
    const coat = `M-12,-45L-27,-6${hem(-27, 27, -6, 6, 6, true)}L12,-45Z`;
    k.shape(coat, PETROL, 1.8);
    k.g.save();
    k.g.clip(new Path2D(coat));
    k.shape(`M-30,-16L-18,-9L-9,-16L0,-9L9,-16L18,-9L30,-16L30,-11L18,-4L9,-11L0,-4L-9,-11L-18,-4L-30,-11Z`, SAGE, 0);
    k.g.restore();
    k.shape('M0,-34l4,5l-4,5l-4,-5Z', MIST, 0);
    k.shape('M-15,-46L0,-34L15,-46L8,-47L0,-41L-8,-47Z', MADDER, 1.2);
  }
};
/** Eight children a side, four haircuts a house: the same family, not the same child. */
const pawnHead = (c: Color, mood: Mood, who: number): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    if (who === 1) {
      // Plaits, tied by somebody in a hurry.
      for (const x of [-1, 1]) k.oval(x * 24, -60, 6, 7, STRAW, 2.2).oval(x * 26, -49, 4.6, 5.6, STRAW, 2.2).line(`M${x * 21},-55l${x * 9},1`, 2.8, MADDER);
    }
    k.oval(0, -62, 20.5, 19.5, skin(c));
    if (who === 0) {
      // Bowl haircut with one curl that will not lie down.
      k.shape('M-21,-58C-24,-84 -8,-89 2,-88C16,-87 23,-76 20.5,-64C17,-76 10,-79 3,-78.5C-7,-78 -13,-70 -15,-57C-17,-55 -20,-55 -21,-58Z', STRAW);
      k.line('M1,-88C-2,-96 7,-99 9,-93C10,-90 6,-89 6,-92', 2.4).line('M-13,-78Q-6,-83 4,-83.5', 1.3);
    } else if (who === 1) {
      k.shape('M-21,-62C-22,-82 -8,-88 1,-88C15,-88 23,-78 21,-62C16,-68 6,-74 -1,-82C-6,-74 -14,-68 -21,-62Z', STRAW);
    } else if (who === 2) {
      // A hat folded from the newspaper.
      k.shape('M-20,-66C-20,-74 -17,-77 -12,-79L12,-79C17,-77 20,-74 20,-66Q0,-75 -20,-66Z', STRAW);
      k.shape('M-27,-72Q0,-83 27,-72L17,-84L1,-102L-15,-84Z', PAPER).line('M1,-102L-3,-79', 1.6).line('M-13,-82l6,-1M-11,-86l5,-1M7,-84l7,1M6,-89l5,1M6,-94l2,1', 1.1);
    } else {
      // Curls, all of them.
      for (const [x, y, r] of [[-19, -68, 6], [-15, -79, 7], [-5, -86, 7.4], [7, -86, 7], [16, -78, 6.6], [20, -68, 5.4]] as const) k.oval(x, y, r, r, STRAW, 2.1).line(`M${x - 2},${y + 1}q0,-4 4,-2`, 1.2);
    }
    k.dots(-6, -53, 4).dots(16, -54, 3.6);
    eye(k, -0.5, -61, 5.6, mood, 0.4);
    eye(k, 12.5, -61, 5.2, mood, -0.4);
    mouth(k, 7, -50, 8, mood, 2.2);
  } else {
    k.shape('M-20,-62C-20,-47 -9,-41 2,-42L12,-46C18,-49 21,-56 20,-66L10,-80L-10,-80Z', skin(c), 1.8);
    // Hair cut with a few snips, never the same ones.
    const hair = [
      'M-20,-52L-27,-66L-20,-67L-25,-82L-12,-78L-9,-92L2,-81L13,-91L14,-78L25,-78L20,-62L15,-74L7,-71L0,-77L-8,-71L-14,-68Z',
      'M-20,-54L-24,-70L-16,-80L-10,-83L-6,-103L1,-90L8,-103L10,-83L17,-80L22,-68L18,-63L13,-75L1,-77L-13,-74Z',
      'M-20,-50L-26,-60L-22,-76L-10,-87L8,-89L31,-84L22,-79L27,-71L20,-73L20,-64L13,-77L-3,-76L-14,-70Z',
      'M-20,-50L-24,-72L-31,-93L-15,-82L0,-85L15,-82L31,-93L23,-70L18,-62L12,-76L0,-70L-12,-76Z',
    ][who]!;
    k.shape(hair, PETROL, 1.6);
    if (who === 2) k.line('M-14,-78Q0,-86 20,-82', 1.3);
    if (who === 1) k.line('M1,-86V-79', 1.3);
    eye(k, -1, -58.5, 5.6, mood, 1.9);
    eye(k, 12, -58.5, 5.2, mood, -1.9);
    mouth(k, 6, -48.5, 8, mood, -0.6);
  }
};
const pawnArm = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    // A pencil makes a fine lance.
    k.shape('M25,-2L25,-73L31,-73L31,-2Z', STRAW, 1.8).shape('M25,-73L28,-86L31,-73Z', '#fdf3e2', 1.8).shape('M26.8,-81L28,-86L29.2,-81Z', PETROL, 1).shape('M25,-9L31,-9L31,-2L25,-2Z', MADDER, 1.6);
    k.shape('M10,-41C17,-42 26,-37 32,-33C35,-30 32,-25 28,-26C21,-27 13,-29 8,-33Z', PAPER, 2.2);
  } else {
    // A dressmaker's pin.
    k.line('M28,-3L28,-78', 3.6, PETROL).line('M28,-3L28,-78', 1.8, MIST).oval(28, -81, 5.5, 5.5, MADDER, 1.6, MIST);
    k.shape('M8,-42L24,-38L34,-32L30,-25L20,-29L6,-33Z', SLATE, 1.6);
  }
};

// -------------------------------------------------------------------------------------------- knights
const horseBody = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.shape('M-22,-46C-44,-50 -47,-28 -40,-16C-37,-22 -36,-30 -29,-34Z', STRAW, 2.2).line('M-38,-24C-42,-34 -36,-42 -27,-42', 1.2);
    k.shape('M-25,-10C-31,-28 -32,-46 -18,-52C-8,-56 -10,-70 -4,-82C2,-92 14,-94 20,-88L27,-66C25,-58 27,-52 30,-46C36,-34 32,-20 25,-10Z', PAPER);
    // Mane: curls off round-nosed scissors.
    for (const [x, y, r] of [[-6, -90, 8], [-12, -78, 8.5], [-15, -65, 8], [-20, -54, 7]] as const) k.oval(x, y, r, r, STRAW, 2.2).line(`M${x + 3},${y - 3}q-6,-2 -5,4q3,3 5,0`, 1.4);
    k.shape('M-22,-50C-14,-46 0,-47 8,-52L11,-26C2,-18 -14,-17 -23,-22Z', MADDER, 2.2).shape(`M-23,-24${hem(-23, 11, -25, 4, 3.4, false)}L11,-29Q-6,-21 -23,-28Z`, STRAW, 1.5);
    k.oval(-6, -37, 5, 5, PAPER, 1.4).oval(-6, -37, 1.6, 1.6, PETROL, 0);
    for (let i = 0; i < 8; i++) k.line(`M${-6 + Math.cos(i * 0.785) * 7},${-37 + Math.sin(i * 0.785) * 7}l${Math.cos(i * 0.785) * 2.4},${Math.sin(i * 0.785) * 2.4}`, 1.3, PAPER);
    k.shape('M-44,-19Q-2,1 42,-19L45,-11Q-1,14 -47,-11Z', STRAW, 2.4).line('M-36,-10Q-2,5 36,-10', 1.1);
    k.brad(-20, -9, 2.6).brad(20, -9, 2.6);
  } else {
    k.shape('M-20,-44L-46,-52L-37,-41L-48,-34L-37,-30L-44,-16L-26,-28Z', SLATE, 1.6);
    k.shape('M-25,-10L-31,-38L-19,-52L-11,-64L-6,-86L18,-92L27,-66L24,-54L32,-40L26,-10Z', PETROL, 1.8);
    k.shape('M8,-104L-10,-100L-3,-93L-20,-84L-9,-79L-25,-67L-13,-64L-26,-51L-11,-53L-4,-72L4,-90Z', SLATE, 1.6);
    k.shape('M-22,-50L10,-52L13,-24L-5,-32L-24,-22Z', MADDER, 1.6).line('M-18,-46L7,-47L9,-31L-5,-37L-19,-29', 1.1);
    k.shape('M-8,-45a6,6 0 1,0 5,9a7,7 0 0,1 -5,-9Z', MIST, 0);
    k.shape('M-45,-20L-20,-8L22,-8L43,-20L46,-11L26,0L-24,0L-48,-11Z', SLATE, 1.8).brad(-20, -5.5, 2.4).brad(20, -5.5, 2.4);
  }
};
const horseHead = (c: Color, mood: Mood): Draw => (k) => {
  house(k, c);
  const wide = mood === 'fright';
  if (c === 'w') {
    k.shape('M4,-100C1,-110 3,-117 8,-120C13,-115 15,-108 13,-101Z', PAPER, 2.2).shape('M12,-101C12,-111 16,-117 21,-119C24,-112 23,-104 19,-98Z', STRAW, 2.2);
    k.shape(`M3,-100C10,-107 22,-104 28,-96C35,-88 43,-82 50,-79C58,-75 57,-62 49,-60${wide ? 'C46,-52 38,-52 35,-57' : 'C44,-57 38,-58 35,-61'}C31,-63 28,-62 24,-62C14,-60 3,-66 0,-78C-2,-87 -1,-95 3,-100Z`, PAPER);
    k.shape('M2,-101C10,-112 22,-104 24,-95C17,-99 12,-96 10,-90C6,-92 2,-95 2,-101Z', STRAW, 2);
    k.shape('M37,-88L43,-84L36,-59L30,-62Z', MADDER, 1.6).line('M31,-68C22,-72 12,-78 4,-86', 2.6, MADDER);
    k.oval(51, -71, 1.9, 2.4, PETROL, 0);
    k.line(wide ? 'M54,-64L42,-64' : 'M54,-65C50,-63 46,-65 44,-67', 1.8).dots(17, -71, 5);
    eye(k, 23, -86, 6.6, mood, 0.5, 0.36);
  } else {
    k.shape('M2,-96L-1,-122L13,-103Z', SLATE, 1.6).shape('M11,-101L18,-122L22,-98Z', PETROL, 1.6);
    k.shape(`M2,-98L20,-104L32,-92L54,-76L54,-64L46,-60${wide ? 'L44,-50L34,-55L36,-62' : 'L37,-57'}L26,-61L10,-60L0,-72Z`, PETROL, 1.8);
    k.shape('M8,-104L24,-103L17,-92L10,-97L6,-86Z', SLATE, 1.4);
    k.line('M40,-86L34,-59', 2.4, MADDER).line('M33,-72L4,-84', 2.4, MADDER);
    k.shape('M47,-72l4,1l-3,3Z', MIST, 0).line('M53,-65L43,-66', 1.6);
    eye(k, 23, -86, 6.6, mood, 3, 0.36);
  }
  k.brad(9, -75, 3);
};
const horseLeg = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') k.shape('M16,-42C26,-46 38,-44 44,-40C48,-37 47,-33 44,-30L41,-21L33,-22L36,-32C30,-34 22,-32 17,-30Z', PAPER, 2.4).shape('M34,-24L42,-23L41,-15L31,-16Z', PETROL, 1.4).brad(22, -37, 2.6);
  else k.shape('M16,-44L34,-46L48,-38L43,-22L34,-23L38,-34L18,-30Z', SLATE, 1.6).shape('M34,-25L43,-24L44,-15L31,-16Z', MADDER, 1.3).brad(22, -38, 2.6);
};

// -------------------------------------------------------------------------------------------- bishops
const bishopBody = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.shape(`M-11,-86C-17,-62 -21,-24 -24,-3${hem(-24, 24, -3, 6, 2.6, false)}C21,-24 17,-62 11,-86Z`, PAPER);
    k.shape(`M-14,-82C-24,-68 -25,-58 -24,-48${hem(-24, 22, -48, 5, 2.8, false)}C23,-58 22,-68 13,-82Z`, STRAW, 2.2);
    k.shape('M-6,-80L6,-80L8,-14L-8,-14Z', MADDER, 1.8);
    for (const y of [-64, -44, -24]) k.oval(0, y, 4.6, 4.6, PAPER, 1.3).line(`M0,${y - 2.6}v5.2M-2.6,${y}h5.2`, 1.3);
    k.hatch('M-24,-3L-20,-46L-10,-46L-10,-3Z', 3.4, -1.2, 0.7, SAGE);
  } else {
    k.shape(`M-10,-86L-25,-7${hem(-25, 25, -7, 5, 7, true)}L10,-86Z`, PETROL, 1.8);
    k.shape('M-12,-84L-25,-52L-13,-56L0,-42L13,-56L25,-52L12,-84Z', SLATE, 1.6);
    k.shape('M-4,-80L4,-80L7,-20L0,-13L-7,-20Z', MADDER, 1.4);
    for (const y of [-66, -48, -30]) k.shape(`M0,${y - 5}l3.4,5l-3.4,5l-3.4,-5Z`, MIST, 0);
  }
};
const bishopHead = (c: Color, mood: Mood): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.shape('M-14,-98C-16,-84 -8,-78 1,-78C10,-78 14,-84 14,-91C22,-90 24,-94 20,-97L13,-102Z', skin(c));
    // An onion of a mitre, slit on one side: this is what tells a bishop from afar.
    k.shape('M-15,-100C-25,-118 -14,-132 0,-142C14,-132 25,-118 15,-100Q0,-95 -15,-100Z', PAPER);
    k.shape('M-15,-100Q0,-95 15,-100L17,-106Q0,-101 -17,-106Z', MADDER, 1.8);
    k.line('M4,-137L13,-119', 4.6).line('M4,-137L13,-119', 1.6, STRAW).line('M-6,-127v14M-12,-121h12', 3, MADDER).oval(0, -145, 3.4, 3.4, STRAW, 1.8);
    k.dots(-5, -85, 3.4);
    eye(k, -2, -92, 4.6, mood, -1.2);
    eye(k, 9, -92.5, 4.2, mood, 0.4);
    mouth(k, 6, -82.5, 6, mood, 0.6);
  } else {
    k.shape('M-13,-100L-12,-84L0,-76L12,-83L14,-90L25,-93L14,-101Z', skin(c), 1.8);
    k.shape('M-15,-100L-21,-121L-9,-146L1,-128L11,-146L21,-121L15,-100L0,-96Z', PETROL, 1.8);
    k.shape('M-15,-100L0,-96L15,-100L17,-107L0,-103L-17,-107Z', MADDER, 1.3);
    k.shape('M0,-124l5,8l-5,8l-5,-8Z', MIST, 0).line('M-9,-138L-14,-121M11,-138L15,-121', 1.3);
    eye(k, -1, -92, 4.6, mood, 2.4);
    eye(k, 9.5, -92, 4.2, mood, -1.8);
    mouth(k, 5, -82, 7, mood, -1);
  }
};
const bishopArm = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.line('M27,-3L27,-104C27,-124 6,-118 12,-107C15,-102 21,-106 18,-110', 7, PETROL).line('M27,-3L27,-104C27,-124 6,-118 12,-107C15,-102 21,-106 18,-110', 3.4, STRAW);
    k.shape('M6,-78C18,-80 28,-72 33,-66C34,-60 30,-57 26,-59L23,-50C14,-52 6,-60 4,-68Z', PAPER, 2.2);
  } else {
    k.line('M27,-3L27,-106', 5.4, PETROL).line('M27,-3L27,-106', 2, MIST);
    k.shape('M33,-124a11,11 0 1,0 1,17a13,13 0 0,1 -1,-17Z', MIST, 1.4, PETROL);
    k.shape('M5,-80L22,-75L34,-65L30,-58L24,-60L20,-47L4,-66Z', SLATE, 1.6);
  }
};

// --------------------------------------------------------------------------------------------- queens
const queenSkirt = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    const d = `M-8,-60C-14,-44 -31,-30 -39,-4${hem(-39, 39, -4, 8, 3.4, false)}C31,-30 14,-44 8,-60Z`;
    k.shape(d, PAPER);
    k.g.save();
    k.g.clip(new Path2D(d));
    for (const [y, w] of [[-14, 9], [-31, 5]] as const) k.shape(`M-50,${y}Q0,${y + 14}50,${y}L50,${y - w}Q0,${y - w + 14}-50,${y - w}Z`, y === -14 ? MADDER : STRAW, 1.6);
    for (const x of [-29, -19.5, -9.7, 0, 9.7, 19.5, 29]) k.line(`M${x * 0.22},-60Q${x * 0.5},-36 ${x},4`, 1.2);
    k.g.restore();
    k.line(d);
  } else {
    const d = `M-7,-60L-40,-9${hem(-40, 40, -9, 8, 9, true)}L7,-60Z`;
    k.shape(d, PETROL, 1.8);
    k.g.save();
    k.g.clip(new Path2D(d));
    for (let i = 0; i < 8; i++) if (i % 2) k.shape(`M0,-68L${-40 + i * 10},-9L${-35 + i * 10},0L${-30 + i * 10},-9Z`, SLATE, 0);
    k.line('M-32,-20L-24,-13L-16,-20L-8,-13L0,-20L8,-13L16,-20L24,-13L32,-20', 2.6, MADDER);
    k.g.restore();
    k.line(d, 1.8);
  }
};
const queenBody = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.shape('M-9,-56C-12,-64 -15,-72 -13,-80C-5,-85 6,-85 14,-80C15,-72 12,-64 9,-56Z', MADDER, 2.2);
    k.shape(`M-17,-80${hem(-17, 18, -80, 5, 3.4, false)}C13,-88 -12,-88 -17,-80Z`, PAPER, 1.8);
    k.line('M0,-74v14M-4,-71l8,4M-4,-66l8,4', 1.3, PAPER);
  } else {
    // The collar stands up like two wings.
    k.shape('M-8,-76L-29,-105L-24,-82L-14,-70ZM8,-76L29,-105L24,-82L14,-70Z', MADDER, 1.6);
    k.shape('M-8,-56L-15,-81L0,-74L15,-81L8,-56Z', PETROL, 1.8).line('M-5,-70L0,-62L5,-70', 1.4);
  }
};
const queenHead = (c: Color, mood: Mood): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.oval(-13, -93, 9, 11, STRAW, 2.2).oval(14, -90, 5, 8, STRAW, 2.2);
    k.oval(1, -92, 14, 14.5, skin(c));
    k.shape('M-14,-92C-14,-108 2,-112 10,-107C16,-103 16,-98 15,-94C11,-105 -4,-107 -14,-92Z', STRAW, 2.2);
    // A wide coronet, five balls: the widest head on the board.
    k.shape('M-15,-104L-24,-124L-11,-115L-9,-131L0,-117L9,-132L12,-115L25,-123L16,-104Q0,-99 -15,-104Z', PAPER);
    for (const [x, y] of [[-24, -126], [-9, -133], [9, -134], [25, -125]] as const) k.oval(x, y, 3.8, 3.8, MADDER, 1.7);
    k.dots(-6, -85, 3.4).dots(11, -86, 3);
    eye(k, -2.5, -92, 4.7, mood, -0.4);
    eye(k, 8.5, -92, 4.3, mood, 0.4);
    mouth(k, 4, -83, 5, mood, 1.2);
    if (mood === 'calm') k.shape('M1.4,-83q2.6,3 5.4,-0.6Z', MADDER, 1);
  } else {
    k.shape('M-14,-100L-12,-86L1,-76L13,-85L15,-100Z', skin(c), 1.8);
    k.shape('M-15,-84L-19,-104L0,-110L19,-104L15,-86L13,-102L1,-106L-11,-102Z', PETROL, 1.6);
    k.shape('M-17,-104L-27,-130L-12,-117L-1,-141L11,-117L27,-130L18,-104L0,-108Z', SLATE, 1.8);
    k.shape('M-1,-128l3.6,7l-3.6,7l-3.6,-7Z', MADDER, 0);
    eye(k, -4, -93, 4.7, mood, 1.8);
    eye(k, 7.5, -93, 4.3, mood, -1.2);
    k.line('M-9,-94l-4,-3', 1.6);
    if (mood === 'calm') k.shape('M-2,-83L2,-85L6,-83L2,-80.4Z', MADDER, 1);
    else mouth(k, 2, -83, 6, mood);
  }
};
const queenArm = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    // Her fan is the sun.
    k.shape(`M30,-62L16,-86Q21,-95 28,-92Q35,-97 41,-90Q49,-88 47,-79Q52,-71 45,-67Z`, STRAW, 2.2);
    for (const [x, y] of [[21, -87], [30, -89], [40, -84], [45, -75]] as const) k.line(`M31,-63L${x},${y}`, 1.1);
    k.shape('M8,-79C16,-80 20,-72 23,-68L31,-66C35,-63 32,-57 28,-58L18,-60C11,-62 8,-68 6,-72Z', PAPER, 2);
  } else {
    k.shape('M29,-61L17,-86L25,-88L28,-95L36,-89L43,-90L44,-82L51,-77L46,-70L48,-64Z', MADDER, 1.6);
    for (const [x, y] of [[25, -86], [35, -87], [43, -79]] as const) k.line(`M30,-63L${x},${y}`, 1.1);
    k.shape('M7,-79L18,-76L24,-68L33,-65L30,-57L18,-60L6,-70Z', SLATE, 1.6);
  }
};

// ---------------------------------------------------------------------------------------------- kings
const kingBody = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.shape(`M-20,-86C-34,-84 -37,-70 -36,-58L-37,-4${hem(-37, 37, -4, 6, 3, false)}L36,-58C37,-70 34,-84 20,-86Z`, MADDER);
    k.shape('M-13,-84L-19,-3Q0,3 19,-3L13,-84Z', PAPER, 2.2);
    // Ermine, printed by hand, not quite even.
    k.shape('M-15,-86L-26,-2L-17,-1L-7,-84ZM15,-86L26,-2L17,-1L7,-84Z', PAPER, 1.8);
    for (const [x, y] of [[-14, -66], [-16, -46], [-18, -26], [-20, -10], [14, -66], [16, -46], [18, -26], [20, -10]] as const) k.line(`M${x},${y - 3}v5`, 2.4);
    k.shape('M-11,-34Q0,-29 11,-34L11,-40Q0,-35 -11,-40Z', STRAW, 1.6).oval(0, -34.5, 3.4, 3.4, MADDER, 1.3);
  } else {
    k.shape(`M-15,-88L-40,-84L-33,-60L-37,-8${hem(-37, 37, -8, 5, 8, true)}L33,-60L40,-84L15,-88Z`, PETROL, 1.8);
    k.shape('M-15,-86L-22,-6L0,-1L22,-6L15,-86Z', SLATE, 1.6);
    k.shape('M-20,-88L-24,-8L-15,-5L-9,-84ZM20,-88L24,-8L15,-5L9,-84Z', MADDER, 1.4);
    k.shape('M0,-44l5,8l-5,8l-5,-8Z', MIST, 0).shape('M0,-24l3.4,5l-3.4,5l-3.4,-5Z', MIST, 0);
  }
};
const kingHead = (c: Color, mood: Mood): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.oval(1, -94, 16.5, 16, skin(c));
    k.shape('M-17,-96C-21,-74 -12,-58 2,-54C15,-58 22,-74 18,-96C16,-88 13,-85 8,-86C2,-83 -4,-84 -8,-86C-13,-86 -16,-90 -17,-96Z', PAPER, 2.3);
    k.line('M-9,-76q3,9 7,13M12,-76q-2,8 -6,13M2,-74v12', 1.2);
    k.shape('M-9,-86C-4,-92 0,-88 2,-86C5,-89 11,-92 14,-86C10,-82 5,-83 2,-84C-2,-82 -6,-82 -9,-86Z', PAPER, 1.8);
    // The paper crown: cut too small, and he will not hear of it.
    k.shape('M-11,-107L-15,-122L-6,-116L1,-124L8,-116L17,-121L13,-107Q1,-103 -11,-107Z', STRAW, 2.2);
    k.shape('M-3,-121h8v-7h7v-8h-7v-7h-8v7h-7v8h7Z', MADDER, 2);
    eye(k, -4.5, -97, 4.7, mood, -0.8);
    eye(k, 8, -97, 4.4, mood, 0.8);
    if (mood === 'fright') mouth(k, 2, -80, 7, mood);
  } else {
    k.shape('M-17,-106L-16,-86L0,-76L16,-86L18,-106Z', skin(c), 1.8);
    k.shape('M-18,-100L-20,-78L-12,-80L-9,-60L-1,-70L6,-57L10,-78L20,-78L18,-100L11,-87L0,-90L-11,-87Z', PETROL, 1.6);
    k.shape('M-13,-107L-18,-124L-7,-116L0,-124L8,-116L18,-124L14,-107Z', MIST, 1.6, PETROL);
    k.shape('M-3.6,-120L-6,-129L-14,-126L-14,-137L-6,-134L-4,-144L4,-144L6,-134L14,-137L14,-126L6,-129L3.6,-120Z', MADDER, 1.6);
    eye(k, -5, -98, 4.7, mood, 2.8);
    eye(k, 7.5, -98, 4.4, mood, -2.8);
    if (mood === 'fright') mouth(k, 1, -82, 7, mood);
  }
};
const kingArm = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') {
    k.line('M34,-34L34,-74', 6, PETROL).line('M34,-34L34,-74', 2.8, STRAW).oval(34, -81, 7.5, 7.5, STRAW, 2.2).line('M27,-81h14', 1.5);
    k.shape('M18,-82C30,-82 38,-68 40,-56C40,-49 32,-47 28,-52C24,-58 20,-64 16,-68Z', MADDER, 2.2).oval(34.5, -52, 5, 5, PAPER, 1.8);
  } else {
    k.line('M35,-30L35,-74', 5, PETROL).line('M35,-30L35,-74', 2, MIST).shape('M35,-93l4.5,9l8,3l-8,3l-4.5,9l-4.5,-9l-8,-3l8,-3Z', MIST, 1.4, PETROL);
    k.shape('M16,-84L38,-80L42,-54L34,-47L27,-54L15,-66Z', PETROL, 1.7).shape('M30,-57L41,-57L38,-47L31,-47Z', SLATE, 1.4);
  }
};

// ---------------------------------------------------------------------------------------------- rooks
const bricks = (k: Ink, x0: number, x1: number, y0: number, y1: number, pen: string) => {
  for (let y = y0, r = 0; y < y1; y += 9, r++) for (let x = x0 + (r % 2) * 9; x < x1 - 8; x += 18) if ((x * 7 + r * 13) % 5 < 2.4) k.line(`M${x},${y}h7M${x + 7},${y}v-4`, 1.1, pen);
};
const towerWall = (c: Color, face: boolean): Draw => (k) => {
  house(k, c);
  k.shape('M-30,-8L-27,-74L27,-74L30,-8Z', base(c), c === 'w' ? 2.6 : 1.8);
  bricks(k, -26, 27, -66, -10, c === 'w' ? SAGE : SLATE);
  if (!face) {
    if (c === 'w') k.shape('M-7,-34L-7,-48Q0,-58 7,-48L7,-34Z', PETROL, 1.8);
    else k.shape('M-4,-32L-4,-46L0,-54L4,-46L4,-32Z', MIST, 0);
    return;
  }
  if (c === 'w') {
    k.dots(-21, -30, 4.4).dots(21, -30, 4.4);
    for (const x of [-12, 12]) {
      k.shape(`M${x - 8.5},-36L${x - 8.5},-51Q${x},-66 ${x + 8.5},-51L${x + 8.5},-36Z`, '#fffdf6', 2.2);
      k.oval(x + 2, -45, 4.6, 6, PETROL, 0).oval(x + 3.8, -48, 1.7, 1.7, '#fff', 0);
    }
    k.line('M-23,-63Q-14,-71 -4,-66M4,-68Q14,-74 24,-64', 3);
    // The gate is a grin with a portcullis in it.
    k.shape('M-15,-28L16,-29C17,-14 8,-7 0,-7C-9,-7 -15,-15 -15,-28Z', MADDER, 2.2).line('M-7,-28v18M0,-28v20M8,-28v18M-13,-19h27', 1.5, PAPER).line('M-15,-28L16,-29C17,-14 8,-7 0,-7C-9,-7 -15,-15 -15,-28Z', 2.2);
  } else {
    k.shape('M-19,-30L19,-30L12,-8L-12,-8Z', MADDER, 1.6);
    for (const x of [-13.5, -4.5, 4.5, 13.5]) k.shape(`M${x - 4.4},-29.4L${x + 4.4},-29.4L${x},-19Z`, MIST, 0);
    for (const x of [-7, 0, 7]) k.shape(`M${x - 3.4},-8.6L${x + 3.4},-8.6L${x},-15Z`, MIST, 0);
    for (const s of [-1, 1]) {
      k.shape(`M${s * 5},-38L${s * 21},-38L${s * 21},-58L${s * 5},-48Z`, '#fffdf6', 1.4);
      k.oval(s * 12.5 + 1.5, -44, 3.8, 4.8, PETROL, 0);
      k.line(`M${s * 3},-50L${s * 23},-63`, 3.4);
    }
  }
};
const towerTop = (c: Color): Draw => (k) => {
  house(k, c);
  const d = c === 'w'
    ? 'M-35,-71L-37,-99L-22,-99L-22,-88L-8,-88L-8,-99L8,-99L8,-88L22,-88L22,-99L37,-99L35,-71Z'
    : 'M-34,-69L-38,-104L-30,-95L-20,-104L-19,-87L-10,-87L-10,-104L0,-95L10,-104L10,-87L19,-87L20,-104L30,-95L38,-104L34,-69Z';
  k.shape(d, c === 'w' ? STRAW : SLATE, c === 'w' ? 2.6 : 1.8);
  k.line('M-35,-79L35,-79', c === 'w' ? 1.8 : 1.4);
  if (c === 'w') for (const x of [-27, -13.5, 0, 13.5, 27]) k.oval(x, -75, 1.8, 1.8, PETROL, 0);
  else k.line('M-32,-72L-24,-78L-16,-72L-8,-78L0,-72L8,-78L16,-72L24,-78L32,-72', 1.6, MADDER);
};
const towerDeck = (c: Color): Draw => (k) => {
  house(k, c);
  k.shape('M-33,-33L33,-33L33,33L-33,33Z', c === 'w' ? '#e3d6b8' : '#16262f', 1.6);
  for (const y of [-20, -7, 7, 20]) k.line(`M-32,${y}h64`, 1);
};
const boot = (c: Color): Draw => (k) => {
  house(k, c);
  if (c === 'w') k.shape('M-8,-13L6,-13L6,-8C13,-8 15,-4 14,0L-9,0Z', PETROL, 1.6);
  else k.shape('M-8,-13L6,-13L7,-7L17,-1L17,0L-9,0Z', MADDER, 1.6);
};

/** Cuts every figure and returns how each one is put together. */
export function cutCast(deck: Deck): Record<Color, Record<PieceSymbol, Role>> {
  const cast = {} as Record<Color, Record<PieceSymbol, Role>>;
  for (const c of ['w', 'b'] as const) {
    const id = (n: string) => c + n;
    const card = (n: string, box: [number, number, number, number], draw: Draw, folds?: [number, number][], back?: Draw) => deck.add(id(n), { draw, box, folds, back });
    const fold = (half: number, depth: number): [number, number][] => [[-half, -depth], [0, 0], [half, -depth]];
    card('pBody', [-32, -52, 32, 8], pawnBody(c), fold(27, 7));
    for (let i = 0; i < 4; i++) card(`pHead${i}`, [-36, -112, 36, -36], pawnHead(c, 'calm', i), undefined, pawnHead(c, 'fright', i));
    for (const h of ['pHead0', 'pHead1', 'pHead2', 'pHead3', 'nHead', 'bHead', 'qHead', 'kHead']) deck.twin(id(`${h}~`), id(h));
    card('pArm', [0, -92, 42, 4], pawnArm(c));
    card('nBody', [-54, -110, 52, 8], horseBody(c), [[-46, -8], [-4, 0], [46, -10]]);
    card('nHead', [-10, -128, 64, -44], horseHead(c, 'calm'), undefined, horseHead(c, 'fright'));
    card('nLeg', [10, -52, 54, -8], horseLeg(c));
    card('bBody', [-32, -92, 32, 6], bishopBody(c), fold(24, 9));
    card('bHead', [-30, -152, 32, -72], bishopHead(c, 'calm'), undefined, bishopHead(c, 'fright'));
    card('bArm', [-4, -130, 46, 2], bishopArm(c));
    const pleats = [-39, -29, -19.5, -9.7, 0, 9.7, 19.5, 29, 39].map((x, i): [number, number] => [x, i % 2 ? 4.5 : -1]);
    card('qSkirt', [-46, -66, 46, 8], queenSkirt(c), pleats);
    card('qBody', [-34, -110, 34, -50], queenBody(c));
    card('qHead', [-34, -146, 34, -70], queenHead(c, 'calm'), undefined, queenHead(c, 'fright'));
    card('qArm', [0, -102, 58, -50], queenArm(c));
    card('kBody', [-46, -94, 46, 8], kingBody(c), [[-38, -13], [-16, 0], [16, 0], [38, -13]]);
    card('kHead', [-26, -150, 26, -50], kingHead(c, 'calm'), undefined, kingHead(c, 'fright'));
    card('kArm', [10, -98, 54, -26], kingArm(c));

    card('rFace', [-34, -80, 34, -4], towerWall(c, true));
    card('rSide', [-34, -80, 34, -4], towerWall(c, false));
    card('rTop', [-42, -110, 42, -64], towerTop(c));
    card('rDeck', [-36, -36, 36, 36], towerDeck(c));
    card('rBoot', [-14, -22, 24, 2], boot(c));
    const wall = (turn: number, out: number) => new Matrix4().makeRotationY(turn).multiply(new Matrix4().makeTranslation(0, 0, out));
    // Four walls glued along their edges, a wider ring of battlements on top, and a floor inside it.
    const up = new Matrix4().makeTranslation(0, 0.035, 0).multiply(new Matrix4().makeScale(1, 0.94, 1));
    const tower: [string, Matrix4][] = [0, 1, 2, 3].flatMap((i) => [
      [id(i ? 'rSide' : 'rFace'), up.clone().multiply(wall((i * Math.PI) / 2, 0.285))],
      [id('rTop'), up.clone().multiply(wall((i * Math.PI) / 2, 0.355))],
    ] as [string, Matrix4][]);
    tower.push([id('rDeck'), new Matrix4().makeTranslation(0, 0.77, 0).multiply(new Matrix4().makeRotationX(-Math.PI / 2))]);
    deck.build(id('rTower'), tower);

    const limb = (n: string, name: Limb['name'], x = 0, y = 0, z = 0, on?: Limb['name']): Limb => ({ card: id(n), name, pivot: [x / 100, -y / 100], z, on });
    cast[c] = {
      p: { height: 0.96, half: 0.27, size: 1.08, lean: LEAN, yaw: 0, limbs: [limb('pBody', 'body'), limb('pHead0', 'head', 0, -44, 0.045, 'body'), limb('pArm', 'arm', 11, -37, 0.08, 'body')] },
      n: { height: 1.2, half: 0.42, size: 0.98, lean: LEAN, yaw: 0, limbs: [limb('nBody', 'body'), limb('nHead', 'head', 9, -75, 0.05, 'body'), limb('nLeg', 'leg', 22, -37, 0.05, 'body')] },
      b: { height: 1.48, half: 0.25, size: 0.92, lean: LEAN, yaw: 0, limbs: [limb('bBody', 'body'), limb('bHead', 'head', 0, -80, 0.045, 'body'), limb('bArm', 'arm', 8, -72, 0.09, 'body')] },
      q: { height: 1.4, half: 0.4, size: 0.93, lean: LEAN, yaw: 0, limbs: [limb('qSkirt', 'skirt', 0, -58, 0.03, 'body'), limb('qBody', 'body'), limb('qHead', 'head', 0, -78, 0.05, 'body'), limb('qArm', 'arm', 10, -74, 0.09, 'body')] },
      k: { height: 1.46, half: 0.38, size: 0.93, lean: LEAN, yaw: 0, limbs: [limb('kBody', 'body'), limb('kHead', 'head', 0, -82, 0.05, 'body'), limb('kArm', 'arm', 22, -74, 0.09, 'body')] },
      r: { height: 0.95, half: 0.36, size: 0.88, lean: 25, yaw: -15, limbs: [limb('rTower', 'body'), limb('rBoot', 'leg', -13, -12, 0.2, undefined), limb('rBoot', 'leg2', 13, -12, 0.2, undefined)] },
    };
  }
  return cast;
}

/** The same drawings, flat, for the poster and the interface: a whole figure on any canvas. */
export function portrait(k: Ink, c: Color, type: PieceSymbol, who = 0, mood: Mood = 'calm') {
  const all: Record<PieceSymbol, Draw[]> = {
    p: [pawnBody(c), pawnHead(c, mood, who), pawnArm(c)], n: [horseBody(c), horseHead(c, mood), horseLeg(c)], b: [bishopBody(c), bishopHead(c, mood), bishopArm(c)],
    q: [queenBody(c), queenSkirt(c), queenHead(c, mood), queenArm(c)], k: [kingBody(c), kingHead(c, mood), kingArm(c)], r: [towerWall(c, true), towerTop(c)],
  };
  for (const draw of all[type]) draw(k);
}
