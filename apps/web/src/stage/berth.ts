/**
 * Where a world lies while nobody or somebody looks after it. The setup page builds the world and shows its first
 * moment; when the game begins, the stage takes over the very same world, so that nothing freezes and nothing cuts.
 */
import type { Host, Insets, Motion, World, WorldModule } from '../worlds/types';

/** What a world may ask of whoever looks after it now. */
export type Keeper = {
  flipped(): boolean;
  motion(): Motion;
  insets(): Insets;
  wake(): void;
  say(line: string): void;
  found(secret: string): void;
};
export type Berth = { mod: WorldModule; el: HTMLDivElement; world: World; keeper: Keeper; quality: 0 | 1 | 2 };

let kept: Berth | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Throws if the world cannot be shown on this device. */
export function openBerth(mod: WorldModule, parent: HTMLElement, keeper: Keeper): Berth {
  let berth = kept;
  if (berth?.mod === mod) {
    clearTimeout(timer);
    kept = null;
    berth.keeper = keeper;
    parent.append(berth.el);
    return berth;
  }
  dropKept();
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0';
  parent.append(el);
  berth = { mod, el, keeper, quality: (navigator.hardwareConcurrency ?? 4) <= 2 ? 0 : 1, world: null! };
  const b = berth;
  const host: Host = {
    root: el,
    flipped: () => b.keeper.flipped(),
    motion: () => b.keeper.motion(),
    insets: () => b.keeper.insets(),
    quality: () => b.quality,
    wake: () => b.keeper.wake(),
    // The worlds are silent: a game sounds only when a piece moves (play/sounds.ts).
    audio: () => null,
    say: (line) => b.keeper.say(line),
    found: (secret) => b.keeper.found(secret),
  };
  try {
    b.world = mod.create(host);
  } catch (error) {
    el.remove();
    throw error;
  }
  return b;
}

export function closeBerth(berth: Berth) {
  berth.world.dispose();
  berth.el.remove();
}
/** Leaves the world for whoever comes next; if nobody does, it is put away. */
export function keepBerth(berth: Berth) {
  dropKept();
  berth.el.remove();
  berth.keeper = { ...berth.keeper, wake() {}, say() {}, found() {} };
  kept = berth;
  timer = setTimeout(dropKept, 400);
}
function dropKept() {
  clearTimeout(timer);
  if (kept) closeBerth(kept);
  kept = null;
}
