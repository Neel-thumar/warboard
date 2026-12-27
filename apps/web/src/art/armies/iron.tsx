import type { Army, Palette } from './types';

// Iron Legion: riveted plate, seams, visor slits and a spiked rook.

const rivets = (p: Palette, points: [number, number][]) => (
  <path
    d={points.map(([x, y]) => `M${x - 1.700} ${y}a1.700 1.700 0 1 1 3.400 0a1.700 1.700 0 1 1-3.400 0Z`).join('')}
    fill={p.glint}
    stroke={p.ink}
    strokeWidth=".9"
  />
);
const plate = (p: Palette, d: string) => <path d={d} fill={p.trim} stroke={p.ink} strokeWidth="1.400" />;
const slit = (p: Palette, d: string, w = 3.200) => <path d={d} fill="none" stroke={p.ink} strokeWidth={w} strokeLinecap="round" />;
const skirt = (p: Palette) => (
  <>
    {plate(p, 'M20 71H80V78H20Z')}
    {rivets(p, [[38, 74.500], [50, 74.500], [62, 74.500]])}
  </>
);

export const iron: Army = {
  p: {
    inner: (p) => (
      <>
        {plate(p, 'M36 28H64V37H36Z')}
        {slit(p, 'M42.500 42.500H57.500M50 42.500V50')}
        {skirt(p)}
        {rivets(p, [[43, 33], [57, 33]])}
      </>
    ),
  },
  r: {
    inner: (p) => (
      <>
        {plate(p, 'M24 31H76V40H24Z')}
        {slit(p, 'M45 58L38 68M55 58L62 68', 1.800)}
        {skirt(p)}
        {rivets(p, [[32, 35.500], [42, 35.500], [58, 35.500], [68, 35.500]])}
      </>
    ),
    outer: (p) => plate(p, 'M28.500 23L32 15L35.500 23ZM46.500 23L50 15L53.500 23ZM64.500 23L68 15L71.500 23Z'),
  },
  n: {
    inner: (p) => (
      <>
        {plate(p, 'M44 22L52 30L40 40L27 53L18 50L36 30Z')}
        {plate(p, 'M20 68L74 60V69L20 77Z')}
        {slit(p, 'M50 24C62 32 67 44 65 56', 1.600)}
        {rivets(p, [[45, 30], [29, 47], [42, 69], [54, 67.500], [66, 65.500]])}
      </>
    ),
  },
  b: {
    inner: (p) => (
      <>
        {plate(p, 'M45 18H55L55 60H45Z')}
        {slit(p, 'M39 44H61')}
        {skirt(p)}
        {rivets(p, [[50, 28], [50, 36], [50, 53]])}
      </>
    ),
  },
  q: {
    inner: (p) => (
      <>
        {plate(p, 'M28 36H72V43H28Z')}
        {plate(p, 'M42 51H58L53 72H47Z')}
        {skirt(p)}
        {rivets(p, [[40, 39.500], [50, 39.500], [60, 39.500], [50, 57], [50, 65]])}
      </>
    ),
  },
  k: {
    inner: (p) => (
      <>
        {plate(p, 'M28 37H72V46H28Z')}
        {plate(p, 'M45.500 4H54.500V10H61V14H54.500V19H45.500V14H39V10H45.500Z')}
        {slit(p, 'M50 58V71M43 62H57')}
        {skirt(p)}
        {rivets(p, [[38, 41.500], [50, 41.500], [62, 41.500], [36, 61], [64, 61]])}
      </>
    ),
  },
};
