/** The scenes that are not captures: castling, check, the unfolding of a pawn, honours, signs and endings. */
import type { Beat, Color, Gesture, PieceState, Result, Square } from '@chess/core';
import { clamp, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, thereAndBack, type Scene } from '../kit/timeline';
import { bow, go, nod, reach, shake, type Spot, type Stage } from './acting';
import { FOOT, type Figure } from './figure';
import type { Thing } from './props';

const RAD = Math.PI / 180;
/** What these scenes need besides the common stage. */
export type Rites = Stage & {
  spot(square: Square): Spot;
  /** Another figure for this scene only. */
  make(piece: PieceState): Figure;
  king(color: Color): Figure | undefined;
  /** Leans the reader's head in (null = back to the playing view). */
  look(s: Scene, t: number, dur: number, to: Spot | null, zoom?: number): void;
};
const flatLean = (f: Figure) => 87.4 - f.role.lean;
const light = (s: Scene, st: Stage, t: number, dur: number, key: 'light' | 'lonely' | 'late' | 'turn' | 'open' | 'up' | 'sky01', to: number, ease = inOut) => {
  let from: number | undefined;
  s.tween(t, dur, (v) => { from ??= st.book[key]; st.book[key] = mix(from, to, v); }, ease);
};

/** The tower folds itself flat, slides under the king's feet like a drawer, and stands up on the other side. */
export function castling(s: Scene, st: Stage, king: Figure, rook: Figure, to: Spot, rookTo: Spot) {
  const [k0, r0] = [king.x, rook.x];
  const dir = Math.sign(to.x - k0);
  nod(s, 0, 260, king, 'head', 9, thereAndBack);
  go(s, 0, 160, king, 'roll', dir * -5, outQuad);
  go(s, 110, 250, rook, 'rise', 0.03, inQuad);
  st.noise(s, 140, 'fold', r0);
  st.noise(s, 350, 'slap', r0, 0.6);
  s.tween(390, 380, (v) => { rook.x = mix(r0, rookTo.x, v); rook.grounded = v >= 1; }, inOut);
  st.noise(s, 390, 'slot', r0, 0.9);
  bow(s, 340, 140, king, 'arm', 30, outQuad);
  s.tween(420, 400, (u) => {
    king.x = mix(k0, to.x, u);
    king.lift = 4 * u * (1 - u) * 0.62;
    king.roll = dir * mix(-5, 6, u);
  }, linear);
  go(s, 820, 170, king, 'roll', 0, outBack(2));
  st.noise(s, 815, 'tap', to.x);
  bow(s, 830, 240, king, 'arm', 0, outBack(2.6));
  nod(s, 830, 420, king, 'head', 8, ring(2, 3));
  go(s, 800, 330, rook, 'rise', 1, outBack(2.6));
  st.noise(s, 800, 'fold', rookTo.x);
  st.noise(s, 960, 'thud', rookTo.x);
  shake(s, 960, 360, rook, 'roll', dir * 5, ring(2, 3));
}

/** A line of paste-on dashes runs from the piece to the king; he turns over to his other face. */
export function check(s: Scene, t: number, st: Rites, beat: Beat): number {
  const { king: square, from } = beat.check!;
  const to = st.spot(square);
  const king = st.king(beat.color === 'w' ? 'b' : 'w');
  const twice = from.length > 1;
  let end = t;
  for (const [i, q] of from.entries()) {
    const a = st.spot(q);
    const d = Math.hypot(to.x - a.x, to.z - a.z);
    const n = Math.max(2, Math.round((d - 0.7) / 0.34));
    const turn = Math.atan2(-(to.z - a.z), to.x - a.x) / RAD;
    const t0 = t + i * 90;
    for (let k = 0; k < n; k++) {
      const u = (0.42 + (k * (d - 0.84)) / Math.max(1, n - 1)) / d;
      const at = t0 + (k * 240) / n;
      let dash: Thing;
      s.call(at, () => { dash = st.put('dash', { x: mix(a.x, to.x, u), y: 0.055, z: mix(a.z, to.z, u), tilt: 90, turn, size: 0.01 }); });
      s.tween(at, 90, (v) => { dash.size = Math.max(0.01, v); }, outBack(2));
      s.tween(t0 + 620 + k * 14, 90, (v) => { dash.size = Math.max(0.01, 1 - v); if (v >= 1) dash.on = false; }, inQuad);
    }
    st.noise(s, t0, 'pluck', a.x, 0.8);
    end = Math.max(end, t0 + 720 + n * 14);
  }
  const hit = t + (twice ? 330 : 240);
  st.noise(s, hit, twice ? 'alarm' : 'gasp', to.x);
  if (king) {
    go(s, hit, 130, king, 'head', 180);
    shake(s, hit, 260, king, 'lift', 0.22, thereAndBack);
    bow(s, hit, 130, king, 'arm', 44, outQuad);
    bow(s, hit + 260, 260, king, 'arm', 0, outBack(2));
    shake(s, hit + 230, 420, king, 'roll', 7, ring(2.5, 2.4));
  }
  if (twice) {
    shake(s, hit, 520, st.book as never, 'swing' as never, 0.6, ring(3, 2.6));
    for (const f of st.figures()) if (f !== king) shake(s, hit + Math.hypot(f.homeX - to.x, f.homeZ - to.z) * 55, 260, f, 'lift', 0.1, thereAndBack);
  }
  return end;
}

/**
 * The pawn was a folded sheet all along. It lies down; the glove opens it like a cupboard; inside there is
 * more paper than there should be, folded down once, and once again. Ends with the new figure standing.
 */
export function unfolding(s: Scene, t: number, st: Rites, pawn: Figure, piece: PieceState, to: Spot): number {
  const { hand } = st;
  const tower = piece.type === 'r';
  // Something rustles.
  for (const [i, a] of [t, t + 170].entries()) {
    shake(s, a, 150, pawn, 'bend', i ? 0.16 : 0.1, thereAndBack);
    shake(s, a, 150, pawn, 'lift', 0.06, thereAndBack);
    st.noise(s, a, 'fold', to.x, 0.45);
  }
  go(s, t, 120, pawn, 'head', 180);
  go(s, t + 330, 130, pawn, 'head', 0);
  light(s, st, t, 700, 'light', 0.72);
  for (const f of st.figures()) {
    const d = Math.hypot(f.homeX - to.x, f.homeZ - to.z);
    if (f === pawn || d > 3) continue;
    go(s, t + 700 + d * 60, 260, f, 'lean', -6);
    go(s, t + 3300 + d * 70, 300, f, 'lean', 0, outBack(2));
    shake(s, t + 2930 + d * 60, 260, f, 'lift', 0.12, thereAndBack);
  }
  go(s, t + 470, 330, pawn, 'lean', flatLean(pawn), (u) => (u < 0.7 ? (u / 0.7) ** 2 : 1 - Math.sin(((u - 0.7) / 0.3) * Math.PI) * 0.07));
  st.noise(s, t + 700, 'slap', to.x, 0.6);
  // The clouds are drawn up on their strings: no cloud between the reader and the glove.
  light(s, st, Math.max(0, t - 1800), 700, 'sky01', 0, inOut);
  // Finger and thumb, at the seam nobody had noticed.
  const seam = { x: to.x, z: to.z + FOOT - 0.86 };
  s.call(t + 520, () => { Object.assign(hand, { on: true, x: seam.x + 1.4, y: 9, z: seam.z - 8, lean: 34, roll: 8, pinch: 0 }); });
  reach(s, t + 540, 420, hand, { x: seam.x, y: 0.14, z: seam.z, roll: 0 }, outCubic);
  reach(s, t + 950, 80, hand, { pinch: 1 }, outQuad);
  const OPEN = t + 1080;
  let left!: Figure;
  let right!: Figure;
  let grown!: Figure;
  let lining!: Figure;
  s.call(OPEN, () => {
    [left, right, lining] = [st.copy(pawn), st.copy(pawn), st.copy(pawn)];
    Object.assign(lining, { fade: 2, grounded: false, lift: 0 });
    st.hide(pawn);
    left.tear(-99, 0, 0, -1);
    right.tear(0, 99, 0, -1);
    left.hold(-0.29, 0);
    right.hold(0.29, 0);
    left.grounded = right.grounded = false;
    grown = st.make(piece);
    grown.creased = 1;
    Object.assign(grown, { x: to.x, z: to.z, homeX: to.x, homeZ: to.z, lift: 0.01, grounded: false });
    if (tower) grown.rise = 0.02;
    else Object.assign(grown, { lean: flatLean(grown), foldA: 178, foldB: 178 });
  });
  st.noise(s, OPEN, 'fold', to.x);
  s.tween(OPEN, 330, (v) => {
    left.turn = -176 * v;
    left.lift = 0.03 + 0.03 * v;
    left.fade = v > 0.5 ? 2 : 0;
    hand.x = to.x - 0.56 * v * v - 0.02;
    hand.y = 0.14 + Math.sin(Math.PI * v) * 0.34;
  }, inOut);
  s.tween(OPEN + 340, 130, (v) => { hand.x = mix(to.x - 0.58, to.x + 0.02, v); }, inOut);
  st.noise(s, OPEN + 480, 'fold', to.x);
  s.tween(OPEN + 480, 330, (v) => {
    right.turn = 176 * v;
    right.lift = 0.03 + 0.03 * v;
    right.fade = v > 0.5 ? 2 : 0;
    hand.x = to.x + 0.02 + 0.56 * v * v;
    hand.y = 0.14 + Math.sin(Math.PI * v) * 0.34;
  }, inOut);
  // There is more of it.
  const A = OPEN + 900;
  const flap = (at: number, dur: number, key: 'foldA' | 'foldB', line: number, half: number) => {
    st.noise(s, at, 'fold', to.x, 1.2);
    s.tween(at, dur, (v) => {
      grown[key] = 178 * (1 - v);
      const a = Math.PI * (1 - v);
      const y = (line + Math.cos(a) * half) * grown.role.size;
      hand.x = to.x + 0.36;
      hand.y = 0.12 + Math.sin(a) * half * grown.role.size;
      hand.z = to.z + FOOT - y;
    }, inOut);
  };
  reach(s, A - 90, 90, hand, { x: to.x + 0.36, y: 0.12, z: to.z + FOOT }, inOut);
  if (tower) {
    // `grown` is only made when the pawn opens: read it while the scene runs, never while it is written.
    s.tween(A, 330, (v) => { grown.rise = mix(0.02, 0.34, v); }, outBack(1.4));
    s.tween(A + 460, 200, (v) => { grown.rise = mix(0.34, 0.3, v); }, inOut);
    reach(s, A, 330, hand, { y: 0.6, z: to.z - 0.5 });
    st.noise(s, A, 'fold', to.x, 1.2);
  } else {
    flap(A, 340, 'foldA', 0.48, 0.48);
    flap(A + 480, 380, 'foldB', 0.96, Math.max(0.2, grown0(piece) - 0.96));
  }
  st.noise(s, A + 700, 'reveal', to.x);
  light(s, st, A + 480, 400, 'light', 1.12, outQuad);
  // Everybody can see now who that was. Up.
  const UP = A + 1130;
  s.tween(UP, 380, (v) => {
    grown.lean = tower ? 0 : flatLean(grown) * (1 - v);
    if (tower) grown.rise = mix(0.3, 1, v);
    const l = (grown.role.lean + grown.lean) * RAD;
    const h = grown.role.height * grown.role.size * (tower ? clamp(grown.rise) : 1);
    hand.x = to.x + 0.03;
    hand.y = h * Math.cos(l) + 0.02;
    hand.z = to.z + FOOT - h * Math.sin(l) + 0.04;
    for (const [d, k] of [[left, -1], [right, 1]] as const) {
      d.x = to.x + k * 0.31 * (1 - v);
      if (v > 0.55) d.hide = lining.hide = true;
    }
  }, outBack(1.5));
  st.noise(s, UP, 'flutter', to.x);
  st.noise(s, UP + 230, 'tap', to.x);
  s.call(UP + 200, () => { grown.grounded = true; grown.lift = 0; });
  reach(s, UP + 420, 70, hand, { pinch: 0 });
  s.tween(UP + 490, 420, (v) => { hand.y = 1.3 + v * 9; hand.z = to.z - 0.6 - v * 8; }, inQuad);
  s.call(UP + 910, () => { hand.on = false; });
  light(s, st, UP + 620, 900, 'sky01', 1, outBack(0.9));
  // She tries her arms.
  let first: number | undefined;
  s.tween(UP + 240, 620, (v) => { first ??= 0; for (const l of ['arm', 'leg'] as const) grown.joints[l] = first + v * 34; if (!tower) grown.joints.head = v * -8; }, ring(1.5, 1.6));
  return UP + 940;
  function grown0(p: PieceState) { return p.type === 'n' ? 1.2 : 1.42; }
}

/** After a third capture the stagehand pins a rosette on. The neighbours would rather stand elsewhere. */
export function honour(s: Scene, t: number, st: Rites, hero: Figure, count: number): number {
  const { hand } = st;
  const chest = { x: hero.homeX - 0.1, y: 0.62, z: hero.homeZ + FOOT - 0.12 };
  s.call(t, () => Object.assign(hand, { on: true, x: chest.x + 1.2, y: 9, z: chest.z - 7, lean: 34, roll: 8, pinch: 1 }));
  reach(s, t, 380, hand, { ...chest, roll: 0 }, outCubic);
  s.call(t + 380, () => hero.decorate(count));
  st.noise(s, t + 375, 'pin', hero.homeX);
  go(s, t + 380, 70, hero, 'lean', 7, outQuad);
  reach(s, t + 470, 70, hand, { pinch: 0 });
  s.tween(t + 540, 340, (v) => { hand.y = chest.y + v * 9; hand.z = chest.z - v * 7; }, inQuad);
  s.call(t + 880, () => { hand.on = false; });
  go(s, t + 540, 240, hero, 'lean', 0, outBack(3));
  nod(s, t + 540, 360, hero, 'head', -10, thereAndBack);
  for (const o of st.figures()) {
    const [dx, d] = [o.homeX - hero.homeX, Math.hypot(o.homeX - hero.homeX, o.homeZ - hero.homeZ)];
    if (o === hero || d > 1.6) continue;
    go(s, t + 430, 200, o, 'roll', (dx > 0 ? -7 : 7) / d, outBack(2));
    go(s, t + 830, 260, o, 'roll', 0);
  }
  return t + 900;
}
/** A queen is gone. Both houses take a bow, and the lamp is lowered for a breath. */
export function mourning(s: Scene, t: number, st: Rites): number {
  light(s, st, t, 320, 'light', 0.5);
  light(s, st, t + 1100, 420, 'light', 1);
  st.noise(s, t + 80, 'bell', 0);
  for (const f of st.figures()) {
    const late = Math.abs(f.homeX) * 25;
    go(s, t + late, 330, f, 'lean', -17);
    bow(s, t + late, 330, f, 'head', f.color === 'w' ? -7 : 7);
    go(s, t + 1080 + late, 380, f, 'lean', 0, outBack(1.4));
    bow(s, t + 1080 + late, 300, f, 'head', 0);
  }
  return t + 1550;
}
/** The first capture of the game is mended at once, with a strip of tape. It holds; it always shows. */
export function mending(s: Scene, t: number, st: Rites, to: Spot): number {
  const { hand } = st;
  s.call(t, () => Object.assign(hand, { on: true, x: to.x + 1, y: 9, z: to.z - 7, lean: 34, roll: 8, pinch: 0.4 }));
  reach(s, t, 340, hand, { x: to.x - 0.34, y: 0.1, z: to.z + 0.42, roll: 0 }, outCubic);
  st.noise(s, t + 350, 'tape', to.x);
  reach(s, t + 350, 240, hand, { x: to.x + 0.36 }, inOut);
  s.tween(t + 630, 330, (v) => { hand.y = 0.1 + v * 9; hand.z = to.z + 0.4 - v * 7; }, inQuad);
  s.call(t + 960, () => { hand.on = false; });
  return t + 970;
}
/** Nobody else is left on his side. He looks for them, both ways. */
export function alone(s: Scene, t: number, st: Rites, king: Figure): number {
  light(s, st, t, 1000, 'lonely', 1);
  st.noise(s, t + 200, 'bell', king.homeX, 0.6);
  go(s, t + 500, 170, king, 'head', 180);
  go(s, t + 980, 170, king, 'head', 0);
  go(s, t + 1300, 260, king, 'lean', -8);
  go(s, t + 1620, 260, king, 'lean', 0);
  return t + 1700;
}

export function sign(s: Scene, st: Rites, king: Figure, gesture: Gesture, size = 1) {
  const x = king.homeX;
  const arm = (list: number[], step: number) => list.forEach((a, i) => bow(s, i * step, step, king, 'arm', a * size));
  // He steps up on his toes, out of the row, so that the other house can see who means it.
  if (gesture !== 'gasp' && gesture !== 'laugh') { go(s, 0, 160, king, 'lift', 0.26 * size); go(s, 900, 200, king, 'lift', 0, inQuad); }
  if (gesture === 'greet') {
    arm([70, 42, 72, 42, 72, 0], 140);
    nod(s, 0, 840, king, 'head', 9, thereAndBack);
    st.noise(s, 0, 'flutter', x, 0.5);
    st.noise(s, 420, 'flutter', x, 0.4);
  } else if (gesture === 'salute') {
    go(s, 0, 260, king, 'lean', -20);
    bow(s, 0, 260, king, 'head', 14);
    bow(s, 0, 260, king, 'arm', -30);
    go(s, 760, 300, king, 'lean', 0, outBack(1.6));
    bow(s, 760, 300, king, 'head', 0);
    bow(s, 760, 300, king, 'arm', 0);
    st.noise(s, 40, 'fold', x, 0.6);
  } else if (gesture === 'laugh') {
    for (let i = 0; i < 5; i++) {
      shake(s, i * 150, 140, king, 'lift', 0.22, thereAndBack);
      shake(s, i * 150, 140, king, 'bend', -0.1, thereAndBack);
      st.noise(s, i * 150, 'knock', x, 0.4);
    }
    nod(s, 0, 900, king, 'head', -14, thereAndBack);
  } else {
    go(s, 0, 120, king, 'head', 180);
    shake(s, 0, 320, king, 'lift', 0.4, thereAndBack);
    bow(s, 0, 120, king, 'arm', 50, outQuad);
    bow(s, 700, 260, king, 'arm', 0, outBack(2));
    go(s, 760, 180, king, 'head', 0);
    st.noise(s, 0, 'gasp', x);
  }
}

// ----------------------------------------------------------------------------------------------- endings
/** Where a crown sits on a head, in the wearer's own units, and how large it looks there. */
export const PERCH = { k: [0.02, 1.4, 0.5], p: [0.0, 0.83, 0.62] } as const;
const KEEP = { x: 0, y: 2.18, z: -5.92 };

/** Puts the crown on somebody's head: from then on it goes where the head goes. */
const crowning = (crown: Thing, f: Figure, tip = 0) => { crown.wearer = f; crown.perch = [...PERCH[f.type === 'p' ? 'p' : 'k'], tip]; };

/** The heir: a child who happens to stand near the end of it all. Either house will do. */
export const heir = (st: Stage, near: Spot): Figure | undefined =>
  [...st.figures()].filter((f) => f.type === 'p').sort((a, b) => Math.hypot(a.homeX - near.x, a.homeZ - near.z) - Math.hypot(b.homeX - near.x, b.homeZ - near.z) || a.piece.id.localeCompare(b.piece.id))[0];

export function ending(s: Scene, st: Rites, result: Result, calm: boolean, film: boolean) {
  const { winner } = result;
  if (result.reason === 'timeout' && winner) bedtime(s, st, st.king(winner === 'w' ? 'b' : 'w'), calm);
  else if (result.reason === 'resign' && winner) putAway(s, st, winner, calm);
  else if (winner) coronation(s, st, st.king(winner), st.king(winner === 'w' ? 'b' : 'w'), calm);
  else truce(s, st, calm);
  if (film && !calm) closing(s, s.end + 700, st);
}

/** Mate. The crown is tried on at last. It was cut too small for a king because it was not cut for a king. */
function coronation(s: Scene, st: Rites, king: Figure | undefined, loser: Figure | undefined, calm: boolean) {
  const { book, hand } = st;
  if (!king || !loser) return;
  light(s, st, 0, 900, 'lonely', 0.55);
  light(s, st, 0, 900, 'light', 0.86);
  // He turns his face back, puts himself in order, and folds himself down. Nobody helps, and nobody laughs.
  go(s, 420, 230, loser, 'head', 0);
  go(s, 420, 200, loser, 'roll', 0);
  if (!calm) st.look(s, 100, 900, { x: loser.homeX, z: loser.homeZ }, 0.62);
  go(s, 900, 420, loser, 'lean', -18);
  bow(s, 900, 420, loser, 'arm', -22);
  st.noise(s, 900, 'fold', loser.homeX, 0.5);
  go(s, 1500, 300, loser, 'lean', 0);
  bow(s, 1500, 300, loser, 'arm', 0);
  go(s, 1850, 380, loser, 'rise', 0.5, inOut);
  go(s, 2330, 330, loser, 'rise', 0.03, inQuad);
  st.noise(s, 1850, 'fold', loser.homeX);
  st.noise(s, 2640, 'slap', loser.homeX, 0.6);
  st.noise(s, 2700, 'bell', loser.homeX, 0.8);
  for (const f of st.figures()) {
    if (f === loser) continue;
    const late = Math.abs(f.homeX - loser.homeX) * 40;
    go(s, 2500 + late, 340, f, 'lean', -15);
    go(s, 3300 + late, 360, f, 'lean', 0, outBack(1.4));
  }
  const child = heir(st, { x: king.homeX, z: king.homeZ });
  let crown: Thing;
  if (calm) {
    s.call(3300, () => { book.crowned = false; crown = st.put('crown', { size: 0.5 }); if (child) crowning(crown, child, 4); else crowning(crown, king, -14); });
    light(s, st, 3000, 300, 'light', 0.3);
    light(s, st, 3320, 900, 'light', 0.9);
    return;
  }
  const carry = (o: { x: number; y: number; z: number }, dy = 0.42) => Object.assign(hand, { x: o.x, y: o.y + dy, z: o.z + 0.02 });
  s.call(2600, () => Object.assign(hand, { on: true, x: 1.4, y: 9, z: -9, lean: 24, roll: 6, pinch: 0 }));
  st.look(s, 2700, 1000, { x: king.homeX * 0.5, z: king.homeZ * 0.45 - 1.4 }, 0.8);
  reach(s, 2650, 560, hand, { x: KEEP.x, y: KEEP.y + 0.42, z: KEEP.z, roll: 0 }, outCubic);
  reach(s, 3200, 80, hand, { pinch: 1 });
  s.call(3290, () => { book.crowned = false; crown = st.put('crown', { ...KEEP, size: 0.86, tilt: 12 }); });
  st.noise(s, 3290, 'pluck', 0);
  const head = () => {
    const l = (king.role.lean + king.lean) * RAD;
    const h = PERCH.k[1] * king.role.size;
    return { x: king.homeX + 0.02, y: h * Math.cos(l), z: king.homeZ + FOOT - h * Math.sin(l) + 0.05 };
  };
  const travel = (t: number, dur: number, a: () => { x: number; y: number; z: number }, b: () => { x: number; y: number; z: number }, high: number, size: number) => {
    let from: { x: number; y: number; z: number; size: number } | undefined;
    s.tween(t, dur, (v) => {
      from ??= { ...a(), size: crown.size };
      const to = b();
      crown.wearer = undefined;
      crown.x = mix(from.x, to.x, v);
      crown.y = mix(from.y, to.y, v) + Math.sin(Math.PI * v) * high;
      crown.z = mix(from.z, to.z, v);
      crown.size = mix(from.size, size, v);
      carry(crown, 0.5 * crown.size);
    }, inOut);
  };
  travel(3320, 900, () => KEEP, head, 1.2, 0.5);
  // The winner grows a little for the occasion.
  go(s, 3900, 260, king, 'lean', 8, outBack(2));
  bow(s, 3900, 300, king, 'arm', 26, outBack(2));
  const sit = (t: number, tip: number) => s.call(t, () => { crowning(crown, king, tip); });
  sit(4230, 0);
  st.noise(s, 4225, 'tap', king.homeX);
  st.look(s, 3900, 700, { x: king.homeX, z: king.homeZ }, 0.5);
  s.tween(4260, 160, (v) => { hand.y = head().y + 0.35 + v * 0.7; hand.pinch = 0; }, outQuad);
  // It sits like an egg cup on a bucket. It slides.
  s.tween(4650, 420, (v) => { if (crown.wearer) crown.perch![3] = v * 34; crown.perch![0] = 0.02 - v * 0.2; }, inQuad);
  nod(s, 4650, 420, king, 'head', -9, thereAndBack);
  const tryAgain = 5080;
  travel(tryAgain, 260, () => ({ ...head(), x: king.homeX - 0.2 }), () => ({ ...head(), y: head().y + 0.5 }), 0.1, 0.5);
  s.tween(tryAgain, 20, () => { hand.pinch = 1; }, linear);
  s.tween(tryAgain + 260, 200, (v) => { crown.y = head().y + 0.5 * (1 - v); crown.roll = 180 * v; carry(crown, 0.3); }, inQuad);
  st.noise(s, tryAgain + 450, 'poke', king.homeX);
  s.tween(tryAgain + 470, 130, (v) => { king.rise = 1 - 0.1 * v; crown.y = head().y - 0.08 * v; carry(crown, 0.3); }, thereAndBack);
  st.noise(s, tryAgain + 600, 'boing', king.homeX, 0.8);
  s.tween(tryAgain + 600, 260, (v, u) => { crown.y = head().y + 0.7 * v; crown.roll = 180 + 180 * u; carry(crown, 0.4); }, outBack(2));
  go(s, tryAgain + 640, 150, king, 'head', 180);
  go(s, tryAgain + 1120, 180, king, 'head', 0);
  go(s, tryAgain + 640, 260, king, 'lean', 0);
  bow(s, tryAgain + 640, 260, king, 'arm', 0);
  // The glove thinks. Then it goes and asks somebody shorter.
  const THINK = tryAgain + 900;
  s.tween(THINK, 420, (v) => { crown.roll = 360 + Math.sin(v * Math.PI * 2) * 12; }, linear);
  const GO = THINK + 440;
  if (child) {
    const top = () => {
      const l = child.role.lean * RAD;
      const h = PERCH.p[1] * child.role.size;
      return { x: child.homeX, y: h * Math.cos(l) + 0.02, z: child.homeZ + FOOT - h * Math.sin(l) + 0.05 };
    };
    st.look(s, GO, 800, { x: child.homeX, z: child.homeZ }, 0.46);
    travel(GO, 850, () => ({ x: crown.x, y: crown.y, z: crown.z }), top, 0.5, 0.62);
    go(s, GO + 500, 200, child, 'head', 180);
    s.call(GO + 860, () => { crowning(crown, child, 0); crown.roll = 0; });
    st.noise(s, GO + 855, 'reveal', child.homeX);
    go(s, GO + 900, 180, child, 'head', 0);
    shake(s, GO + 900, 300, child, 'lift', 0.16, thereAndBack);
    nod(s, GO + 1000, 700, child, 'arm', 30, ring(3, 2));
    reach(s, GO + 900, 60, hand, { pinch: 0 });
    s.tween(GO + 960, 520, (v) => { hand.y = 1.2 + v * 9; hand.z = child.homeZ - v * 8; }, inQuad);
    s.call(GO + 1480, () => { hand.on = false; });
    for (const f of st.figures()) {
      const d = Math.hypot(f.homeX - child.homeX, f.homeZ - child.homeZ);
      if (f === child || f === loser) continue;
      go(s, GO + 1050 + d * 60, 340, f, 'lean', -14);
      go(s, GO + 1750 + d * 60, 340, f, 'lean', 0, outBack(1.5));
    }
    light(s, st, GO + 700, 700, 'light', 1.06);
    st.look(s, GO + 2300, 900, null);
    s.call(GO + 3200, () => {});
  } else {
    // No children left. Then nobody gets all of it.
    const hers = () => ({ x: (king.homeX + loser.homeX) / 2, y: 1.3, z: (king.homeZ + loser.homeZ) / 2 });
    st.look(s, GO, 800, { x: hers().x, z: hers().z }, 0.7);
    travel(GO, 700, () => ({ x: crown.x, y: crown.y, z: crown.z }), hers, 0.3, 0.7);
    let other: Thing;
    const RIP = GO + 860;
    st.noise(s, RIP, 'tear', hers().x);
    s.call(RIP, () => {
      other = st.put('crown', { x: crown.x, y: crown.y, z: crown.z, size: 0.7 });
      Object.assign(crown.slip, { lo: -99, hi: 0, angle: 0, seed: 7 });
      Object.assign(other.slip, { lo: 0, hi: 99, angle: 0, seed: 7 });
      crown.roll = 0;
    });
    go(s, RIP + 200, 420, loser, 'rise', 1, outBack(1.6));
    const fall = (get: () => Thing, f: Figure, dx: number) => {
      let a: { x: number; y: number; z: number } | undefined;
      s.tween(RIP + 60, 700, (v) => {
        const c = get();
        a ??= { x: c.x, y: c.y, z: c.z };
        const l = f.role.lean * RAD;
        const h = PERCH.k[1] * f.role.size;
        c.x = mix(a.x, f.homeX + dx, v);
        c.y = mix(a.y, h * Math.cos(l), v) + Math.sin(Math.PI * v) * 0.4;
        c.z = mix(a.z, f.homeZ + FOOT - h * Math.sin(l) + 0.05, v);
        c.roll = Math.sin(v * 9) * 20 * (1 - v);
        if (v >= 1) crowning(c, f, dx * -40);
      }, inOut);
    };
    fall(() => crown, king, 0.1);
    fall(() => other, loser, -0.1);
    st.noise(s, RIP + 750, 'bell', 0);
    s.tween(RIP + 100, 500, (v) => { hand.y = 1.5 + v * 9; hand.z = hers().z - v * 8; }, inQuad);
    s.call(RIP + 600, () => { hand.on = false; });
    for (const k of [king, loser]) {
      go(s, RIP + 1100, 380, k, 'lean', -16);
      go(s, RIP + 1700, 380, k, 'lean', 0, outBack(1.4));
    }
    st.look(s, RIP + 2100, 800, null);
    s.call(RIP + 2900, () => {});
  }
}

/** A draw: the crown goes to the one, to the other, to the one, and is hung up again. Sun and moon share the sky. */
function truce(s: Scene, st: Rites, calm: boolean) {
  const { book, hand } = st;
  const [a, b] = [st.king('w'), st.king('b')];
  const half = Math.PI / 2;
  light(s, st, 200, 2200, 'turn', half + Math.round((book.turn - half) / Math.PI) * Math.PI);
  light(s, st, 200, 1500, 'light', 0.92);
  if (!a || !b) return;
  for (const k of [a, b]) {
    const left = k === (a.homeX <= b.homeX ? a : b);
    if (!left) {
      go(s, 300, 260, k, 'turn', 180);
      go(s, calm ? 2600 : 4700, 260, k, 'turn', 0);
    }
    go(s, 3500, 380, k, 'lean', -18);
    bow(s, 3500, 380, k, 'head', 10);
    go(s, 4150, 380, k, 'lean', 0, outBack(1.4));
    bow(s, 4150, 380, k, 'head', 0);
  }
  st.noise(s, 3500, 'bell', 0);
  for (const f of st.figures()) shake(s, 4500 + (f.homeX + 4) * 60, 280, f, 'lift', 0.12, thereAndBack);
  if (calm) return;
  let crown: Thing;
  s.call(100, () => Object.assign(hand, { on: true, x: 1.4, y: 9, z: -9, lean: 24, roll: 6, pinch: 0 }));
  reach(s, 120, 480, hand, { x: KEEP.x, y: KEEP.y + 0.42, z: KEEP.z, roll: 0 }, outCubic);
  reach(s, 600, 70, hand, { pinch: 1 });
  s.call(680, () => { book.crowned = false; crown = st.put('crown', { ...KEEP, size: 0.86, tilt: 12 }); });
  st.noise(s, 680, 'pluck', 0);
  const stops = [KEEP, over(a), over(b), over(a, 0.5), over(b, 0.2), KEEP];
  const times = [700, 1330, 2050, 2550, 3000, 3900];
  function over(k: Figure, u = 1) {
    const mid = { x: (a!.homeX + b!.homeX) / 2, z: (a!.homeZ + b!.homeZ) / 2 };
    return { x: mix(mid.x, k.homeX, u), y: 1.75, z: mix(mid.z, k.homeZ, u) - 0.35 };
  }
  for (let i = 1; i < stops.length; i++) {
    const [p, q] = [stops[i - 1]!, stops[i]!];
    s.tween(times[i - 1]!, times[i]! - times[i - 1]!, (v) => {
      Object.assign(crown, { x: mix(p.x, q.x, v), y: mix(p.y, q.y, v) + Math.sin(Math.PI * v) * 0.3, z: mix(p.z, q.z, v), size: mix(i === 1 ? 0.86 : 0.6, i === 5 ? 0.86 : 0.6, v), roll: Math.sin(v * 12) * 7 });
      Object.assign(hand, { x: crown.x, y: crown.y + 0.5 * crown.size, z: crown.z + 0.02 });
    }, inOut);
    if (i < 5) st.noise(s, times[i]! - 60, 'pluck', q.x, 0.4);
  }
  s.call(3910, () => { crown.on = false; book.crowned = true; });
  st.noise(s, 3910, 'pin', 0);
  reach(s, 3920, 60, hand, { pinch: 0 });
  s.tween(3990, 420, (v) => { hand.y = KEEP.y + 0.4 + v * 8; }, inQuad);
  s.call(4420, () => { hand.on = false; });
}

/** Resignation: he writes it himself. His whole house lies down, row after row, as they once got up. */
function putAway(s: Scene, st: Rites, winner: Color, calm: boolean) {
  const { hand } = st;
  const king = st.king(winner === 'w' ? 'b' : 'w');
  const other = st.king(winner);
  if (!king) return;
  const at = { x: king.homeX, z: king.homeZ };
  if (!calm) st.look(s, 0, 800, at, 0.66);
  go(s, 0, 200, king, 'head', 0);
  go(s, 300, 340, king, 'lean', -18);
  go(s, 820, 300, king, 'lean', 0);
  let note: Thing;
  s.call(1200, () => { king.grounded = false; });
  go(s, 1200, 240, king, 'lift', 0.3);
  for (const [t, k] of [[1350, 'foldB'], [1640, 'foldA']] as const) {
    go(s, t, 220, king, k, 178);
    st.noise(s, t + 60, 'fold', at.x);
  }
  go(s, 1960, 150, king, 'turn', 90, inQuad);
  s.call(2110, () => { king.hide = true; note = st.put('letter', { x: at.x, y: 0.55, z: at.z + 0.1, tilt: 20, turn: 90, size: 1.05 }); });
  s.tween(2110, 220, (v) => { note.turn = 90 * (1 - v); }, outBack(2));
  s.tween(2420, 300, (v) => { note.y = mix(0.55, 0.07, v); note.tilt = mix(20, 90, v); note.z = at.z + 0.1 - 0.05 * v; note.roll = -5 * v; }, inQuad);
  st.noise(s, 2700, 'tap', at.x);
  if (other) {
    go(s, 2850, 330, other, 'lean', -18);
    bow(s, 2850, 330, other, 'head', 10);
    go(s, 3500, 330, other, 'lean', 0, outBack(1.4));
    bow(s, 3500, 330, other, 'head', 0);
  }
  st.look(s, 2500, 900, null);
  for (const f of st.figures()) {
    if (f === king || f.color === winner) continue;
    const t = 2900 + (Math.sign(at.z) * (at.z - f.homeZ) + 7) * 70 + Math.abs(f.homeX) * 30;
    go(s, t, 380, f, 'rise', 0.03, (u) => (u < 0.75 ? inQuad(u / 0.75) : 1 - Math.sin(((u - 0.75) / 0.25) * Math.PI) * 0.05));
    if (f.type !== 'p') st.noise(s, t + 280, 'slap', f.homeX, 0.3);
  }
  light(s, st, 3000, 1200, 'light', 0.9);
  if (calm) return;
  // The glove straightens the letter, because somebody should.
  s.call(3300, () => Object.assign(hand, { on: true, x: at.x + 1, y: 9, z: at.z - 7, lean: 34, roll: 6, pinch: 0.6 }));
  reach(s, 3300, 460, hand, { x: at.x + 0.22, y: 0.14, z: at.z + 0.12, roll: 0 }, outCubic);
  s.tween(3780, 200, (v) => { note.roll = -5 * (1 - v); hand.x = at.x + 0.22 - 0.05 * v; }, inOut);
  s.tween(4080, 420, (v) => { hand.y = 0.14 + v * 9; hand.z = at.z + 0.12 - v * 7; }, inQuad);
  s.call(4500, () => { hand.on = false; });
}

/** Out of time: it is late, and the story stops in the middle of a sentence. Somebody turns the lamp down. */
function bedtime(s: Scene, st: Rites, late: Figure | undefined, calm: boolean) {
  const turn = st.book.turn;
  const moon = Math.PI * (1 + 2 * Math.floor((turn + 0.3) / (Math.PI * 2)));
  light(s, st, 0, 1900, 'turn', moon > turn ? moon : moon + 2 * Math.PI, inOut);
  st.noise(s, 0, 'slot', 0, 0.8);
  light(s, st, 0, 1500, 'late', 1);
  const dark = (t: number, to: number) => { s.tween(t, 60, (v) => { st.book.light = mix(st.book.light, to, v); }, linear); st.noise(s, t, 'click', -3); };
  if (calm) light(s, st, 1300, 1400, 'light', 0.5);
  else {
    dark(1900, 0.18);
    dark(2350, 0.8);
    dark(2700, 0.2);
    light(s, st, 3300, 1200, 'light', 0.42);
  }
  light(s, st, calm ? 1300 : 2700, 1200, 'lonely', 0.4);
  for (const f of st.figures()) {
    const t = 2750 + ((f.homeX * 13 + f.homeZ * 29) % 7) * 60;
    bow(s, t, 600, f, 'head', f === late ? 0 : 13 * (f.homeX < 0 ? 1 : -1));
    go(s, t, 600, f, 'lean', f === late ? 0 : 7);
  }
  if (!late) return;
  // He was just about to.
  go(s, 700, 500, late, 'roll', -7);
  bow(s, 700, 500, late, 'arm', 38);
  s.call(700, () => { late.grounded = true; });
  go(s, 3300, 260, late, 'roll', 0, outBack(2));
  bow(s, 3500, 700, late, 'arm', -14);
  go(s, 3500, 700, late, 'lean', -10);
  st.noise(s, 3400, 'bell', late.homeX, 0.5);
}

/** The film ends as books do; whatever has collected on the page stays between the pages. */
function closing(s: Scene, t: number, st: Rites) {
  const { book } = st;
  for (const f of st.figures()) go(s, t + Math.abs(f.homeZ - 4) * 30, 420, f, 'rise', 0.02, inQuad);
  light(s, st, t + 500, 500, 'up', 0, inQuad);
  light(s, st, t + 400, 700, 'sky01', 0, inQuad);
  s.tween(t + 700, 200, (v) => { book.pulled.w = book.pulled.b = 1 - v; }, inOut);
  s.call(t + 950, () => { book.shut = true; });
  light(s, st, t + 950, 1150, 'open', 0, inOut);
  light(s, st, t + 950, 1000, 'lonely', 0.3);
  st.noise(s, t + 950, 'page', 0);
  st.noise(s, t + 2020, 'thud', 0, 1.2);
  s.call(t + 2700, () => {});
}
