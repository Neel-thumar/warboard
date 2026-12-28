/** Messages and data shared by the server and every client (web now, mobile later). */
import type { Color } from 'chess.js';
import type { TimeControl } from './clock';
import type { Move } from './game';
import type { Match } from './match';

/** The productions a game can be played in. The web app has one folder per id. */
export const WORLD_IDS = ['classic', 'breakfast', 'paper', 'ink', 'magic', 'rail', 'cosmos', 'bricks'] as const;
export type WorldId = (typeof WORLD_IDS)[number];

/** Silent signs between two players far apart. Each world draws or words them in its own way. */
export const GESTURES = ['greet', 'salute', 'laugh', 'gasp'] as const;
export type Gesture = (typeof GESTURES)[number];

export type Player = { name: string };

export type CreateRoom = { timeControl: TimeControl | null; color: Color | 'random'; world: WorldId };

export type ClientMessage =
  /** Always first. The token is this device's secret; it gets the same seat back after a reconnect. */
  | { type: 'join'; token: string; player: Player }
  | { type: 'move'; move: Move; ply: number }
  | { type: 'resign' }
  | { type: 'offerDraw' }
  | { type: 'answerDraw'; accept: boolean }
  | { type: 'rematch' }
  /** Passed on to the other player, never stored. */
  | { type: 'gesture'; gesture: Gesture };

export type Snapshot = {
  /** Goes up with each rematch. */
  round: number;
  world: WorldId;
  match: Match;
  players: Partial<Record<Color, Player>>;
  connected: Record<Color, boolean>;
  rematch: Record<Color, boolean>;
  /** Server time when sent, to translate clock timestamps. */
  now: number;
};

export type ServerMessage =
  | { type: 'state'; you: Color; snapshot: Snapshot }
  | { type: 'gesture'; gesture: Gesture }
  | { type: 'error'; code: 'full' | 'gone' | 'replaced' | 'bad-request' };

/** Keep-alive text answered by the server without waking the room. */
export const PING = 'ping';
export const PONG = 'pong';

export const ROOM_CODE = /^[a-z2-9]{8}$/;

const oneOf = <T,>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Anything from the network or storage is untrusted. */
export function cleanPlayer(value: unknown, fallback: Player = { name: '' }): Player {
  const name = (value as Partial<Player> | null)?.name;
  return { name: typeof name === 'string' ? name.replace(/\p{C}/gu, '').slice(0, 28) : fallback.name };
}
export const cleanWorld = (value: unknown, fallback: WorldId = 'classic'): WorldId => oneOf(value, WORLD_IDS, fallback);
export const cleanGesture = (value: unknown): Gesture | null => oneOf(value, [...GESTURES, null], null);

export function cleanTimeControl(value: unknown): TimeControl | null {
  const v = value as Partial<TimeControl> | null;
  const within = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return v && within(v.minutes, 1, 180) && within(v.increment, 0, 60)
    ? { minutes: v.minutes, increment: v.increment }
    : null;
}
