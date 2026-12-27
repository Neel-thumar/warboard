import type { Army, Palette } from './types';

// Jade Dynasty: upswept eaves, dragon scales and tassels.

/** A curved roof edge with upturned tips, centred on x=50. */
const eave = (p: Palette, y: number, half: number) => (
  <path
    d={`M${50 - half} ${y - 4}Q${50 - half * 0.6} ${y + 2} 50 ${y}Q${50 + half * 0.6} ${y + 2} ${50 + half} ${y - 4}L${50 + half - 2} ${y + 4}Q50 ${y + 8} ${50 - half + 2} ${y + 4}Z`}
    fill={p.trim}
    stroke={p.ink}
    strokeWidth="1.200"
  />
);
/** Rows of overlapping scales between y and y+10. */
const scales = (p: Palette, y: number, from: number, n: number) => {
  let d = '';
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < n + row; i++) d += `M${from + i * 8 - row * 4} ${y + row * 5}q4 6 8 0`;
  }
  return <path d={d} fill="none" stroke={p.trim} strokeWidth="1.800" strokeLinecap="round" />;
};
const tassel = (p: Palette, x: number, y: number) => (
  <>
    <path d={`M${x} ${y}v6`} stroke={p.ink} strokeWidth="1.400" />
    <path d={`M${x - 1.500} ${y + 5}h3l2 9h-7Z`} fill={p.accent} stroke={p.ink} strokeWidth="1.200" strokeLinejoin="round" />
  </>
);

export const jade: Army = {
  p: {
    inner: (p) => (
      <>
        {eave(p, 34, 14)}
        {scales(p, 66, 38, 3)}
        {eave(p, 74, 24)}
      </>
    ),
  },
  r: {
    inner: (p) => (
      <>
        {eave(p, 36, 27)}
        {scales(p, 55, 38, 3)}
        {eave(p, 73, 24)}
      </>
    ),
  },
  n: {
    inner: (p) => (
      <>
        {scales(p, 60, 42, 4)}
        {scales(p, 36, 54, 3)}
        {scales(p, 47, 56, 3)}
        <path d="M42 25C38 33 30 41 20 49L23 53C34 46 42 38 48 30Z" fill={p.trim} stroke={p.ink} strokeWidth="1.200" />
        {eave(p, 73, 24)}
      </>
    ),
    outer: (p) => tassel(p, 30, 57),
  },
  b: {
    inner: (p) => (
      <>
        {eave(p, 33, 17)}
        {eave(p, 49, 20)}
        {eave(p, 75, 22)}
      </>
    ),
  },
  q: {
    inner: (p) => (
      <>
        {eave(p, 38, 24)}
        {scales(p, 56, 42, 2)}
        {eave(p, 73, 24)}
      </>
    ),
    outer: (p) => (
      <>
        {tassel(p, 31, 47)}
        {tassel(p, 69, 47)}
      </>
    ),
  },
  k: {
    inner: (p) => (
      <>
        {eave(p, 37, 24)}
        <path d="M45.500 4H54.500V10H61V13H54.500V19H45.500V13H39V10H45.500Z" fill={p.trim} />
        {scales(p, 61, 38, 3)}
        {eave(p, 73, 26)}
      </>
    ),
    outer: (p) => (
      <>
        {tassel(p, 32, 51)}
        {tassel(p, 68, 51)}
      </>
    ),
  },
};
