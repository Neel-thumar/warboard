import { useEffect, useMemo, useRef, useState } from 'react';
import { sound } from './sound';
import { load, save, type Saved, type Settings } from './storage';

/** Everything this device remembers. `online` keeps the game of this device untouched. */
export function useSaved() {
  const [saved, setSaved] = useState<Saved>(load);
  const latest = useRef(saved);
  latest.current = saved;

  useEffect(() => {
    save(saved);
    sound.set(saved.settings);
  }, [saved]);
  useEffect(() => {
    const persist = () => save(latest.current);
    const unlock = () => sound.unlock();
    addEventListener('pagehide', persist);
    // Capture, so the first touch already has a sound.
    addEventListener('pointerdown', unlock, true);
    addEventListener('keydown', unlock, true);
    return () => {
      removeEventListener('pagehide', persist);
      removeEventListener('pointerdown', unlock, true);
      removeEventListener('keydown', unlock, true);
    };
  }, []);

  return useMemo(() => {
    const update = (patch: Partial<Saved> | ((s: Saved) => Partial<Saved>)) =>
      setSaved((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
    return {
      saved,
      update,
      /** Also writes at once, for choices made just before leaving the page. */
      now(patch: Partial<Saved>) {
        const next = { ...latest.current, ...patch };
        latest.current = next;
        setSaved(next);
        save(next);
      },
      settings: (patch: Partial<Settings>) => {
        if (patch.sound) sound.set({ ...latest.current.settings, ...patch });
        update((s) => ({ settings: { ...s.settings, ...patch } }));
        if (patch.sound) sound.unlock();
      },
      found: (id: string) => update((s) => (s.found.includes(id) ? {} : { found: [...s.found, id] })),
    };
  }, [saved]);
}
export type SavedState = ReturnType<typeof useSaved>;
