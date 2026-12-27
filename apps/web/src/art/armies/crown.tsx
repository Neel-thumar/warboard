import type { Army, Palette } from './types';

// Crown Guard: gold filigree, gems and a plumed knight.

const gem = (p: Palette, x: number, y: number, r: number) => (
  <path d={`M${x} ${y - r}L${x + r * 0.8} ${y}L${x} ${y + r}L${x - r * 0.8} ${y}Z`} fill={p.accent} stroke={p.trim} strokeWidth="1.6" />
);
const hem = (p: Palette) => <path d="M22 73Q50 70 78 73V77.500Q50 74.500 22 77.500Z" fill={p.trim} />;
const scroll = (p: Palette, d: string) => <path d={d} fill="none" stroke={p.trim} strokeWidth="2.200" strokeLinecap="round" />;

export const crown: Army = {
  p: {
    inner: (p) => (
      <>
        {hem(p)}
        {scroll(p, 'M50 70C43 70 40 63 45 62C48 62 49 65 47 66M50 70C57 70 60 63 55 62C52 62 51 65 53 66')}
        <path d="M36 35Q50 29 64 35L63 39Q50 33 37 39Z" fill={p.trim} />
      </>
    ),
  },
  r: {
    inner: (p) => (
      <>
        <path d="M24 34H76V39H24Z" fill={p.trim} />
        {hem(p)}
        {scroll(p, 'M38 69C38 62 41 60 43 62M62 69C62 62 59 60 57 62')}
      </>
    ),
  },
  n: {
    inner: (p) => (
      <>
        {hem(p)}
        <path d="M43 27C40 31 35 37 26 47L30 50C36 43 42 36 48 30Z" fill={p.trim} />
        {scroll(p, 'M22 49C28 51 32 54 33 59M38 42C44 46 52 44 56 36')}
      </>
    ),
    outer: (p) => (
      <path d="M55 21C62 7 78 9 84 22C76 18 71 19 70 22C78 23 82 29 82 37C75 29 66 27 58 28Z" fill={p.accent} stroke={p.ink} strokeWidth="2" />
    ),
  },
  b: {
    inner: (p) => (
      <>
        {hem(p)}
        <path d="M32 47Q50 55 68 47V52Q50 60 32 52Z" fill={p.trim} />
        {scroll(p, 'M50 46V37M45.500 41H54.500')}
      </>
    ),
  },
  q: {
    inner: (p) => (
      <>
        {hem(p)}
        <path d="M28 38Q50 45 72 38V43H28Z" fill={p.trim} />
        {scroll(p, 'M50 71C43 70 39 63 44 59C48 57 51 61 48 63M50 71C57 70 61 63 56 59C52 57 49 61 52 63')}
        {gem(p, 50, 35, 5)}
      </>
    ),
  },
  k: {
    inner: (p) => (
      <>
        {hem(p)}
        <path d="M46 26H54V46H46Z" fill={p.trim} />
        <path d="M45.500 4H54.500V10H61V13H54.500V19H45.500V13H39V10H45.500Z" fill={p.trim} />
        <path d="M28 37Q39 43 50 37Q61 43 72 37V42Q61 48 50 42Q39 48 28 42Z" fill={p.trim} />
        {scroll(p, 'M50 71C43 71 36 66 39 61C43 58 47 62 43 64M50 71C57 71 64 66 61 61C57 58 53 62 57 64M50 71V59')}
        {gem(p, 50, 35, 6)}
      </>
    ),
  },
};
