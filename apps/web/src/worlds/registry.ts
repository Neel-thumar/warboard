import type { WorldId, WorldModule } from './types';

/** Each world is its own download, fetched when it is first needed. */
const loaders: Record<WorldId, () => Promise<{ default: WorldModule }>> = {
  classic: () => import('./classic'),
  breakfast: () => import('./breakfast'),
  paper: () => import('./paper'),
  ink: () => import('./ink'),
  magic: () => import('./magic'),
  rail: () => import('./rail'),
  cosmos: () => import('./cosmos'),
  bricks: () => import('./bricks'),
};
const cache = new Map<WorldId, Promise<WorldModule>>();

export function loadWorld(id: WorldId): Promise<WorldModule> {
  let world = cache.get(id);
  if (!world) {
    world = loaders[id]().then((m) => m.default);
    // A failed download may be tried again.
    world.catch(() => cache.delete(id));
    cache.set(id, world);
  }
  return world;
}
