import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { getPosition, type GameState, type Piece, type PromotionPiece, type Status } from './game';

/** id = color + starting type + starting square, e.g. "wng1". It survives promotion. */
export type PieceState = Piece & { id: string };
export type First = 'firstBlood' | 'firstQueenFall' | 'lastStand';
export type Feat = 'underpromotion' | 'kingCaptures' | 'pawnMate' | 'knightMate' | 'castleMate' | 'smotheredMate';
export type Tier = 0 | 1 | 2 | 3 | 4;

export type MoveEvent = {
  ply: number;
  san: string;
  color: Color;
  /** Type that moved ('p' for a promotion). */
  piece: PieceSymbol;
  id: string;
  from: Square;
  to: Square;
  capture?: { id: string; type: PieceSymbol; square: Square; enPassant: boolean };
  castle?: { side: 'k' | 'q'; rookId: string; from: Square; to: Square };
  promotion?: PromotionPiece;
  check?: { king: Square; from: Square[] };
  /** Set when this move ended the game. */
  end?: Status;
  firsts: First[];
  feats: Feat[];
  tier: Tier;
};

/** pieces[n] is the position after n plies. Captured pieces are absent. */
export type Timeline = { events: MoveEvent[]; pieces: PieceState[][] };

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');
const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const pieceValue = (type: PieceSymbol) => VALUES[type];

/** Positive means White is ahead. */
export const materialBalance = (pieces: readonly Piece[]) =>
  pieces.reduce((sum, p) => sum + (p.color === 'w' ? 1 : -1) * VALUES[p.type], 0);

/** Battlefield escalation from the non-pawn material left (62 at the start). */
export function escalationStage(pieces: readonly Piece[]): 0 | 1 | 2 {
  const left = pieces.reduce((sum, p) => sum + (p.type === 'p' ? 0 : VALUES[p.type]), 0);
  return left > 40 ? 0 : left > 20 ? 1 : 2;
}

const FILES = 'abcdefgh';
function neighbours(square: Square): Square[] {
  const file = FILES.indexOf(square[0]!);
  const rank = Number(square[1]);
  const out: Square[] = [];
  for (let df = -1; df <= 1; df++)
    for (let dr = -1; dr <= 1; dr++) {
      const f = file + df;
      const r = rank + dr;
      if ((df || dr) && f >= 0 && f < 8 && r >= 1 && r <= 8) out.push(`${FILES[f]}${r}` as Square);
    }
  return out;
}

const startPieces = (): PieceState[] =>
  new Chess()
    .board()
    .flat()
    .filter((p) => p !== null)
    .map((p) => ({ ...p, id: `${p.color}${p.type}${p.square}` }));

export function getTimeline(state: GameState): Timeline {
  const chess = new Chess();
  let current = startPieces();
  const pieces = [current];
  const events: MoveEvent[] = [];
  const seen = new Set<First>();

  state.moves.forEach((input, index) => {
    const move = chess.move(input);
    const mover = current.find((p) => p.square === move.from)!;
    const enPassant = move.isEnPassant();
    const victimSquare = enPassant ? (`${move.to[0]}${move.from[1]}` as Square) : move.to;
    const victim = move.captured ? current.find((p) => p.square === victimSquare) : undefined;

    let castle: MoveEvent['castle'];
    if (move.isKingsideCastle() || move.isQueensideCastle()) {
      const side = move.isKingsideCastle() ? 'k' : 'q';
      const rank = move.from[1];
      const from = `${side === 'k' ? 'h' : 'a'}${rank}` as Square;
      const to = `${side === 'k' ? 'f' : 'd'}${rank}` as Square;
      castle = { side, from, to, rookId: current.find((p) => p.square === from)!.id };
    }

    const promotion = move.promotion as PromotionPiece | undefined;
    current = current
      .filter((p) => p !== victim)
      .map((p) => {
        if (p === mover) return { ...p, square: move.to, type: promotion ?? p.type };
        if (castle && p.id === castle.rookId) return { ...p, square: castle.to };
        return p;
      });
    pieces.push(current);

    let check: MoveEvent['check'];
    if (chess.inCheck()) {
      const defender = chess.turn();
      const king = current.find((p) => p.type === 'k' && p.color === defender)!.square;
      check = { king, from: chess.attackers(king, other(defender)) };
    }

    const status = getPosition({ moves: state.moves.slice(0, index + 1) }).status;
    const end = status.kind === 'playing' ? undefined : status;

    const firsts: First[] = [];
    const once = (first: First, happened: boolean) => {
      if (!happened || seen.has(first)) return;
      seen.add(first);
      firsts.push(first);
    };
    once('firstBlood', !!victim);
    once('firstQueenFall', victim?.type === 'q');
    once(
      'lastStand',
      !!victim &&
        current.some((p) => p.color === victim.color && p.type === 'p') &&
        current.every((p) => p.color !== victim.color || p.type === 'p' || p.type === 'k'),
    );

    const feats: Feat[] = [];
    if (promotion && promotion !== 'q') feats.push('underpromotion');
    if (move.piece === 'k' && victim) feats.push('kingCaptures');
    if (end?.kind === 'checkmate') {
      if (castle) feats.push('castleMate');
      if (move.piece === 'p') feats.push('pawnMate');
      if (move.piece === 'n' && !promotion) {
        const king = check!.king;
        const boxed = neighbours(king).every((s) => current.some((p) => p.square === s && p.color === chess.turn()));
        feats.push(boxed ? 'smotheredMate' : 'knightMate');
      }
    }

    let tier: Tier = 0;
    if (victim) tier = 1;
    if (victim?.type === 'q' || victim?.type === 'r' || check || castle) tier = 2;
    if (promotion || firsts.includes('firstBlood') || feats.length) tier = 3;
    if (end) tier = 4;

    events.push({
      ply: index + 1,
      san: move.san,
      color: move.color,
      piece: move.piece,
      id: mover.id,
      from: move.from,
      to: move.to,
      ...(victim && { capture: { id: victim.id, type: victim.type, square: victimSquare, enPassant } }),
      ...(castle && { castle }),
      ...(promotion && { promotion }),
      ...(check && { check }),
      ...(end && { end }),
      firsts,
      feats,
      tier,
    });
  });

  return { events, pieces };
}
