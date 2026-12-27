/** Travel by piece type, two variants each. Transform and opacity only. */
import { ANTICIPATION_MS, HITSTOP_MS, SETTLE_MS, type PieceSymbol } from '@chess/core';

type Pose = {
  /** Time within the flight, 0..1. */
  t: number;
  /** Progress from the old square (0) to the new one (1). */
  p: number;
  /** Extra offset in % of a square. */
  x?: number;
  y?: number;
  rot?: number;
  sx?: number;
  sy?: number;
  o?: number;
};

/** `side` is +1 when moving right on screen, -1 when moving left. */
// Segments are linear (easing each one would stutter), so acceleration is written into `p`.
type Flight = (side: number) => { poses: Pose[]; land?: 'squash' | 'slam' };

export const TRAVEL: Record<PieceSymbol, [Flight, Flight]> = {
  p: [
    // two quick steps
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.25, p: 0.25, y: -12, rot: 4 * s }, { t: 0.5, p: 0.5 }, { t: 0.75, p: 0.75, y: -12, rot: -4 * s }, { t: 1, p: 1 }] }),
    // short hop
    () => ({ poses: [{ t: 0, p: 0, sx: 1.08, sy: 0.9 }, { t: 0.5, p: 0.5, y: -34, sx: 0.94, sy: 1.08 }, { t: 1, p: 1 }], land: 'squash' }),
  ],
  n: [
    // high arc with tilt
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.25, p: 0.18, y: -65, rot: -12 * s }, { t: 0.55, p: 0.55, y: -92, sx: 1.1, sy: 1.1 }, { t: 0.82, p: 0.88, y: -48, rot: 12 * s }, { t: 1, p: 1 }], land: 'squash' }),
    // low leap with twist
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.45, p: 0.45, y: -38, rot: 16 * s, sx: 0.8 }, { t: 0.75, p: 0.8, y: -24, rot: -9 * s, sx: 1.06 }, { t: 1, p: 1 }], land: 'squash' }),
  ],
  b: [
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.3, p: 0.22, rot: 11 * s }, { t: 0.75, p: 0.82, rot: 8 * s }, { t: 1, p: 1, rot: -3 * s }] }),
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.5, p: 0.66, rot: 6 * s, y: -6 }, { t: 1, p: 1 }] }),
  ],
  r: [
    // heavy ease-in, slam
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.3, p: 0.08, rot: -4 * s }, { t: 0.7, p: 0.45, y: -9 }, { t: 1, p: 1, sx: 1.04, sy: 0.96 }], land: 'slam' }),
    // grind
    () => ({ poses: [{ t: 0, p: 0 }, { t: 0.2, p: 0.12, x: 2.5, rot: 2 }, { t: 0.4, p: 0.28, x: -2.5, rot: -2 }, { t: 0.6, p: 0.5, x: 2.5, rot: 2 }, { t: 0.8, p: 0.74, x: -2, rot: -1.5 }, { t: 1, p: 1 }], land: 'slam' }),
  ],
  q: [
    // sweeping glide
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.3, p: 0.22, y: -22, rot: 9 * s }, { t: 0.65, p: 0.7, y: -20, rot: 6 * s, sx: 1.08, sy: 1.08 }, { t: 1, p: 1 }] }),
    // vanish, streak, arrive
    () => ({ poses: [{ t: 0, p: 0 }, { t: 0.28, p: 0.04, sx: 0.3, sy: 1.3, o: 0 }, { t: 0.68, p: 0.96, sx: 0.3, sy: 1.3, o: 0 }, { t: 1, p: 1 }] }),
  ],
  k: [
    // slow measured step
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.28, p: 0.3, y: -10, rot: 2 * s }, { t: 0.5, p: 0.5 }, { t: 0.78, p: 0.76, y: -10, rot: -2 * s }, { t: 1, p: 1 }] }),
    // mantle sway
    (s) => ({ poses: [{ t: 0, p: 0 }, { t: 0.3, p: 0.25, rot: -6 * s, sx: 1.05, sy: 1.05 }, { t: 0.7, p: 0.75, rot: 6 * s, sx: 1.05, sy: 1.05 }, { t: 1, p: 1 }] }),
  ],
};

export type Travel = { frames: Keyframe[]; duration: number };

type Args = {
  piece: PieceSymbol;
  variant: 0 | 1;
  /** Old square relative to the new one, in % of a square. */
  dx: number;
  dy: number;
  ms: number;
  tilt: number;
  strike: boolean;
  /** 'glide' for Off and reduced motion. */
  style: 'full' | 'glide';
};

export function travelFrames({ piece, variant, dx, dy, ms, tilt, strike, style }: Args): Travel {
  const frame = (pose: Pose, offset: number, easing?: string): Keyframe => ({
    offset,
    transform:
      `translate(${dx * (1 - pose.p) + (pose.x ?? 0)}%, ${dy * (1 - pose.p) + (pose.y ?? 0)}%) ` +
      `rotate(${pose.rot ?? 0}deg) scale(${pose.sx ?? 1}, ${pose.sy ?? 1})`,
    opacity: pose.o ?? 1,
    ...(easing && { easing }),
  });
  if (style === 'glide') {
    return { frames: [frame({ t: 0, p: 0 }, 0, 'ease-out'), frame({ t: 1, p: 1 }, 1)], duration: ms };
  }

  const flight = TRAVEL[piece][variant](dx > 0 ? -1 : 1);
  const poses = flight.poses.map((q, i) => (i && i < flight.poses.length - 1 ? { ...q, rot: (q.rot ?? 0) + tilt } : q));

  if (strike) {
    // Distance in squares: wind up 8% of a square backwards and stop just short of the victim.
    const squares = Math.max(1, Math.hypot(dx, dy) / 100);
    const contact = 1 - 0.3 / squares;
    const total = ANTICIPATION_MS + ms + HITSTOP_MS + SETTLE_MS;
    const back = -0.08 / squares;
    const at = (time: number) => time / total;
    const held: Pose = { t: 1, p: contact, sx: 1.12, sy: 1.12 };
    return {
      duration: total,
      frames: [
        frame({ t: 0, p: 0 }, 0, 'ease-out'),
        ...poses.map((q, i) => {
          const last = i === poses.length - 1;
          const pose = i === 0 ? { ...q, p: back, sx: 0.96, sy: 0.96 } : last ? held : { ...q, p: q.p * contact };
          return frame(pose, at(ANTICIPATION_MS + q.t * ms));
        }),
        frame(held, at(ANTICIPATION_MS + ms + HITSTOP_MS), 'cubic-bezier(.3,0,.2,1)'),
        frame({ t: 1, p: 1, sx: 1.14, sy: 0.9 }, at(total - SETTLE_MS * 0.6)),
        frame({ t: 1, p: 1 }, 1),
      ],
    };
  }

  const land = flight.land ? (flight.land === 'slam' ? 110 : 80) : 0;
  const total = ms + land;
  const frames = poses.map((q) => frame(q, (q.t * ms) / total));
  if (land) {
    const [sx, sy] = flight.land === 'slam' ? [1.16, 0.84] : [1.1, 0.89];
    frames.push(frame({ t: 1, p: 1, sx, sy }, (ms + land * 0.35) / total, 'ease-out'), frame({ t: 1, p: 1 }, 1));
  }
  return { frames, duration: total };
}
