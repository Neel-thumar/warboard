/** The recipes. Each cue has 3 variants (0..2) and, where it matters, an army voice. */
import type { ArmyId, PieceSymbol } from '@chess/core';
import type { CueName } from '../contract';
import type { Kit } from './kit';

export type CueContext = { army: ArmyId; piece: PieceSymbol; variant: 0 | 1 | 2 };
type Recipe = (kit: Kit, c: CueContext) => void;

const WEIGHT: Record<PieceSymbol, number> = { p: 0.68, n: 0.8, b: 0.8, r: 1.15, q: 1, k: 1.1 };

/** Frequency `semitones` above `root`. */
const step = (root: number, semitones: number) => root * 2 ** (semitones / 12);

// ---------- army voices ----------
type ArmyVoice = {
  /** Metal, iron or wood on impact. */
  strike(kit: Kit, at: number, level: number, variant: number): void;
  /** A sustained melodic note: brass, dark horn, or bell-like reed. */
  horn(kit: Kit, at: number, f: number, dur: number, level: number): void;
  /** Scale degrees for rising figures. */
  scale: readonly number[];
};

const ARMIES: Record<ArmyId, ArmyVoice> = {
  crown: {
    strike(kit, at, level, v) {
      // bright clink over a short brass stab
      const f = [1320, 1400, 1245][v]!;
      kit.tone({ at, f, dur: 0.26, peak: 0.16 * level, send: 0.35 });
      kit.tone({ at, f: f * [2.76, 2.71, 2.82][v]!, dur: 0.14, peak: 0.07 * level, send: 0.35 });
      for (const [mult, detune] of [[1, -7], [1.5, 7]] as const) {
        kit.tone({ at, type: 'sawtooth', f: (f / 4) * mult, detune, attack: 0.012, dur: 0.22, peak: 0.08 * level, lp: 2800, lp2: 700, send: 0.25 });
      }
    },
    horn(kit, at, f, dur, level) {
      for (const detune of [-8, 8]) {
        kit.tone({ at, type: 'sawtooth', f, detune, attack: 0.035, dur, peak: 0.1 * level, lp: f * 6, lp2: f * 2, send: 0.35 });
      }
      kit.tone({ at, f: f * 2, attack: 0.03, dur: dur * 0.7, peak: 0.04 * level, send: 0.4 });
    },
    scale: [0, 4, 7, 12, 16, 19],
  },
  iron: {
    strike(kit, at, level, v) {
      // low anvil and a dull clang
      const f = [226, 214, 240][v]!;
      kit.tone({ at, type: 'triangle', f, dur: 0.42, peak: 0.24 * level, send: 0.3 });
      kit.tone({ at, f: f * [2.32, 2.41, 2.27][v]!, dur: 0.3, peak: 0.12 * level, send: 0.3 });
      kit.tone({ at, f: f * 5.43, dur: 0.11, peak: 0.05 * level, send: 0.3 });
      kit.tone({ at, type: 'square', f: f * 0.66, dur: 0.16, peak: 0.1 * level, lp: 900, lp2: 300 });
    },
    horn(kit, at, f, dur, level) {
      kit.tone({ at, type: 'sawtooth', f: f / 2, detune: -5, attack: 0.05, dur, peak: 0.13 * level, lp: f * 3.5, lp2: f * 1.5, send: 0.3 });
      kit.tone({ at, type: 'square', f: f / 2, detune: 9, attack: 0.05, dur, peak: 0.055 * level, lp: f * 2.5, lp2: f, send: 0.3 });
      kit.tone({ at, type: 'triangle', f, attack: 0.04, dur, peak: 0.1 * level, send: 0.3 });
    },
    scale: [0, 3, 7, 12, 15, 19],
  },
  jade: {
    strike(kit, at, level, v) {
      // wood block, then a soft gong bloom
      const wood = [820, 880, 760][v]!;
      kit.tone({ at, f: wood, f2: wood * 0.82, dur: 0.085, peak: 0.3 * level, send: 0.3 });
      kit.tone({ at, f: wood * 2.63, dur: 0.035, peak: 0.08 * level });
      const gong = [196, 185, 208][v]!;
      kit.tone({ at: at + 0.01, f: gong, f2: gong * 0.985, attack: 0.02, dur: 0.75, peak: 0.13 * level, send: 0.4 });
      kit.tone({ at: at + 0.01, f: gong * 1.48, attack: 0.035, dur: 0.6, peak: 0.07 * level, send: 0.4 });
      kit.tone({ at: at + 0.01, f: gong * 2.09, f2: gong * 2.12, attack: 0.06, dur: 0.45, peak: 0.05 * level, send: 0.4 });
    },
    horn(kit, at, f, dur, level) {
      kit.tone({ at, type: 'triangle', f, attack: 0.02, dur, peak: 0.19 * level, send: 0.45 });
      kit.tone({ at, f: f * 2.01, attack: 0.012, dur: dur * 0.65, peak: 0.07 * level, send: 0.45 });
      kit.tone({ at, f: f * 3.98, dur: dur * 0.3, peak: 0.03 * level, send: 0.45 });
    },
    scale: [0, 2, 4, 7, 9, 12],
  },
};

// ---------- shared layers ----------
function thud(kit: Kit, at: number, weight: number, v: number) {
  const body = [140, 132, 150][v]!;
  // contact click, wooden knock, low body
  kit.noise({ at, filter: 'bandpass', f: [1700, 2100, 1400][v]!, q: 0.9, dur: 0.028, peak: 0.12 * weight });
  kit.noise({ at, f: [650, 520, 800][v]!, f2: 180, dur: 0.11 * weight, peak: 0.3 * weight, send: 0.12 });
  kit.tone({ at, f: body / Math.sqrt(weight), f2: 70 / Math.sqrt(weight), dur: 0.14 * weight, peak: 0.36 * weight, send: 0.08 });
}

function drum(kit: Kit, at: number, level: number) {
  kit.tone({ at, f: 115, f2: 48, glide: 0.2, dur: 0.38, peak: 0.45 * level, send: 0.3 });
  kit.tone({ at, type: 'triangle', f: 190, f2: 90, dur: 0.12, peak: 0.14 * level, send: 0.3 });
  kit.noise({ at, f: 900, f2: 150, dur: 0.14, peak: 0.2 * level, send: 0.35 });
}

function chime(kit: Kit, at: number, f: number, dur: number, level: number) {
  kit.tone({ at, f, dur, peak: 0.09 * level, send: 0.5 });
  kit.tone({ at, f: f * 2.756, dur: dur * 0.5, peak: 0.03 * level, send: 0.5 });
}

function capture(kit: Kit, c: CueContext) {
  // slash transient, impact body, then the army's voice
  kit.noise({ filter: 'bandpass', f: [2500, 2900, 2200][c.variant]!, f2: 1500, q: 1.1, dur: 0.09, peak: 0.34, send: 0.2 });
  thud(kit, 0, Math.max(0.75, WEIGHT[c.piece]), c.variant);
  ARMIES[c.army].strike(kit, 0.004, 1, c.variant);
}

function horns(kit: Kit, c: CueContext, notes: readonly (readonly [at: number, semi: number, dur: number])[], root: number, level = 1) {
  for (const [at, semi, dur] of notes) ARMIES[c.army].horn(kit, at, step(root, semi), dur, level);
}

// ---------- cues ----------
export const CUES: Record<CueName, Recipe> = {
  select(kit, c) {
    const f = [1800, 1900, 1710][c.variant]!;
    kit.tone({ f, dur: 0.04, peak: 0.17 });
    kit.tone({ f: f * 1.5, at: 0.004, dur: 0.028, peak: 0.035, send: 0.15 });
  },

  move(kit, c) {
    thud(kit, 0, WEIGHT[c.piece], c.variant);
    // a faint trace of the army on each step
    if (c.army === 'jade') kit.tone({ f: [620, 660, 580][c.variant]!, dur: 0.05, peak: 0.07, send: 0.2 });
    else if (c.army === 'iron') kit.tone({ type: 'triangle', f: [310, 330, 292][c.variant]!, dur: 0.07, peak: 0.06 });
    else kit.tone({ f: [2350, 2500, 2220][c.variant]!, dur: 0.06, peak: 0.025, send: 0.25 });
  },

  capture,

  bigCapture(kit, c) {
    capture(kit, c);
    kit.tone({ f: [60, 56, 64][c.variant]!, f2: 42, attack: 0.008, dur: 0.4, peak: 0.42 });
    kit.noise({ f: 420, f2: 70, attack: 0.01, dur: 0.5, peak: 0.22, send: 0.4 });
    ARMIES[c.army].strike(kit, 0.075, 0.45, (c.variant + 1) % 3);
  },

  upset(kit, c) {
    const notes = [[0, 4, 7, 12], [0, 3, 7, 12], [0, 5, 7, 12]][c.variant]!;
    notes.forEach((semi, i) => {
      kit.tone({ at: i * 0.055, type: 'triangle', f: step(523, semi), dur: i === 3 ? 0.34 : 0.14, peak: 0.19, send: 0.35 });
    });
    chime(kit, 0.165, step(1046, 12), 0.35, 0.7);
  },

  check(kit, c) {
    const up = [7, 5, 8][c.variant]!;
    horns(kit, c, [[0, 0, 0.5], [0.05, up, 0.45]], 220);
    drum(kit, 0, 0.45);
  },

  doubleCheck(kit, c) {
    const up = [7, 5, 8][c.variant]!;
    horns(kit, c, [[0, 0, 0.24], [0.2, up, 0.6], [0.2, 12, 0.6]], 220);
    drum(kit, 0, 0.45);
    drum(kit, 0.2, 0.55);
  },

  checkShort(kit, c) {
    horns(kit, c, [[0, [7, 5, 8][c.variant]!, 0.2]], 220);
  },

  castle(kit, c) {
    const gap = [0.09, 0.1, 0.08][c.variant]!;
    thud(kit, 0, 0.95, c.variant);
    thud(kit, gap, 1.1, (c.variant + 1) % 3);
    ARMIES[c.army].strike(kit, gap + 0.03, 0.55, c.variant);
  },

  promotion(kit, c) {
    const { scale } = ARMIES[c.army];
    const root = [392, 370, 415][c.variant]!;
    kit.noise({ filter: 'highpass', f: 2500, f2: 6000, attack: 0.3, dur: 0.85, peak: 0.035, send: 0.6 });
    scale.slice(0, 5).forEach((semi, i) => {
      ARMIES[c.army].horn(kit, i * 0.09, step(root, semi), i === 4 ? 0.55 : 0.2, 0.75);
      chime(kit, i * 0.09 + 0.02, step(root * 4, semi), 0.3, 0.55);
    });
    // shimmer
    for (let i = 0; i < 4; i++) chime(kit, 0.46 + i * 0.065, step(root * 4, scale[(i + c.variant) % 4]! + 12), 0.3, 0.4);
  },

  feat(kit, c) {
    const { scale } = ARMIES[c.army];
    const root = [330, 311, 349][c.variant]!;
    const pickup = [0.11, 0.1, 0.12][c.variant]!;
    horns(kit, c, [[0, 0, 0.13], [pickup, 0, 0.13], [pickup * 2, scale[2]!, 0.18], [pickup * 3.4, scale[3]!, 0.6]], root, 0.85);
    ARMIES[c.army].horn(kit, pickup * 3.4, step(root, scale[2]!), 0.6, 0.55);
    drum(kit, 0, 0.45);
    drum(kit, pickup * 3.4, 0.6);
    for (let i = 0; i < 3; i++) chime(kit, pickup * 3.4 + 0.05 + i * 0.07, step(root * 4, scale[i + 1]!), 0.4, 0.6);
  },

  mate(kit, c) {
    const gap = [0.24, 0.22, 0.26][c.variant]!;
    const lead = 0.3; // silence before the first drum
    drum(kit, lead, 0.7);
    drum(kit, lead + gap, 0.8);
    drum(kit, lead + gap * 2, 1);
    const at = lead + gap * 2;
    const root = [196, 185, 208][c.variant]!;
    const third = ARMIES[c.army].scale[1]! === 3 ? 3 : 4;
    horns(kit, c, [[at, 0, 1.3], [at, 7, 1.3], [at + 0.03, 12, 1.27], [at + 0.06, 12 + third, 1.24]], root, 0.62);
    kit.tone({ at, f: root / 4, attack: 0.02, dur: 1.2, peak: 0.24 });
    kit.noise({ at, filter: 'highpass', f: 3500, attack: 0.012, dur: 1, peak: 0.05, send: 0.5 });
    ARMIES[c.army].strike(kit, at, 0.6, c.variant);
  },

  draw(kit, c) {
    const root = [220, 208, 233][c.variant]!;
    // open fifth, no third: neither side's victory
    for (const [semi, level] of [[0, 1], [7, 0.8], [12, 0.45]] as const) {
      const f = step(root, semi);
      kit.tone({ type: 'triangle', f, attack: 0.12, dur: 1.2, peak: 0.13 * level, send: 0.45 });
      kit.tone({ f, detune: 7, attack: 0.18, dur: 1.15, peak: 0.07 * level, send: 0.45 });
    }
    chime(kit, 0.05, step(root, 24), 0.7, 0.5);
  },

  defeat(kit, c) {
    const fall = [[0, -2, -5], [0, -4, -7], [0, -1, -5]][c.variant]!;
    horns(kit, c, [[0, fall[0]!, 0.34], [0.28, fall[1]!, 0.34], [0.56, fall[2]!, 0.9]], 220, 0.75);
    drum(kit, 0, 0.45);
    drum(kit, 0.56, 0.6);
  },

  lowTime(kit, c) {
    const f = [1050, 990, 1110][c.variant]!;
    kit.tone({ f, dur: 0.09, peak: 0.2, send: 0.2 });
    kit.tone({ type: 'triangle', f: f / 2, dur: 0.12, peak: 0.12 });
  },

  start(kit, c) {
    const gap = [0.11, 0.12, 0.1][c.variant]!;
    drum(kit, 0, 0.45);
    drum(kit, gap, 0.5);
    drum(kit, gap * 2, 0.75);
    horns(kit, c, [[gap * 2, 0, 0.55], [gap * 3, 7, 0.6]], [220, 208, 233][c.variant]!, 0.7);
  },
};
