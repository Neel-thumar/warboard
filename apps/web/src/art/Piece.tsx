import type { PieceSymbol } from '@chess/core';
import type { ReactNode } from 'react';
import { SIDE_METAL } from '@chess/core';
import type { PieceProps } from '../contract';
import { crown } from './armies/crown';
import { iron } from './armies/iron';
import { jade } from './armies/jade';
import type { Army, Palette } from './armies/types';
import { SHAPES, plinth } from './shapes';

const ARMIES: Record<string, Army> = { crown, iron, jade };

/** Banner-colour cloth and gems, shared by every army. */
function banner(type: PieceSymbol, p: Palette): ReactNode {
  const cloth = (d: string) => <path d={d} fill={p.accent} stroke={p.ink} strokeWidth="1.300" />;
  switch (type) {
    case 'p':
      return cloth('M30 51.500H70V58H30Z');
    case 'r':
      return cloth('M42 46H58V68L50 62.500L42 68Z');
    case 'n':
      return cloth('M29 67Q52 62 76 55V63Q52 71 29 75Z');
    case 'b':
      return (
        <>
          {cloth('M28 59H72V66H28Z')}
          <path d="M57 27L46 41" stroke={p.ink} strokeWidth="4" strokeLinecap="round" />
        </>
      );
    case 'q':
      return cloth('M26 43.500H74V50.500H26Z');
    case 'k':
      return cloth('M26 46H74V55H26Z');
  }
}

/** Little stones set on the collar, and the knight's eye and nostril. */
function details(type: PieceSymbol, p: Palette): ReactNode {
  switch (type) {
    case 'n':
      return (
        <>
          <path d="M39.500 36.500Q43.500 32.500 48 35Q44 39.500 39.500 36.500Z" fill={p.ink} />
          <circle cx="44.500" cy="35.500" r="1.100" fill={p.glint} />
          <ellipse cx="23.500" cy="52.500" rx="1.700" ry="2.400" transform="rotate(40 23.5 52.5)" fill={p.ink} />
        </>
      );
    case 'q':
      return <path d="M40 47h.01M50 47h.01M60 47h.01" stroke={p.glint} strokeWidth="3.600" strokeLinecap="round" />;
    case 'k':
      return <path d="M39 50.500h.01M50 50.500h.01M61 50.500h.01" stroke={p.glint} strokeWidth="4" strokeLinecap="round" />;
    default:
      return null;
  }
}

/** Layered mane, drawn over the army ornament so the horse always reads as a horse. */
const MANE = 'M61 24C68 27 71 33 68 37C74 38 76 44 72 48C77 51 76 58 71 60C74 64 72 69 68 70C69 62 68 55 66 49C65 40 63 31 57 24Z';

export function Piece({ army, type, color, pips = 0 }: PieceProps) {
  const shape = SHAPES[type];
  const ornament = ARMIES[army][type];
  const metal = SIDE_METAL[color];
  const light = color === 'w';
  const [lower, upper] = plinth(shape.foot);
  const body = `url(#${color}-body)`;
  const palette: Palette = {
    trim: `url(#${color}-trim-${army})`,
    accent: `url(#${color}-accent)`,
    ink: light ? '#17110d' : '#0b0a0e',
    glint: light ? '#fffdf0' : '#e6dcc4',
  };
  const rim = light ? '#ffffff' : '#d9d6ee';

  return (
    <svg className="piece" viewBox="0 0 100 100" data-side={color} data-army={army} aria-hidden="true" focusable="false">
      <ellipse cx="51" cy="92" rx={shape.foot / 2 + 6} ry="5.500" fill="#000" opacity=".35" />
      {/* Outline first and twice as wide: the fills then cover its inner half, merging overlaps. */}
      <path d={shape.body + lower + upper} fill={metal.outline} stroke={metal.outline} strokeWidth="6" strokeLinejoin="round" />
      <path d={lower} fill={body} />
      <path d={upper} fill={body} />
      {/* The army's metal, inlaid where the two slabs meet. */}
      <path d={`M${53 - shape.foot / 2} 81.500H${47 + shape.foot / 2}V84.500H${53 - shape.foot / 2}Z`} fill={palette.trim} />
      <path d={`M${50 - shape.foot / 2} 84.800H${50 + shape.foot / 2}`} stroke={metal.outline} strokeWidth="1.600" />
      <path d={`M${53 - shape.foot / 2} 86H50M${56 - shape.foot / 2} 79.500H46`} stroke={rim} strokeWidth="1.400" strokeLinecap="round" opacity=".6" />
      <path d={shape.body} fill={body} />
      <g clipPath={`url(#clip-${type})`}>
        {banner(type, palette)}
        {ornament.inner(palette)}
        <path d={shape.shade} fill="#000" opacity={light ? 0.2 : 0.3} />
      </g>
      {type === 'n' && <path d={MANE} fill={palette.trim} stroke={palette.ink} strokeWidth="1.500" strokeLinejoin="round" />}
      <path d={shape.seams} fill="none" stroke={palette.ink} strokeWidth="1.800" strokeLinecap="round" opacity=".75" />
      <path d={shape.rim} fill="none" stroke={rim} strokeWidth="1.800" strokeLinecap="round" opacity={light ? 0.95 : 0.6} />
      {details(type, palette)}
      {ornament.outer?.(palette)}
      {pips > 0 && (
        <path
          d={Array.from({ length: Math.min(pips, 3) }, (_, i) => `M${50 + (i - (Math.min(pips, 3) - 1) / 2) * 9} 88h.01`).join('')}
          stroke="#ffc94a"
          strokeWidth="5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
