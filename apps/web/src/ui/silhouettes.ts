import type { PieceSymbol } from '@chess/core';

// Original artwork on a 100x100 grid. Feet stand on y=92. Silhouettes are shared by every army.
// Subpaths all wind clockwise so that overlaps merge (nonzero fill).

const disc = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;

export type Shape = {
  /** Silhouette above the plinth. */
  body: string;
  /** Right-hand shade, clipped to the body. */
  shade: string;
  /** Rim light strokes on the upper left. */
  rim: string;
  /** Dark engraved separations between the parts. */
  seams: string;
  /** Width of the lower plinth slab. */
  foot: number;
};

export const SHAPES: Record<PieceSymbol, Shape> = {
  p: {
    body:
      disc(50, 41, 12) +
      'M37 51H63Q68 54.5 63 58H37Q32 54.5 37 51Z' +
      'M42 57H58C58 67 63 73 69 80H31C37 73 42 67 42 57Z',
    shade: 'M54 28C62 36 60 46 51 52H70V82H56C58 74 52 66 52 57V52C62 46 64 36 54 28Z',
    rim: 'M41.500 38C43 33.500 46 32 49.500 31.800M44.500 61C44 68 41 73 37.500 77',
    seams: 'M37 57.800H63M41 51.500H59',
    foot: 52,
  },
  r: {
    body:
      'M26 22H38V29H44V22H56V29H62V22H74V40L67 46V49L70 80H30L33 49V46L26 40Z',
    shade: 'M62 20H80V82H59L57 46L64 40V20Z',
    rim: 'M29 38V25H35M36.500 51L34.500 75',
    seams: 'M27 40H73M33 48H67',
    foot: 60,
  },
  n: {
    body:
      'M31 80C31 68 43 63 46 54C40 56 37 55 33 58C29 63 22 62 19 56C17 52 19 49 22 46L36 31C38 27 41 25 44 24L45 14L54 22L61 15L63 26C73 32 78 44 76 57C75 68 70 72 71 80Z',
    shade: 'M60 16C66 34 72 48 63 62C58 70 56 74 56 82H80V14Z',
    rim: 'M23 49L37.500 33.500C40 29 43 27 46 26M46.500 21V18M37 75C38 69 43 65 47 60',
    seams: 'M46 54C49 50 50 46 49 43',
    foot: 60,
  },
  b: {
    body:
      disc(50, 17, 5) +
      'M50 20C61 27 69 39 66 49C64 55 60 58 57 61H43C40 58 36 55 34 49C31 39 39 27 50 20Z' +
      'M36 59H64Q69 62.500 64 66H36Q31 62.500 36 59Z' +
      'M43 65H57C57 72 62 76 68 80H32C38 76 43 72 43 65Z',
    shade: 'M52 20C65 36 62 50 52 59V65C53 72 56 77 58 82H72V20Z',
    rim: 'M39 45C38 37 43 30 48 26.500M47.500 15.500Q48.500 14 50 14M45 68C44 72 41 75 38 77',
    seams: 'M39 59.200H61M37 66H63',
    foot: 58,
  },
  q: {
    body:
      disc(23, 23, 4.500) +
      disc(35.500, 15, 4.500) +
      disc(50, 12.500, 4.500) +
      disc(64.500, 15, 4.500) +
      disc(77, 23, 4.500) +
      'M33 46L22 24L36 35L35.500 16L44.500 32L50 13L55.500 32L64.500 16L64 35L78 24L67 46Z' +
      'M33 43H67Q71 47 67 51H33Q29 47 33 43Z' +
      'M36 50H64C58 58 57 63 60 69C62 73 66 76 71 80H29C34 76 38 73 40 69C43 63 42 58 36 50Z',
    shade: 'M55 30L64 35L78 22V30L68 46V52C58 60 58 68 60 82H74V50L66 46L58 30Z',
    rim: 'M35 43L27.500 29M40 53C44 59 45 63 43 69C41 73 38 75 35 77',
    seams: 'M33 43.500H67M34 50.800H66',
    foot: 62,
  },
  k: {
    body:
      'M45.500 4H54.500V10H61V19H54.500V29H45.500V19H39V10H45.500Z' +
      'M34 48C26 36 30 26 40 26C45 26 48 27 50 29C52 27 55 26 60 26C70 26 74 36 66 48Z' +
      'M33 46H67Q71 50.500 67 55H33Q29 50.500 33 46Z' +
      'M37 54H63C73 59 75 69 72 80H28C25 69 27 59 37 54Z',
    shade: 'M56 26C66 30 68 40 62 47V54C66 62 66 72 62 82H80V24ZM51 4H62V20H54.500V28H51Z',
    rim: 'M47.500 16V7M33.500 42C30 34 33 29 40 28.500M35 59C31 64 30.500 70 31 76',
    seams: 'M34 46.500H66M35 54.800H65',
    foot: 66,
  },
};

/** The two bevelled slabs a piece stands on: [lower, upper]. */
export function plinth(foot: number): [string, string] {
  const l = 50 - foot / 2;
  const r = 50 + foot / 2;
  return [
    `M${l + 2} 84H${r - 2}Q${r} 84 ${r} 86V90Q${r} 92 ${r - 2} 92H${l + 2}Q${l} 92 ${l} 90V86Q${l} 84 ${l + 2} 84Z`,
    `M${l + 6} 78H${r - 6}Q${r - 3} 79 ${r - 3} 84H${l + 3}Q${l + 3} 79 ${l + 6} 78Z`,
  ];
}
