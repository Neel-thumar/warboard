import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Insets } from '../worlds/types';

type Edge = 'top' | 'right' | 'bottom' | 'left';

/**
 * How much of each edge the interface covers. A world's Hud marks its blocks with data-edge="top|right|bottom|left";
 * the board is framed in what is left. `frozen` keeps the picture still, unless `key` says the interface was replaced.
 */
export function useInsets(ref: RefObject<HTMLElement | null>, frozen: boolean, key: unknown): Insets {
  const [insets, setInsets] = useState<Insets>({ top: 0, right: 0, bottom: 0, left: 0 });
  const seen = useRef<unknown>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || (frozen && seen.current === key)) return;
    seen.current = key;
    const measure = () => {
      const box = root.getBoundingClientRect();
      const next: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
      for (const el of root.querySelectorAll<HTMLElement>('[data-edge]')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const edge = el.dataset.edge as Edge;
        const covered = { top: r.bottom - box.top, bottom: box.bottom - r.top, left: r.right - box.left, right: box.right - r.left }[edge];
        next[edge] = Math.max(next[edge], Math.round(covered));
      }
      // A line of text more or less must not make the camera jump.
      setInsets((old) => ((Object.keys(next) as Edge[]).every((k) => Math.abs(old[k] - next[k]) < 3) ? old : next));
    };
    measure();
    if (frozen) return;
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const el of root.querySelectorAll('[data-edge]')) observer.observe(el);
    return () => observer.disconnect();
  }, [frozen, key]);
  return insets;
}
