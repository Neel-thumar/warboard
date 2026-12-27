import type { Color, PieceSymbol } from '@chess/core';
import type { ArmyDefsProps } from '../contract';
import { SHAPES } from './shapes';

/** amount > 0 mixes toward white, < 0 toward black. */
function shift(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  const mix = (v: number) => Math.round(v + (to - v) * k);
  return `rgb(${mix(n >> 16)} ${mix((n >> 8) & 255)} ${mix(n & 255)})`;
}

/** Left-to-right light: the source sits to the upper left. */
function Gradient({ id, stops, y = 0.3 }: { id: string; stops: [number, string][]; y?: number }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2={y}>
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  );
}

const BODY: Record<Color, [number, string][]> = {
  w: [[0, '#fffef8'], [0.45, '#f4ead2'], [1, '#b29c72']],
  b: [[0, '#6b6775'], [0.45, '#2f2d35'], [1, '#121116']],
};

const TRIM: Record<Color, Record<string, [number, string][]>> = {
  w: {
    crown: [[0, '#ffe9a0'], [0.45, '#dca233'], [1, '#8a5a12']],
    iron: [[0, '#c9d2dc'], [0.45, '#77828f'], [1, '#414a55']],
    jade: [[0, '#8fe0bd'], [0.45, '#2f9e76'], [1, '#145c45']],
  },
  b: {
    crown: [[0, '#ffe39a'], [0.45, '#c8922e'], [1, '#6f480f']],
    iron: [[0, '#aeb9c6'], [0.45, '#66717f'], [1, '#333b46']],
    jade: [[0, '#79d6b0'], [0.45, '#24855f'], [1, '#0e4836']],
  },
};

export function ArmyDefs({ colors }: ArmyDefsProps) {
  const sides: Color[] = ['w', 'b'];
  return (
    <svg className="army-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {sides.map((side) => (
          <g key={side}>
            <Gradient id={`${side}-body`} stops={BODY[side]} />
            <Gradient id={`${side}-accent`} stops={[[0, shift(colors[side], 0.45)], [0.45, colors[side]], [1, shift(colors[side], -0.45)]]} />
            {Object.entries(TRIM[side]).map(([army, stops]) => (
              <Gradient key={army} id={`${side}-trim-${army}`} stops={stops} />
            ))}
          </g>
        ))}
        {(Object.keys(SHAPES) as PieceSymbol[]).map((type) => (
          <clipPath key={type} id={`clip-${type}`}>
            <path d={SHAPES[type].body} />
          </clipPath>
        ))}
      </defs>
    </svg>
  );
}
