/**
 * The contract between the app and a world. A world is a complete production: place, actors, light,
 * camera, sound and interface. The app owns the rules, the players and the flow; a world only plays
 * what already happened and never decides anything.
 */
import type {
  Beat, Color, Gesture, Moment, PieceState, PieceSymbol, PromotionPiece, Result, Square, WorldId,
} from '@chess/core';
import type { ComponentType } from 'react';

export type { WorldId };

/** full = everything. calm = no camera travel, shake or flying debris, but still beautiful. */
export type Motion = 'full' | 'calm';

/**
 * How much time a scene may take. The app chooses it from clock, speed of play and settings.
 * full: untimed game. brisk: clock running (at most ~700 ms, no camera). instant: just arrive.
 * film: the replay after the game; take the camera close and take your time.
 */
export type Pace = 'full' | 'brisk' | 'instant' | 'film';

/** Pixels at each edge covered by the interface; the board must be fully visible inside the rest. `tight`: focus mode,
 *  the board takes all of that rest. */
export type Insets = { top: number; right: number; bottom: number; left: number; tight?: boolean };

export type Marks = {
  selected: Square | null;
  /** Legal squares of the selected piece. `capture` must look different from an empty target, not only by colour. */
  targets: { square: Square; capture: boolean }[];
  last: { from: Square; to: Square } | null;
  check: Square | null;
  /** Keyboard focus or mouse hover. */
  focus: Square | null;
};

export type Host = {
  /** Fill this element (position: relative, whole viewport). Add canvases here; remove them in dispose(). */
  root: HTMLElement;
  /** Current values; read them each time, they change. */
  flipped(): boolean;
  motion(): Motion;
  insets(): Insets;
  /** 0 = weak device, 1 = normal, 2 = strong. The app lowers it when frames are slow and calls resize(). */
  quality(): 0 | 1 | 2;
  /** Ask for a frame after sleeping (pointer reactions, async loads). */
  wake(): void;
  /** Null until the first touch, or when muted. Connect sounds to `out`. */
  audio(): { ctx: AudioContext; out: AudioNode } | null;
  /** A line of narration caused by a touch or a secret, in this world's voice. */
  say(line: string): void;
  /** The player found a hidden detail; the app remembers it. */
  found(secret: string): void;
};

export interface World {
  /** Shows this position at once, with every lasting trace of the beats before it (after a refresh, in review). */
  show(pieces: PieceState[], past: readonly Beat[]): void;
  /** Plays one move. The world already shows the position before it; `after` is the truth when the scene ends. */
  play(beat: Beat, after: PieceState[], pace: Pace): void;
  /** The armies enter. Runs once at the start of a game. */
  arrive(pace: Pace): void;
  /** The ending. May be called in the same tick as the last play(): let that scene finish first, then begin. */
  end(result: Result, pace: Pace): void;
  /** Jump to the end of every running scene, within this call. show/play/arrive may follow immediately. */
  skip(): void;
  /** True while a scene is playing (idle life does not count). */
  busy(): boolean;

  mark(marks: Marks): void;
  /** While dragging, the piece on `from` follows the pointer (CSS pixels in root). null = put it back or let go. */
  drag(at: { from: Square; x: number; y: number } | null): void;
  /** Which square is under this point, generous at the edges; null outside the board. */
  squareAt(x: number, y: number): Square | null;
  /** Centre and approximate size of a square on screen, in CSS pixels. */
  project(square: Square): { x: number; y: number; size: number };
  /** A touch that is not a chess action: scenery, or a piece that cannot move. True if something answered. */
  poke(x: number, y: number): boolean;
  /** Pointer moved with no button (mouse only). Return a CSS cursor or ''. */
  hover?(x: number, y: number): string;

  /** A world in the round may let the player look about: by `dx`, `dy` CSS pixels, and nearer or further by `zoom`. */
  orbit?(dx: number, dy: number, zoom?: number): void;
  /** Back to the playing view. */
  level?(): void;
  /** True while the player looks from somewhere else than the playing view. */
  readonly astray?: boolean;

  /** A silent sign from a player: that side's king (or another actor) does it. Short, never blocks play. */
  gesture?(color: Color, gesture: Gesture): void;

  /** Drives everything; nothing in a world may use its own rAF, timers or Date. Draw, then return the
   *  milliseconds until the next frame is needed: 0 = next frame, Infinity = sleep until woken. */
  frame(dt: number): number;
  resize(width: number, height: number, dpr: number): void;
  /** Film only: how close to be and where to look before the next beat. */
  shot?(shot: { kind: 'wide' | 'close' | 'follow' | 'last'; squares: Square[] }): void;
  /** The picture worth keeping of this finished game, about 1200x1500, without text. */
  poster(): Promise<HTMLCanvasElement>;
  dispose(): void;
}

export type HudSide = {
  color: Color;
  name: string;
  /** null = no clock. */
  time: number | null;
  active: boolean;
  check: boolean;
  taken: { id: string; type: PieceSymbol }[];
  /** How far this side is ahead in taken material, in pawns; 0 = level or behind. Show it as `+3` beside `taken`. */
  lead: number;
  /** Mood text or status such as "thinking", "disconnected". */
  status?: string;
  /** Opponent portrait, when there is one. */
  face?: React.ReactNode;
};
export type HudAction = { id: string; label: string; run(): void; disabled?: boolean; primary?: boolean };
/** The app decides what can be done; the world decides what the interface looks like. */
export type HudProps = {
  top: HudSide;
  bottom: HudSide;
  line: { text: string; key: number };
  actions: HudAction[];
  /** Small always-available controls: sound, tactical view, settings. */
  tools: HudAction[];
  /** Online or against an opponent: silent signs the player can send. */
  gestures?: { id: Gesture; label: string; run(): void }[];
  /** The moves in short notation, for an interface that lists them; `view` is how many are shown. */
  moves: string[];
  view: number;
  onView(ply: number): void;
  /** Whose turn it is, and the buttons that walk through the game. Give it one full row of its own (it is 44px high), near
   *  `bottom`. It takes its colours from the skin's custom properties; restyle `.walk` for your material. */
  walk: React.ReactNode;
  /** Opens the story so far (also when the narration line is pressed). */
  onHistory(): void;
  notice?: React.ReactNode;
};
export type PromotionProps = { color: Color; onChoose(piece: PromotionPiece): void; onCancel(): void };

/** Default export of worlds/<id>/index.ts(x), loaded only when needed. */
export type WorldModule = {
  id: WorldId;
  title: string;
  /** Names of the two sides, used in results and narration, e.g. { w: 'the China', b: 'the Iron' }. */
  sides: Record<Color, string>;
  /** Name of one piece as a character, stable for the whole game, e.g. "Dot, the youngest egg". '' = just its kind. */
  character(id: string, type: PieceSymbol): string;
  pieceWord: Record<PieceSymbol, string>;
  /** The storyteller. Gets every beat so far (the last one just happened). '' = silence, which is often best. */
  narrate(beats: readonly Beat[]): string;
  opening(): string;
  /** `beats` is the whole game. */
  epilogue(result: Result, beats: readonly Beat[]): { title: string; text: string };
  /** One line over a scene of the film, told in the past tense, knowing how the game ended. '' = no words. */
  caption(moment: Moment, beats: readonly Beat[]): string;
  create(host: Host): World;
  Hud: ComponentType<HudProps>;
  Promotion: ComponentType<PromotionProps>;
  /**
   * Class put on <html>. Your CSS sets these custom properties under it, which style every shared sheet, dialog,
   * the setup sentence, the ending and the film: --sheet (background), --ink (text), --soft (secondary text),
   * --line (hairlines), --accent (small), --on-accent, --font-title, --font-text, --round (corner radius).
   * Text contrast at least 4.5:1. You may also style the shared class names listed in styles/shell.css.
   */
  skin: string;
  /** Hidden details: id and a hint that does not spoil it. */
  secrets: Record<string, string>;
};
