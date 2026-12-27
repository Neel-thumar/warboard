import type { PieceSymbol } from '@chess/core';
import type { ReactNode } from 'react';

export type Palette = {
  /** Army metal gradient: gold, steel or jade. */
  trim: string;
  /** Banner colour gradient. */
  accent: string;
  /** Dark engraving line. */
  ink: string;
  /** Bright glint. */
  glint: string;
};

export type Ornament = {
  /** Drawn clipped to the body silhouette. */
  inner: (p: Palette) => ReactNode;
  /** Small flourishes allowed to overlap the outline. */
  outer?: (p: Palette) => ReactNode;
};

export type Army = Record<PieceSymbol, Ornament>;
