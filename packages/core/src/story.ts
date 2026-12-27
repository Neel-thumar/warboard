/**
 * What happened, as facts a storyteller can use. Everything here has already happened and is public;
 * nothing says whether a move was good, what is threatened or who is winning.
 */
import type { Color, PieceSymbol, Square } from 'chess.js';
import { pieceValue, type MoveEvent, type PieceState, type Timeline } from './events';

export type Fact =
  | 'firstBlood' | 'firstQueenFall' | 'lastStand'
  /** Takes back on the square where a friend just fell. */
  | 'recapture'
  /** Takes a piece that had itself taken someone (see Beat.avenges). */
  | 'revenge'
  /** Reaches three captures. */
  | 'veteran'
  /** A lesser piece takes a much greater one. */
  | 'giantFalls'
  /** The victim never left its first square. */
  | 'neverLeftHome'
  /** The victim was the last of its kind on its side. */
  | 'lastOfKind'
  /** Third or later capture on the same square. */
  | 'siege'
  /** The king steps out of check / a friend blocks it / the checker is taken. */
  | 'escape' | 'shield' | 'answer'
  | 'doubleCheck'
  /** A pawn stands one step from the far edge. */
  | 'threshold'
  /** A piece that travelled comes back to its first square. */
  | 'homecoming'
  /** The king is more than two rows from home for the first time. */
  | 'kingWalks'
  /** This side now has only its king. */
  | 'kingAlone'
  /** Exactly 16, 30, 44... moves without a capture. */
  | 'longHush';

export type Career = {
  id: string;
  color: Color;
  born: PieceSymbol;
  type: PieceSymbol;
  /** Every square it has stood on, starting square first. */
  path: Square[];
  /** Ids of the pieces it has taken, in order. */
  taken: string[];
  /** Ply of its last move, 0 if it has not moved. */
  moved: number;
};

export type Beat = MoveEvent & {
  facts: Fact[];
  /** The mover after this move, and the victim as it fell. */
  hero: Career;
  victim?: Career;
  /** With 'revenge': the last piece the victim had taken. */
  avenges?: string;
  /** Captures so far on the square of this capture, this one included. */
  fallenHere: number;
  /** Plies since the last capture (0 on a capture). */
  hush: number;
  /** Pieces left on the board. */
  left: number;
  /** 0 calm .. 1 storm: recent captures and checks, and how empty the board is. The same for both sides. */
  tension: number;
};

const homeRank = (color: Color) => (color === 'w' ? 1 : 8);

export function tellStory({ events, pieces }: Timeline): Beat[] {
  const careers = new Map<string, Career>(
    pieces[0]!.map((p) => [p.id, { id: p.id, color: p.color, born: p.type, type: p.type, path: [p.square], taken: [], moved: 0 }]),
  );
  const fallen = new Map<Square, number>();
  const walked = new Set<Color>();
  let hush = 0;
  let heat = 0;

  return events.map((e, i) => {
    const before = events[i - 1];
    const after = pieces[i + 1]!;
    const facts: Fact[] = [...e.firsts];
    const old = careers.get(e.id)!;
    const hero: Career = {
      ...old,
      type: e.promotion ?? old.type,
      path: [...old.path, e.to],
      taken: e.capture ? [...old.taken, e.capture.id] : old.taken,
      moved: e.ply,
    };
    careers.set(e.id, hero);
    if (e.castle) {
      const rook = careers.get(e.castle.rookId)!;
      careers.set(rook.id, { ...rook, path: [...rook.path, e.castle.to], moved: e.ply });
    }

    let victim: Career | undefined;
    let avenges: string | undefined;
    hush = e.capture ? 0 : hush + 1;
    if (e.capture) {
      const { square } = e.capture;
      victim = careers.get(e.capture.id)!;
      fallen.set(square, (fallen.get(square) ?? 0) + 1);
      if (before?.capture?.square === square) facts.push('recapture');
      if (victim.taken.length) {
        facts.push('revenge');
        avenges = victim.taken.at(-1);
      }
      if (hero.taken.length === 3) facts.push('veteran');
      if (old.type !== 'k' && pieceValue(victim.type) - pieceValue(old.type) >= 2) facts.push('giantFalls');
      if (victim.path.length === 1) facts.push('neverLeftHome');
      if (victim.type !== 'p' && !after.some((p) => p.color === victim!.color && p.type === victim!.type)) facts.push('lastOfKind');
      if (fallen.get(square)! >= 3) facts.push('siege');
      if (after.filter((p) => p.color === victim!.color).length === 1) facts.push('kingAlone');
    }
    if (before?.check) facts.push(e.piece === 'k' ? 'escape' : before.check.from.includes(e.capture?.square as Square) ? 'answer' : 'shield');
    if (e.check && e.check.from.length > 1) facts.push('doubleCheck');
    if (e.piece === 'p' && e.to[1] === (e.color === 'w' ? '7' : '2')) facts.push('threshold');
    if (e.piece !== 'p' && old.born !== 'p' && !e.castle && hero.path.length > 2 && e.to === hero.path[0]) facts.push('homecoming');
    if (e.piece === 'k' && !walked.has(e.color) && Math.abs(Number(e.to[1]) - homeRank(e.color)) > 2) {
      walked.add(e.color);
      facts.push('kingWalks');
    }
    if (hush >= 16 && (hush - 16) % 14 === 0) facts.push('longHush');

    heat = heat * 0.82 + (e.capture ? 0.16 + pieceValue(e.capture.type) * 0.02 : 0) + (e.check ? 0.14 : 0) + (e.promotion ? 0.2 : 0);
    const emptiness = 1 - after.length / Math.max(pieces[0]!.length, 1);
    return {
      ...e,
      facts,
      hero,
      ...(victim && { victim }),
      ...(avenges && { avenges }),
      fallenHere: e.capture ? fallen.get(e.capture.square)! : 0,
      hush,
      left: after.length,
      tension: e.end ? 1 : Math.min(1, heat * 0.8 + emptiness * 0.45),
    };
  });
}

/** Lines the piece up with the position before the beat, e.g. for the replay. */
export const careerAt = (beats: readonly Beat[], id: string): Career | undefined =>
  [...beats].reverse().find((b) => b.hero.id === id)?.hero;

export type Moment = { ply: number; why: Fact | 'opening' | 'castle' | 'promotion' | 'check' | 'capture' | 'offering' | 'journey' | 'ending'; weight: number };

const WEIGHTS: Partial<Record<Fact, number>> = {
  firstBlood: 6, firstQueenFall: 9, giantFalls: 5, veteran: 6, lastStand: 5, kingAlone: 6, siege: 4, revenge: 2,
  doubleCheck: 8, kingWalks: 5, homecoming: 2, threshold: 3, lastOfKind: 2, neverLeftHome: 1, recapture: 0, shield: 2, answer: 3,
};

/** The scenes of the film: the first move, the most remarkable moments in order, and the ending. */
export function keyMoments(beats: readonly Beat[], max = 7): Moment[] {
  if (!beats.length) return [];
  const last = beats.length;
  const scored = beats.map((b, i): Moment => {
    let why: Moment['why'] = b.capture ? 'capture' : 'check';
    let weight = b.capture ? pieceValue(b.capture.type) * 0.6 : 0;
    if (b.check) weight += 1.5;
    const top = [...b.facts].sort((x, y) => (WEIGHTS[y] ?? 0) - (WEIGHTS[x] ?? 0))[0];
    if (top && WEIGHTS[top]) {
      why = top;
      weight += WEIGHTS[top]!;
    }
    if (b.castle) [why, weight] = ['castle', 3];
    if (b.promotion) [why, weight] = ['promotion', 12];
    // Known only afterwards, so never said during the game: a great piece was given and not taken back.
    const next = beats[i + 1];
    if (next?.facts.includes('giantFalls') && next.capture?.id === b.id && pieceValue(b.hero.type) >= 5) {
      why = 'offering';
      weight = Math.max(weight, 10);
    }
    return { ply: b.ply, why, weight };
  });
  const picked: Moment[] = [{ ply: 1, why: 'opening', weight: 0 }];
  if (last > 1) picked.push({ ply: last, why: 'ending', weight: 99 });
  for (const m of [...scored].sort((a, b) => b.weight - a.weight || a.ply - b.ply)) {
    if (picked.length >= max || m.weight < 1.5) break;
    // Neighbouring moves belong to the same scene.
    if (picked.some((p) => Math.abs(p.ply - m.ply) < 2)) continue;
    picked.push(m);
  }
  return picked.sort((a, b) => a.ply - b.ply);
}

/** True when a position's pieces are the same people in the same places (order does not matter). */
export const samePieces = (a: readonly PieceState[], b: readonly PieceState[]) =>
  a.length === b.length && a.every((p) => b.some((q) => q.id === p.id && q.square === p.square && q.type === p.type));
