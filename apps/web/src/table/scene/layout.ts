/**
 * Where everything lies, in CSS pixels. Words and objects share this one plan: the words are placed before the
 * 3D scene has loaded, and the scene then puts its objects under them, so nothing ever jumps.
 */
import type { WorldId } from '@chess/core';

export type Thing = WorldId | 'story';
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Plan = {
  w: number;
  h: number;
  tall: boolean;
  /** Pixels per table unit (about 10 cm) in the middle of the picture. */
  s: number;
  /** Camera angle in degrees above the table. */
  pitch: number;
  title: Point & { size: number };
  /** Where each object stands on the table. */
  spot: Record<Thing, Point>;
  /** What answers a touch, around the object. */
  hit: Record<Thing, Box>;
  words: Record<Thing, Point & { w: number; right?: boolean }>;
  chain: Point;
  stone: Point;
  ring: Point;
  knot: Point;
  /** The front edge of the table, and the middle of the drawer. */
  edge: number;
  drawer: number;
};

export function planFor(w: number, h: number): Plan {
  const tall = w / h < 1;
  const s = tall ? Math.min(w / 4.24, h / 9.17) : Math.min(w / 9.7, h / 6.06);
  const at = (x: number, y: number): Point => (tall ? { x: (x / 390) * w, y: (y / 844) * h } : { x: (x / 1280) * w, y: (y / 800) * h });
  const box = (p: Point, left: number, up: number, right: number, down: number): Box => ({ x: p.x - left * s, y: p.y - up * s, w: (left + right) * s, h: (up + down) * s });
  if (tall) {
    const spot = { breakfast: at(92, 285), paper: at(266, 456), ink: at(160, 640), story: at(334, 748) };
    return {
      w, h, tall, s, pitch: 57, spot,
      title: { ...at(24, 34), size: Math.min(w * 0.13, h * 0.068) },
      hit: {
        breakfast: box(spot.breakfast, 0.62, 1.4, 0.62, 0.5), paper: box(spot.paper, 1, 1.05, 1.05, 1.1),
        ink: box(spot.ink, 1.5, 0.55, 1.45, 0.75), story: box(spot.story, 0.5, 0.5, 0.45, 0.4),
      },
      words: {
        breakfast: { ...at(168, 174), w: w * 0.53 }, paper: { ...at(24, 392), w: w * 0.36 },
        ink: { ...at(24, 712), w: w * 0.62 }, story: { x: w - 24, y: spot.story.y + s * 0.34, w: w * 0.4, right: true },
      },
      chain: at(352, 66), stone: at(336, 600), ring: at(330, 232), knot: at(60, 560), edge: (806 / 844) * h, drawer: w * 0.5,
    };
  }
  const spot = { breakfast: at(238, 452), paper: at(604, 436), ink: at(988, 462), story: at(842, 172) };
  return {
    w, h, tall, s, pitch: 49, spot,
    title: { ...at(64, 52), size: Math.min(w * 0.076, h * 0.13) },
    hit: {
      breakfast: box(spot.breakfast, 0.65, 1.55, 0.65, 0.45), paper: box(spot.paper, 1.15, 1.2, 1.15, 1.1),
      ink: box(spot.ink, 1.7, 0.7, 1.7, 0.8), story: box(spot.story, 0.5, 0.5, 0.5, 0.4),
    },
    words: {
      breakfast: { ...at(126, 520), w: w * 0.21 }, paper: { ...at(494, 588), w: w * 0.23 },
      ink: { ...at(868, 578), w: w * 0.26 }, story: { ...at(912, 142), w: w * 0.15 },
    },
    chain: at(742, 78), stone: at(1180, 268), ring: at(382, 268), knot: at(1090, 690), edge: (738 / 800) * h, drawer: w * 0.5,
  };
}
