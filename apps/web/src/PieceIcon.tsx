import type { Color, PieceSymbol } from '@chess/core';
import type { ReactNode } from 'react';

// Original artwork on a 45x45 grid, so there is no third-party license to carry.
const base = <path d="M10 40h25v-4l-3-3H13l-3 3z" />;

const shapes: Record<PieceSymbol, ReactNode> = {
  p: (
    <>
      <path d="M15 33c1-7 4-9 5-13h5c1 4 4 6 5 13z" />
      <circle cx="22.5" cy="15" r="6" />
    </>
  ),
  r: <path d="M14 33l2-16-4-3V7h5v3h3V7h5v3h3V7h5v7l-4 3 2 16z" />,
  n: (
    <>
      <path d="M14 33c0-8 8-10 8-15l-6 5-5-3 7-11 3-1 1-4 4 4c7 3 9 13 7 25z" />
      <circle className="detail" cx="20" cy="13" r="1.2" />
    </>
  ),
  b: (
    <>
      <path d="M16 33c2-4 1-5-1-9-2-6 3-11 7.500-15 4.500 4 9.500 9 7.500 15-2 4-3 5-1 9z" />
      <circle cx="22.500" cy="6.500" r="2.500" />
      <path className="detail-line" d="M22.500 16v9M18.500 20h8" />
    </>
  ),
  q: (
    <>
      <path d="M14 33L9 13l8 9 2-14 3.500 13L26 8l2 14 8-9-5 20z" />
      <circle cx="9" cy="11" r="2.500" />
      <circle cx="19" cy="7" r="2.500" />
      <circle cx="26" cy="7" r="2.500" />
      <circle cx="36" cy="11" r="2.500" />
    </>
  ),
  k: (
    <>
      <path d="M20.500 3h4v3h3v4h-3v6h-4v-6h-3V6h3z" />
      <path d="M14 33c-10-10-3-20 8.500-15C34 13 41 23 31 33z" />
    </>
  ),
};

export function PieceIcon({ type, color }: { type: PieceSymbol; color: Color }) {
  return (
    <svg className={`piece piece-${color}`} viewBox="0 0 45 45" aria-hidden="true">
      {shapes[type]}
      {base}
    </svg>
  );
}
