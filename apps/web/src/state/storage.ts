import {
  cleanPlayer, cleanTimeControl, cleanWorld, newMatch, restoreGame, setPaused,
  type Color, type Match, type TimeControl, type WorldId,
} from '@chess/core';

/** null = follow the device: calm when reduced motion is requested, otherwise full. */
export type MotionSetting = 'full' | 'calm' | 'off' | null;
export type Settings = {
  motion: MotionSetting;
  sound: boolean;
  volume: number;
  hints: boolean;
  coords: boolean;
  /** Turn the table to whoever is to move (two players, one device). */
  autoFlip: boolean;
  /** Premove: a move may be made while the other side thinks. */
  plan: boolean;
  /** For fast games: nothing is animated, the computer answers at once, a pawn becomes a queen unasked. */
  speed: boolean;
  /** The plain 2D board. */
  tactical: boolean;
};

/** Who sits at the table. */
export type Mode =
  | { kind: 'duo' }
  | { kind: 'solo'; opponent: string; you: Color }
  | { kind: 'story'; chapter: string; opponent: string; you: Color };

/** The last answers to "who plays?", so that a returning player only has to say "begin". */
export type Wish = {
  world: WorldId;
  against: string;
  you: Color | 'random';
  names: Record<Color, string>;
  timeControl: TimeControl | null;
};

export type SavedGame = { match: Match; world: WorldId; mode: Mode; flipped: boolean };
/** The last finished game: it leaves a trace on the table. */
export type Last = { world: WorldId; result: Color | 'draw' };
export type Saved = { settings: Settings; wish: Wish; game: SavedGame | null; found: string[]; chapters: string[]; last: Last | null };

const KEY = 'warboard.v2';
const OLD_KEY = 'warboard.v1';

function readJson(key: string): any {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be full or blocked; the game still works without it.
  }
}

const oneOf = <T,>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);
const text = (value: unknown, fallback: string) => (typeof value === 'string' ? value.slice(0, 40) : fallback);
const texts = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
const side = (value: unknown): Color => (value === 'b' ? 'b' : 'w');

function cleanMode(value: any): Mode {
  if (value?.kind === 'solo') return { kind: 'solo', opponent: text(value.opponent, ''), you: side(value.you) };
  if (value?.kind === 'story') {
    return { kind: 'story', chapter: text(value.chapter, ''), opponent: text(value.opponent, ''), you: side(value.you) };
  }
  return { kind: 'duo' };
}

// The moves are replayed so that a damaged or edited save cannot produce an illegal position.
function cleanMatch(value: any): Match | null {
  try {
    const start = typeof value.game.start === 'string' ? value.game.start : undefined;
    const game = restoreGame(value.game.moves, start);
    if (!game) return null;
    const fresh = newMatch(cleanTimeControl(value.timeControl), start);
    return {
      ...fresh,
      game,
      clock: fresh.clock && { ...fresh.clock, ...value.clock },
      result: value.result ?? null,
      drawOffer: value.drawOffer ?? null,
      offeredAt: value.offeredAt ?? {},
    };
  } catch {
    return null;
  }
}

export function load(): Saved {
  const v = readJson(KEY);
  const s = v?.settings;
  const w = v?.wish;
  // A game started before the worlds existed can still be finished.
  const game = v ? v.game : readJson(OLD_KEY);
  const match = game?.match && cleanMatch(game.match);
  return {
    settings: {
      motion: oneOf<MotionSetting>(s?.motion, ['full', 'calm', 'off'], null),
      sound: bool(s?.sound, true),
      volume: Number.isFinite(s?.volume) ? Math.min(1, Math.max(0, s.volume)) : 0.7,
      hints: bool(s?.hints, true),
      coords: bool(s?.coords, false),
      autoFlip: bool(s?.autoFlip, false),
      plan: bool(s?.plan, true),
      speed: bool(s?.speed, false),
      tactical: bool(s?.tactical, false),
    },
    wish: {
      world: cleanWorld(w?.world),
      against: text(w?.against, ''),
      you: oneOf<Color | 'random'>(w?.you, ['w', 'b', 'random'], 'w'),
      names: { w: cleanPlayer({ name: w?.names?.w }).name, b: cleanPlayer({ name: w?.names?.b }).name },
      timeControl: cleanTimeControl(w?.timeControl),
    },
    game: match ? { match, world: cleanWorld(game.world), mode: cleanMode(game.mode), flipped: bool(game.flipped, false) } : null,
    found: texts(v?.found),
    chapters: texts(v?.chapters),
    last: v?.last ? { world: cleanWorld(v.last.world), result: oneOf<Color | 'draw'>(v.last.result, ['w', 'b', 'draw'], 'draw') } : null,
  };
}

export function save(saved: Saved) {
  const { game } = saved;
  // A running clock is stored paused, so time does not drain while the page is closed.
  const stored = game?.match.clock?.running ? { ...game, match: setPaused(game.match, true, Date.now()) } : game;
  writeJson(KEY, { ...saved, game: stored });
}
