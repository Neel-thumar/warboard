/** Messages and data shared by the server and every client (web now, mobile later). */
import type { Color } from 'chess.js';
import type { TimeControl } from './clock';
import type { Move } from './game';
import type { Match } from './match';
import { ARMY_IDS, BANNERS, SIGIL_IDS, type ArmyId, type BannerId, type SigilId } from './themes';

export type Player = { name: string; army: ArmyId; banner: BannerId; sigil: SigilId };

export type CreateRoom = { timeControl: TimeControl | null; color: Color | 'random' };

export type ClientMessage =
  /** Always first. The token is this device's secret; it gets the same seat back after a reconnect. */
  | { type: 'join'; token: string; player: Player }
  | { type: 'move'; move: Move; ply: number }
  | { type: 'resign' }
  | { type: 'offerDraw' }
  | { type: 'answerDraw'; accept: boolean }
  | { type: 'rematch' };

export type Snapshot = {
  /** Goes up with each rematch. */
  round: number;
  match: Match;
  players: Partial<Record<Color, Player>>;
  connected: Record<Color, boolean>;
  rematch: Record<Color, boolean>;
  /** Server time when sent, to translate clock timestamps. */
  now: number;
};

export type ServerMessage =
  | { type: 'state'; you: Color; snapshot: Snapshot }
  | { type: 'error'; code: 'full' | 'gone' | 'replaced' | 'bad-request' };

/** Keep-alive text answered by the server without waking the room. */
export const PING = 'ping';
export const PONG = 'pong';

export const ROOM_CODE = /^[a-z2-9]{8}$/;

const oneOf = <T,>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Anything from the network or storage is untrusted. */
export function cleanPlayer(value: unknown, fallback: Player): Player {
  const v = (value ?? {}) as Partial<Record<keyof Player, unknown>>;
  return {
    name: typeof v.name === 'string' ? v.name.replace(/\p{C}/gu, '').slice(0, 20) : fallback.name,
    army: oneOf(v.army, ARMY_IDS, fallback.army),
    banner: oneOf(v.banner, Object.keys(BANNERS) as BannerId[], fallback.banner),
    sigil: oneOf(v.sigil, SIGIL_IDS, fallback.sigil),
  };
}

export function cleanTimeControl(value: unknown): TimeControl | null {
  const v = value as Partial<TimeControl> | null;
  const within = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return v && within(v.minutes, 1, 180) && within(v.increment, 0, 60)
    ? { minutes: v.minutes, increment: v.increment }
    : null;
}
