/** Numbers that the sculptures and the site must agree on. */

/** Where each moving part turns. */
export const PIVOT = { egg: 0.2, lid: 0.665, crank: 1.2, slice: 0.5, slotX: 0.165 };

/** Strips of the pattern texture, as v ranges (0 = bottom). */
export const STRIP = {
  vine: [0.08, 0.4] as const,
  dots: [0.44, 0.54] as const,
  /** Four square medallions side by side; one is a quarter of the width. */
  rose: [0.6, 1] as const,
};
