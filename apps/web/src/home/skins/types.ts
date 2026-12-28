import type { Color, PieceSymbol, WorldId } from '@chess/core';

export type G = CanvasRenderingContext2D;
/** Where everything lies on the stage, in CSS pixels. x, y: corner of square a8. */
export type Layout = { w: number; h: number; x: number; y: number; cell: number; wide: boolean; /** Seen from Black's side. */ flipped?: boolean };

/** What visitors have done to a place. It stays until the page is reloaded. */
export type Mess = {
  /** The sun hangs in the paper sky instead of the moon. */
  day: number;
  dayGoal: number;
  /** Ink dropped on the scroll: board units from a8, and how much has grown out of it. */
  blots: { x: number; y: number; seed: number; age: number }[];
  /** Seconds since the coffee was touched. */
  ripple: number;
  /** How often each piece was touched. */
  touched: Map<string, number>;
  /** Whatever else a skin wants to remember, under its own names. Numbers called `*Age` count seconds up by themselves. */
  own: Record<string, number>;
};

/** What a skin can do when it is touched. x, y in CSS pixels. */
export type Answer = {
  cell: number;
  /** Small things fly up from here: how many, their colours, their kind, how fast (px/s at a 62px square), how large. */
  fly(x: number, y: number, n: number, colors: string[], kind: 'chip' | 'drop' | 'puff', speed: number, small?: number): void;
  /** Those standing next to it jump too, a moment later. */
  neighbours(): void;
  /** One short note: Hz, seconds, loudness 0..1, wave, and the Hz it slides to. */
  tone(hz: number, seconds: number, level: number, wave?: OscillatorType, to?: number): void;
  mess: Mess;
};

export type Skin = {
  id: WorldId;
  /** Frame colours: dots and rings on the squares. */
  mark: string;
  last: string;
  /** Heavy work for `ground`, done in small steps over many frames while an earlier place is on stage. `ground` must also work without it. */
  prepare?(l: Layout, dpr: number): Generator<void, void>;
  /** Paints the resting place once: everything that does not move. */
  ground(g: G, l: Layout): void;
  /** In a square of 100 by 100, feet at y = 88. `act` 0..1: its own little trick; `hurt`: how often it was touched. */
  piece(g: G, type: PieceSymbol, color: Color, act: number, hurt: number): void;
  /** What a capture leaves on the square (100 by 100). */
  trace(g: G, seed: number, color: Color): void;
  /** Moving scenery between the ground and the pieces. `ply`: moves of the famous game (OPERA in plan.ts) played so far, with fractions. */
  life(g: G, l: Layout, t: number, mess: Mess, ply: number): void;
  /** The upper border of this place as it comes in over the one before. Runs from left to right, y from 0. */
  edge(w: number): [number, number][];
  /** Drawn along that border, inside this place. The origin is the border's left end. */
  rim(g: G, line: Path2D, w: number): void;
  /** A border that is built up as it comes in, instead of `edge` and `rim`: its upper outline from left to right, in pixels of the stage. `line`: height of the border at x. `air`: with everything that is still coming down on it, where the old words end. */
  steps?(l: Layout, line: (x: number) => number, air?: boolean): [number, number][];
  /** The border itself, drawn over both places. */
  wall?(g: G, l: Layout, line: (x: number) => number): void;
  /** How far below the border the words of this place begin to show. */
  under?(l: Layout): number;
  /** While a piece is touched, `piece` is asked for every frame, with `act` running from 0 to 1. It does all its moving itself. */
  lively?: boolean;
  /** Every touch turns a piece to its next face, `hurt` 0 to faces - 1. */
  faces?: number;
  /** A captured piece comes apart, k 0..1. At 1 it must look like its `trace`, drawn with the same seed. */
  burst?(g: G, type: PieceSymbol, color: Color, k: number, seed: number): void;
  /** Somebody touched the scenery. True if something answered. */
  touch?(l: Layout, x: number, y: number, mess: Mess): 'cup' | 'moon' | 'ink' | null;
  /** The newer way, instead of `touch`: is there something here that answers? Asked on every pointer move, changes nothing. */
  over?(l: Layout, x: number, y: number): boolean;
  /** It was touched. */
  scenery?(l: Layout, x: number, y: number, a: Answer): void;
  /** A piece was touched; it jumps by itself. x, y is its middle. */
  poke?(type: PieceSymbol, color: Color, x: number, y: number, a: Answer): void;
  /** Colour of the small shadow under the feet, if pieces have one here. */
  shadow?: string;
};

/** The same number for the same seed, always. */
export const chance = (seed: number) => { let s = seed * 7919 + 13; return () => { s = (s * 16807 + 11) % 2147483647; return (s & 0xffff) / 0x10000; }; };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const each = (fn: (file: number, rank: number, dark: boolean) => void) => { for (let i = 0; i < 64; i++) fn(i % 8, i >> 3, (i + (i >> 3)) % 2 === 1); };
/** Coordinates in the margin of the board. */
export function letters(g: G, l: Layout, font: string, color: string, gap: number, size = 0.19) {
  g.font = `${Math.max(9, l.cell * size)}px ${font}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    g.fillText('abcdefgh'[l.flipped ? 7 - i : i]!, l.x + (i + 0.5) * l.cell, l.y + (8 + gap) * l.cell);
    g.fillText(String(l.flipped ? i + 1 : 8 - i), l.x - gap * l.cell, l.y + (i + 0.5) * l.cell);
  }
}
