export const ARMY_IDS = ['crown', 'iron', 'jade'] as const;
export type ArmyId = (typeof ARMY_IDS)[number];
export const ARMY_NAMES: Record<ArmyId, string> = { crown: 'Crown Guard', iron: 'Iron Legion', jade: 'Jade Dynasty' };

export const BANNERS = {
  crimson: '#c23b3b',
  azure: '#3a7bd5',
  emerald: '#2e9e6b',
  violet: '#8a5cc7',
  amber: '#d9932b',
  ivory: '#b9b4a8',
} as const;
export type BannerId = keyof typeof BANNERS;

export const SIGIL_IDS = ['sun', 'tower', 'wolf', 'oak', 'crescent', 'star'] as const;
export type SigilId = (typeof SIGIL_IDS)[number];

export const BATTLEFIELDS = {
  dawn: { name: 'Dawn Field', light: '#e8d9b8', dark: '#8a6f52' },
  storm: { name: 'Storm Ridge', light: '#c5ced6', dark: '#566676' },
  ember: { name: 'Ember Waste', light: '#d9c3a5', dark: '#8b5b4c' },
  frost: { name: 'Frost Pass', light: '#dfe9ee', dark: '#5f7f92' },
} as const;
export type BattlefieldId = keyof typeof BATTLEFIELDS;

/** Body mid-tone and outline of each side's pieces. */
export const SIDE_METAL = {
  w: { body: '#f4ead2', outline: '#17110d' },
  b: { body: '#2b2a30', outline: '#e6dcc4' },
} as const;
