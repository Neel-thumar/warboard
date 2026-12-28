/** Which spell goes wrong in which way: all of it follows from the game, so that a refresh finds the same frogs. */
import type { Beat } from '@chess/core';
import { rng } from '../kit/timeline';
import type { Kind } from './things';
import type { JarKind } from './props';
import type { Rest } from './traces';

const OTHER: Kind[] = ['toadstool', 'teacup', 'feather', 'moth', 'turnip', 'cloud', 'snail', 'key'];
const JAR: Record<JarKind, Kind[]> = { frog: ['frog'], herbs: ['toadstool', 'turnip', 'snail', 'feather'], odd: ['teacup', 'cloud', 'key', 'moth'] };
/** What a jar has changed, for this visit: seed of the capture and the kind. */
const KEPT = 'magic.jars';
const read = (): Record<string, Kind> => { try { return JSON.parse(sessionStorage.getItem(KEPT) ?? '{}'); } catch { return {}; } };
let chosen: Record<string, Kind> | null = null;
const seed = (b: Beat) => `${b.ply}${b.capture?.id}${b.san}`;
export function forget() { chosen = {}; try { sessionStorage.removeItem(KEPT); } catch { /* then only until the next refresh */ } }
export function shaken(b: Beat, jar: JarKind) {
  const all = JAR[jar];
  (chosen ??= read())[seed(b)] = all[Math.floor(rng(seed(b))() * all.length)]!;
  try { sessionStorage.setItem(KEPT, JSON.stringify(chosen)); } catch { /* as above */ }
}

export function becomes(b: Beat): Kind {
  if (b.capture?.type === 'q') return 'swan';
  const own = (chosen ??= read())[seed(b)];
  if (own) return own;
  if (b.firsts.includes('firstBlood')) return 'frog';
  const r = rng(`turn${seed(b)}`);
  return r() < 0.48 ? 'frog' : OTHER[Math.floor(r() * OTHER.length)]!;
}
export type Slip = 'plain' | 'wrong' | 'back';
/** plain: it works. wrong: at first it becomes something else. back: the one who reads it feels it first. */
export function slip(b: Beat): { how: Slip; wrong: Kind } {
  const r = rng(`slip${seed(b)}`), u = r(), end = becomes(b), wrong = OTHER.filter((k) => k !== end)[Math.floor(r() * 7)]!;
  return { how: b.firsts.includes('firstBlood') || u < 0.42 ? 'plain' : u < 0.74 ? 'wrong' : 'back', wrong };
}
/** Where in its square a thing stays (foot, in a square of 100), and how small. Every further one takes another corner. */
export function rest(b: Beat, kind: Kind): Rest {
  const r = rng(`rest${b.capture?.square}`), n = b.fallenHere - 1, right = (Math.floor(r() * 2) + n) % 2, top = n % 4 > 1;
  return { x: right ? 83 : 17, y: top ? 36 : 97, k: 0.37, turn: kind === 'key' ? 1.2 : kind === 'feather' ? 0.5 : (r() - 0.5) * 0.2 };
}
/** What the last king becomes. Nearly always a toad. */
export function crowned(beats: readonly Beat[]): Kind {
  const r = rng(`crown${beats.map((b) => b.san).join('')}`);
  return r() < 0.16 ? (['turnip', 'teacup', 'snail'] as const)[Math.floor(r() * 3)]! : 'frog';
}
