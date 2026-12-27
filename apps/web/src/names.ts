import type { Color, PieceSymbol } from '@chess/core';

export const colorName: Record<Color, string> = { w: 'White', b: 'Black' };

export const pieceName: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
