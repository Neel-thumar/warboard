/** The rules of an online room, as pure functions. The server only stores and delivers. */
import type { Color } from 'chess.js';
import { timeLeft, type TimeControl } from './clock';
import { getPosition, restoreGame, type Move } from './game';
import { answerDraw, checkFlag, newMatch, offerDraw, playMove, resign, type Match } from './match';
import { cleanPlayer, type ClientMessage, type CreateRoom, type Player, type Snapshot } from './protocol';
import { BANNERS, type BannerId } from './themes';

export type Seat = { token: string; player: Player };

export type Room = {
  round: number;
  match: Match;
  seats: Partial<Record<Color, Seat>>;
  /** Colour kept for whoever joins first. */
  hostColor: Color;
  rematch: Record<Color, boolean>;
};

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const noVotes = () => ({ w: false, b: false });

export function newRoom({ timeControl, color }: CreateRoom, random = Math.random()): Room {
  const hostColor = color === 'random' ? (random < 0.5 ? 'w' : 'b') : color;
  return { round: 0, match: newMatch(timeControl), seats: {}, hostColor, rematch: noVotes() };
}

const fallback: Player = { name: '', army: 'crown', banner: 'crimson', sigil: 'sun' };

/** Returns the seat for this token, taking a free one if needed. Null when both are taken by others. */
export function join(room: Room, token: string, player: Player): { room: Room; color: Color } | null {
  const held = (['w', 'b'] as const).find((c) => room.seats[c]?.token === token);
  const open = [room.hostColor, other(room.hostColor)].find((c) => !room.seats[c]);
  const color = held ?? open;
  if (!color) return null;
  const clean = cleanPlayer(player, fallback);
  const rival = room.seats[other(color)]?.player;
  // Two identical banners could not be told apart.
  if (rival?.banner === clean.banner) {
    clean.banner = (Object.keys(BANNERS) as BannerId[]).find((b) => b !== rival.banner)!;
  }
  // A seat keeps the look it started with for the whole game.
  const seat = room.seats[color] ?? { token, player: clean };
  return { room: { ...room, seats: { ...room.seats, [color]: seat } }, color };
}

const bothSeated = (room: Room) => !!(room.seats.w && room.seats.b);

function isMove(value: unknown): value is Move {
  const v = value as Partial<Move> | null;
  return (
    typeof v?.from === 'string' &&
    typeof v.to === 'string' &&
    (v.promotion === undefined || ['q', 'r', 'b', 'n'].includes(v.promotion))
  );
}

/** Applies a seated player's action. Returns the same object if it is not allowed. */
export function act(room: Room, color: Color, message: ClientMessage, now: number): Room {
  if (!bothSeated(room)) return room;
  const match = checkFlag(room.match, now);
  const settled = match === room.match ? room : { ...room, match };
  const apply = (next: Match) => (next === match ? settled : { ...settled, match: next });

  switch (message.type) {
    case 'move': {
      // The ply guards against a move sent for a position the player no longer has.
      if (!isMove(message.move) || message.ply !== match.game.moves.length) return settled;
      if (getPosition(match.game).turn !== color) return settled;
      const { from, to, promotion } = message.move;
      return apply(playMove(match, { from, to, ...(promotion && { promotion }) }, now));
    }
    case 'resign':
      return apply(resign(match, color, now));
    case 'offerDraw':
      return apply(offerDraw(match, color));
    case 'answerDraw':
      return match.drawOffer === other(color) ? apply(answerDraw(match, message.accept === true, now)) : settled;
    case 'rematch': {
      if (!match.result || settled.rematch[color]) return settled;
      const rematch = { ...settled.rematch, [color]: true };
      if (!rematch.w || !rematch.b) return { ...settled, rematch };
      // Colours swap for the new game.
      return {
        round: room.round + 1,
        match: newMatch(match.timeControl),
        seats: { w: room.seats.b, b: room.seats.w },
        hostColor: other(room.hostColor),
        rematch: noVotes(),
      };
    }
    default:
      return settled;
  }
}

/** Ends the game if a clock has run out. */
export function tick(room: Room, now: number): Room {
  const match = checkFlag(room.match, now);
  return match === room.match ? room : { ...room, match };
}

/** When the running clock reaches zero, or null. */
export function flagAt(room: Room, now: number): number | null {
  const { clock, result } = room.match;
  return !result && clock?.running ? now + timeLeft(clock, clock.running, now) : null;
}

export function snapshot(room: Room, connected: Record<Color, boolean>, now: number): Snapshot {
  return {
    round: room.round,
    match: room.match,
    players: { w: room.seats.w?.player, b: room.seats.b?.player },
    connected,
    rematch: room.rematch,
    now,
  };
}

/** Rebuilds a room read from storage, so the game object is a fresh, legal one. */
export function restoreRoom(stored: Room): Room | null {
  const game = restoreGame(stored.match.game.moves);
  return game && { ...stored, match: { ...stored.match, game } };
}

