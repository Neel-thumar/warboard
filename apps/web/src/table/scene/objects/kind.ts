import type { Object3D } from 'three';

/** An object that is moved from outside by one number. */
export type Unit = {
  root: Object3D;
  /** 0 asleep, 1 awake: it opens, rings, looks up. A spring drives it, so it may go a little over. */
  wake?(u: number): void;
  /** A game in this world was interrupted: it lies as it was left. */
  unfinished?(on: boolean): void;
};

/** Everything the table must know about one object. How much room it takes is in `layout.ts` (SIZE), which has to load without three.js. */
export type Kind = {
  /** How it wakes: stiffness and damping. */
  spring: [k: number, c: number];
  /** How the camera falls into it: height of the goal, how much of the way, change of angle, and a shift of the goal. */
  dive: { up: number; near: number; tilt: number; shift?: [number, number, number] };
  noise(calm: boolean): void;
  /** For every object the table does not know by name. `foot`: half its width and depth, and how round it is, for the dark at its foot. */
  make?(): Unit;
  foot?: { w: number; d: number; round: number };
};
