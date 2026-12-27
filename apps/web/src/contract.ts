/**
 * Interfaces between the app and the art, fx and audio modules.
 *
 * Board DOM (owned by board/, do not change from other modules):
 *   div.board-frame                       <- DirectorHost.frame()  (shake this)
 *     div.board                           square, 8x8 buttons [data-square]
 *     div.piece-layer (absolute, over board, pointer-events none)
 *       div.slot[data-id]                 12.5% box, positioned with translate(col*100%, row*100%).
 *                                         Captured pieces stay mounted, class "captured" (opacity 0),
 *                                         at the square where they fell.
 *         div.motion                      <- animate THIS (transform/opacity only, WAAPI)
 *           div.art > <Piece/>            (tabletop mode rotates .art)
 *     div.fx-overlay (absolute, over board) <- temporary DOM effects
 *     canvas.fx-canvas (absolute, extends 10% beyond the board on every side)
 */
import type { Color, MoveEvent, PieceSymbol, Result, Square, ArmyId, BattlefieldId, SigilId } from '@chess/core';
import type { ComponentType } from 'react';

export type Level = 'epic' | 'calm' | 'off';

// ---------- art/ (exported from art/index.ts) ----------
/** One hidden <svg> with every gradient; mounted once. colors = each side's banner hex. */
export type ArmyDefsProps = { colors: Record<Color, string> };
/** <svg viewBox="0 0 100 100" class="piece"> filling its parent. pips = captures made (0-3). */
export type PieceProps = { army: ArmyId; type: PieceSymbol; color: Color; pips?: number };
/** Heraldic emblem, <svg> filled with currentColor, filling its parent. */
export type SigilProps = { id: SigilId };
/** Full-viewport scenery behind the app (position fixed, z-index -1). stage = escalation 0..2. */
export type BackdropProps = { theme: BattlefieldId; stage: 0 | 1 | 2 };
export type ArtModule = {
  ArmyDefs: ComponentType<ArmyDefsProps>;
  Piece: ComponentType<PieceProps>;
  Sigil: ComponentType<SigilProps>;
  Backdrop: ComponentType<BackdropProps>;
};

// ---------- audio/ (exported from audio/index.ts as `audio: AudioEngine`) ----------
export type CueName =
  | 'select' | 'move' | 'capture' | 'bigCapture' | 'upset' | 'check' | 'doubleCheck' | 'checkShort'
  | 'castle' | 'promotion' | 'feat' | 'mate' | 'draw' | 'defeat' | 'lowTime' | 'start';
export type AudioEngine = {
  /** Call on a user gesture; safe to call repeatedly. */
  unlock(): void;
  /** 0..1 */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  play(cue: CueName, options?: { army?: ArmyId; piece?: PieceSymbol }): void;
  stopAll(): void;
};

// ---------- fx/ (exported from fx/index.ts) ----------
/** What the director needs from the screen. All lookups are live; any may return null. */
export type DirectorHost = {
  frame(): HTMLElement | null;
  /** The .motion node of a piece id. */
  motion(id: string): HTMLElement | null;
  overlay(): HTMLElement | null;
  canvas(): HTMLCanvasElement | null;
  /** Centre of a square as fractions 0..1 of the board; already accounts for board flip. */
  center(square: Square): { x: number; y: number };
  level(): Level;
  /** False when the OS asks for reduced motion and the user has not overridden it. */
  motionAllowed(): boolean;
  army(color: Color): ArmyId;
  /** Banner colour hex of a side. */
  banner(color: Color): string;
  /** Show a one-line text banner; destination lets the app pick the plate on the other side. */
  announce(text: string, destination: Square | null, ms: number): void;
};

export type Director = {
  /**
   * Call once, in a layout effect, right after React has rendered the position AFTER `event`
   * (so the mover is already on its final square: animate from the old square back to it).
   * dropped = the user dragged the piece there, so skip travel and play only the impact.
   */
  play(event: MoveEvent, options?: { dropped?: boolean }): void;
  /** Pieces drop into place at the start of a game. ids = all piece ids. */
  intro(pieces: { id: string; square: Square }[]): void;
  /** Game over for any reason. `kings`/`winners` are piece ids; event is the last move if it ended the game. */
  end(result: Result, context: { loserKing: string | null; winners: string[] }): void;
  select(id: string): void;
  /** Finish every effect within one frame. True if a result (end) sequence was skipped. */
  finishAll(): boolean;
  destroy(): void;
};
export type FxModule = {
  createDirector(host: DirectorHost, audio: AudioEngine): Director;
  /** Low-rate particles behind the board; renders a fixed, pointer-events-none canvas (z-index -1). */
  Ambient: ComponentType<{ theme: BattlefieldId; stage: 0 | 1 | 2; enabled: boolean }>;
};
