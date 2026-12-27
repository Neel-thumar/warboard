/** A world in its first moment, lying behind the setup page until the game begins. */
import { getTimeline, newMatch, type Color } from '@chess/core';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { Runner } from '../worlds/runner';
import type { Insets, Motion, WorldModule } from '../worlds/types';
import { closeBerth, keepBerth, openBerth, type Berth } from './berth';

type Props = { mod: WorldModule; motion: Motion; still: boolean; side: Color; insets: Insets; onSeen(): void };

export function Waiting(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const place = useRef<() => void>(undefined);

  useEffect(() => {
    const { mod } = live.current;
    let gone = false, berth: Berth | null = null, runner: Runner | null = null, held = 0;
    const put = () => {
      const box = root.current?.getBoundingClientRect();
      if (!berth || !box?.width) return;
      const w = berth.world;
      w.skip();
      w.resize(box.width, box.height, devicePixelRatio || 1);
      w.show(getTimeline(newMatch(null).game).pieces[0]!, []);
      if (!live.current.still) w.arrive('full');
      held = 0;
      runner?.wake();
    };
    place.current = put;
    const fail = (error: unknown) => {
      console.warn('This world waits unseen.', error);
      runner?.stop();
      if (berth) closeBerth(berth);
      berth = null;
      if (!gone) live.current.onSeen();
    };
    const open = () => {
      if (gone) return;
      try {
        berth = openBerth(mod, root.current!, {
          flipped: () => live.current.side === 'b',
          motion: () => live.current.motion,
          insets: () => live.current.insets,
          wake: () => runner?.wake(),
          say() {},
          found() {},
        });
      } catch (error) {
        return fail(error);
      }
      // Only its first moment passes; then time stands still until the game begins.
      runner = new Runner({
        frame(dt) {
          const step = live.current.still ? 0 : Math.min(dt, FIRST - held);
          held += step;
          try {
            berth!.world.frame(step);
          } catch (error) {
            fail(error);
            return Infinity;
          }
          if (held < FIRST && !live.current.still) return 0;
          live.current.onSeen();
          return Infinity;
        },
      }, () => {});
      put();
    };
    // Worlds paint letters into their pictures, so the letters come first. The world's skin is on the page by now.
    const style = getComputedStyle(document.documentElement);
    const fonts = ['--font-title', '--font-text'].map((f) => style.getPropertyValue(f)).filter(Boolean);
    void Promise.race([
      Promise.allSettled(fonts.map((f) => document.fonts.load(`20px ${f}`))),
      new Promise((r) => setTimeout(r, 1500)),
    ]).then(open);
    const observer = new ResizeObserver(put);
    observer.observe(root.current!);
    return () => {
      gone = true;
      observer.disconnect();
      runner?.stop();
      if (berth) keepBerth(berth);
    };
  }, [props.mod]);

  const { insets, side, motion, still } = props;
  useLayoutEffect(() => place.current?.(), [insets.top, insets.right, insets.bottom, insets.left, side, motion, still]);

  return <div ref={root} className="stage" aria-hidden="true" />;
}
/** Milliseconds: long enough to be a picture, short enough to be a beginning. */
const FIRST = 60;
