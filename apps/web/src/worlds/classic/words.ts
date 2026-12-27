/** What a scoresheet would say, and not a word more. */
import type { Beat, Moment, PieceSymbol, Result } from '@chess/core';

export const WORD: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const SIDE = { w: 'White', b: 'Black' };

export const opening = () => '';
export function narrate(beats: readonly Beat[]): string {
  const b = beats.at(-1);
  if (!b) return '';
  const what = b.castle ? `Castles ${b.castle.side === 'k' ? 'kingside' : 'queenside'}`
    : b.capture ? `${cap(WORD[b.piece])} takes ${WORD[b.capture.type]} on ${b.to}${b.capture.enPassant ? ', en passant' : ''}`
      : `${cap(WORD[b.piece])} to ${b.to}`;
  const new_ = b.promotion ? `, promotes to a ${WORD[b.promotion]}` : '';
  return `${what}${new_}${b.end?.kind === 'checkmate' ? ', checkmate' : b.check ? ', check' : ''}`;
}
export function epilogue({ winner }: Result) {
  return { title: winner ? `${SIDE[winner]} wins` : 'Draw', text: '' };
}
export function caption({ ply, why }: Moment, beats: readonly Beat[]): string {
  const b = beats[ply - 1];
  if (!b) return '';
  const side = SIDE[b.color], piece = WORD[b.piece], check = b.check ? ' with check' : '';
  if (b.end?.kind === 'checkmate') return `${side} gave checkmate on move ${Math.ceil(ply / 2)}.`;
  if (b.promotion) return `${side}'s pawn became a ${WORD[b.promotion]} on ${b.to}.`;
  if (b.castle) return `${side} castled ${b.castle.side === 'k' ? 'kingside' : 'queenside'}.`;
  if (why === 'opening') return `${side} began with the ${piece} to ${b.to}.`;
  if (b.capture?.type === 'q') return `The queen fell on ${b.capture.square}.`;
  if (b.capture) return `${side}'s ${piece} took a ${WORD[b.capture.type]} on ${b.capture.square}${check}.`;
  if (why === 'ending') return `The last move was the ${piece} to ${b.to}.`;
  return `${side}'s ${piece} went to ${b.to}${check}.`;
}
