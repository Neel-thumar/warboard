/** Things around a game: a move planned while the other side thinks, and the game as text for other chess programs. */
import { Chess, type Color, type Square } from 'chess.js';
import { getPosition, type GameState, type Move, type Piece } from './game';
import type { Result } from './match';

/**
 * Where a piece could go if the board allowed it. A plan is made before the other side has moved, so what stands in the
 * way does not count yet; whether the move is legal is asked when its turn comes.
 */
export function plannedTargets(state: GameState, from: Square, pieces: readonly Piece[] = getPosition(state).pieces): Square[] {
  const piece = pieces.find((p) => p.square === from);
  if (!piece) return [];
  const file = from.charCodeAt(0) - 97, rank = Number(from[1]) - 1, up = piece.color === 'w' ? 1 : -1, out: Square[] = [];
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) {
    const x = f - file, y = r - rank, dx = Math.abs(x), dy = Math.abs(y);
    if (!dx && !dy) continue;
    const straight = !dx || !dy, slant = dx === dy;
    const ok = piece.type === 'n' ? dx * dy === 2
      : piece.type === 'b' ? slant
        : piece.type === 'r' ? straight
          : piece.type === 'q' ? straight || slant
            : piece.type === 'k' ? (dx <= 1 && dy <= 1) || (dx === 2 && !dy && file === 4 && rank === (piece.color === 'w' ? 0 : 7))
              : (y === up && dx <= 1) || (!dx && y === 2 * up && rank === (piece.color === 'w' ? 1 : 6));
    if (ok) out.push(`${'abcdefgh'[f]}${r + 1}` as Square);
  }
  return out;
}

/**
 * The board as it will look if several planned moves of `color` all come true, the other side standing still. A plan
 * whose piece is gone is passed over. A pawn that arrives becomes a queen; a king that goes two files takes its rook.
 */
export function premoved<P extends Piece>(pieces: readonly P[], color: Color, plans: readonly { from: Square; to: Square }[]): P[] {
  let now = [...pieces];
  for (const { from, to } of plans) {
    const piece = now.find((p) => p.square === from && p.color === color);
    if (!piece) continue;
    const castles = piece.type === 'k' && Math.abs(to.charCodeAt(0) - from.charCodeAt(0)) === 2;
    const rook = castles && { from: `${to[0] === 'g' ? 'h' : 'a'}${from[1]}`, to: `${to[0] === 'g' ? 'f' : 'd'}${from[1]}` as Square };
    now = now.filter((p) => p.square !== to).map((p) => {
      if (p === piece) return { ...p, square: to, type: p.type === 'p' && (to[1] === '1' || to[1] === '8') ? 'q' : p.type };
      return rook && p.square === rook.from && p.color === color ? { ...p, square: rook.to } : p;
    });
  }
  return now;
}

const REASON: Partial<Record<Result['reason'], string>> = { timeout: 'time forfeit' };
/** The game in PGN, the notation every chess program reads. `date` as 2026.12.28. */
export function toPgn(state: GameState, names: Record<Color, string>, result: Result | null, date: string): string {
  const chess = new Chess(state.start);
  const score = !result ? '*' : result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2';
  const clean = (s: string) => s.replace(/["\\\n\r]/g, '').trim() || '?';
  const tags: [string, string][] = [['Event', 'Small Wars'], ['Site', '?'], ['Date', date], ['Round', '-'], ['White', clean(names.w)], ['Black', clean(names.b)], ['Result', score]];
  if (state.start) tags.push(['SetUp', '1'], ['FEN', state.start]);
  if (result) tags.push(['Termination', REASON[result.reason] ?? 'normal']);
  const words: string[] = [];
  for (const move of state.moves as Move[]) {
    const n = chess.moveNumber(), white = chess.turn() === 'w';
    if (white) words.push(`${n}.`); else if (!words.length) words.push(`${n}...`);
    words.push(chess.move(move).san);
  }
  words.push(score);
  const lines: string[] = [];
  for (const w of words) { const last = lines.length - 1; if (last >= 0 && lines[last]!.length + w.length < 79) lines[last] += ` ${w}`; else lines.push(w); }
  return `${tags.map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${lines.join('\n')}\n`;
}
