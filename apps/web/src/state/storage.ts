import {
  ARMY_IDS, BANNERS, BATTLEFIELDS, SIGIL_IDS, makeMove, newGame, newMatch, setPaused,
  type ArmyId, type BannerId, type BattlefieldId, type Color, type Match, type SigilId, type TimeControl,
} from '@chess/core';
import type { Level } from '../contract';

export type Player = { name: string; army: ArmyId; banner: BannerId; sigil: SigilId };
export type Settings = {
  /** null = follow the OS: Calm when reduced motion is requested, otherwise Epic. */
  level: Level | null;
  sound: boolean;
  volume: number;
  battlefield: BattlefieldId | 'surprise';
  autoFlip: boolean;
  tabletop: boolean;
  hints: boolean;
  scars: boolean;
  coords: boolean;
  banners: boolean;
  players: Record<Color, Player>;
  timeControl: TimeControl | null;
};

export const defaultSettings: Settings = {
  level: null,
  sound: true,
  volume: 0.6,
  battlefield: 'surprise',
  autoFlip: false,
  tabletop: false,
  hints: true,
  scars: true,
  coords: true,
  banners: true,
  players: {
    w: { name: '', army: 'crown', banner: 'crimson', sigil: 'sun' },
    b: { name: '', army: 'iron', banner: 'azure', sigil: 'wolf' },
  },
  timeControl: null,
};

export type Saved = { settings: Settings; match: Match | null; field: BattlefieldId; flipped: boolean };

const KEY = 'warboard.v1';
const SCORE_KEY = 'warboard.score';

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

function timeControl(value: any): TimeControl | null {
  return Number.isFinite(value?.minutes) && Number.isFinite(value?.increment) && value.minutes > 0
    ? { minutes: value.minutes, increment: value.increment }
    : null;
}

function player(value: any, fallback: Player): Player {
  return {
    name: typeof value?.name === 'string' ? value.name.slice(0, 20) : fallback.name,
    army: oneOf(value?.army, ARMY_IDS, fallback.army),
    banner: oneOf(value?.banner, Object.keys(BANNERS) as BannerId[], fallback.banner),
    sigil: oneOf(value?.sigil, SIGIL_IDS, fallback.sigil),
  };
}

function settings(value: any): Settings {
  const d = defaultSettings;
  return {
    level: oneOf<Level | null>(value?.level, ['epic', 'calm', 'off'], null),
    sound: bool(value?.sound, d.sound),
    volume: Number.isFinite(value?.volume) ? Math.min(1, Math.max(0, value.volume)) : d.volume,
    battlefield: oneOf(value?.battlefield, ['surprise', ...(Object.keys(BATTLEFIELDS) as BattlefieldId[])], d.battlefield),
    autoFlip: bool(value?.autoFlip, d.autoFlip),
    tabletop: bool(value?.tabletop, d.tabletop),
    hints: bool(value?.hints, d.hints),
    scars: bool(value?.scars, d.scars),
    coords: bool(value?.coords, d.coords),
    banners: bool(value?.banners, d.banners),
    players: { w: player(value?.players?.w, d.players.w), b: player(value?.players?.b, d.players.b) },
    timeControl: timeControl(value?.timeControl),
  };
}

// The moves are replayed so that a damaged or edited save cannot produce an illegal position.
function match(value: any): Match | null {
  try {
    let game = newGame();
    for (const move of value.game.moves) {
      const next = makeMove(game, move);
      if (!next) return null;
      game = next;
    }
    const fresh = newMatch(timeControl(value.timeControl));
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
  const value = readJson(KEY);
  return {
    settings: settings(value?.settings),
    match: match(value?.match),
    field: oneOf(value?.field, Object.keys(BATTLEFIELDS) as BattlefieldId[], 'dawn'),
    flipped: bool(value?.flipped, false),
  };
}

export function save(saved: Saved) {
  // A running clock is stored paused, so time does not drain while the page is closed.
  const running = saved.match?.clock?.running;
  writeJson(KEY, { ...saved, match: running ? setPaused(saved.match!, true, Date.now()) : saved.match });
}

/** Session score for a pair of named players, in half points. */
export type Score = Record<string, number>;
const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort());

export function readScore(a: string, b: string): Score {
  return readJson(SCORE_KEY)?.[pairKey(a, b)] ?? {};
}

export function addScore(a: string, b: string, winner: string | null) {
  const all = readJson(SCORE_KEY) ?? {};
  const score: Score = all[pairKey(a, b)] ?? {};
  for (const name of [a, b]) score[name] = (score[name] ?? 0) + (winner === name ? 2 : winner ? 0 : 1);
  writeJson(SCORE_KEY, { ...all, [pairKey(a, b)]: score });
}

export function resetScore(a: string, b: string) {
  const all = readJson(SCORE_KEY) ?? {};
  delete all[pairKey(a, b)];
  writeJson(SCORE_KEY, all);
}
