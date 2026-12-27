/**
 * The professional board on the first page. Left alone it plays a famous game, slowly; touched, it is set up
 * again, and the first legal move on it begins a game.
 */
import {
  getPosition, getTimeline, legalTargets, newGame, restoreGame, tellStory, type Move, type Square,
} from '@chess/core';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useInsets } from '../play/useInsets';
import { keepBerth, openBerth, type Berth } from '../stage/berth';
import { useWide } from '../ui/useWide';
import { Runner } from '../worlds/runner';
import type { Insets, Marks, Motion, WorldModule } from '../worlds/types';

/** Paul Morphy at the Paris Opera, 1858. */
const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8';
const moves = OPERA.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }) as Move);
const NONE: Marks = { selected: null, targets: [], last: null, check: null, focus: null };
const FIRST = 4200, NEXT = 2100, REST = 9000;

/** Where the board lay on the first page, so that it lies still while the question is asked over it. */
export const frontInsets = { current: null as Insets | null };

type Props = { mod: WorldModule; page: RefObject<HTMLElement | null>; motion: Motion | 'off'; onMove(move: Move): void; onDemo(playing: boolean): void };

export function Showcase({ mod, page, motion, onMove, onDemo }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const wide = useWide();
  const insets = useInsets(page, false, wide);
  const live = useRef({ insets, motion, onMove, onDemo });
  live.current = { insets, motion, onMove, onDemo };
  frontInsets.current = insets;
  const place = useRef<() => void>(undefined);
  const touch = useRef<(e: React.PointerEvent) => void>(undefined);
  const hover = useRef<(e: React.PointerEvent) => void>(undefined);

  useEffect(() => {
    const story = getTimeline(restoreGame(moves)!), beats = tellStory(story), start = newGame();
    const mover = getPosition(start).turn;
    let berth: Berth, ply = 0, seen = true, touched = false, picked: Square | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const box = () => root.current!.getBoundingClientRect();
    try {
      berth = openBerth(mod, root.current!, {
        flipped: () => false,
        motion: () => (live.current.motion === 'full' ? 'full' : 'calm'),
        insets: () => live.current.insets,
        wake: () => runner.wake(),
        say() {}, found() {},
      });
    } catch (error) {
      console.warn('The board cannot be shown here.', error);
      return;
    }
    const w = berth.world;
    const runner = new Runner({
      frame(dt) {
        try { return w.frame(dt); } catch (error) { console.warn(error); return Infinity; }
      },
    }, () => {
      if (!berth.quality) return;
      berth.quality--;
      put();
    });
    const put = () => {
      const b = box();
      if (!b.width) return;
      w.skip();
      w.resize(b.width, b.height, devicePixelRatio || 1);
      w.show(story.pieces[ply]!, beats.slice(0, ply));
      runner.wake();
    };
    place.current = put;
    const later = (ms: number) => {
      clearTimeout(timer);
      // Nothing moves by itself for people who asked for less motion, out of sight, or once somebody has touched the board.
      if (touched || !seen || document.hidden || live.current.motion !== 'full') return;
      timer = setTimeout(next, ms);
    };
    const next = () => {
      if (ply === beats.length) {
        ply = 0;
        put();
        w.mark(NONE);
        live.current.onDemo(false);
        return later(FIRST);
      }
      const beat = beats[ply++]!;
      if (ply === 1) live.current.onDemo(true);
      w.mark({ ...NONE, last: { from: beat.from, to: beat.to } });
      w.play(beat, story.pieces[ply]!, 'full');
      runner.wake();
      later(ply === beats.length ? REST : NEXT);
    };
    touch.current = (e) => {
      const b = box(), x = e.clientX - b.left, y = e.clientY - b.top, square = w.squareAt(x, y);
      if (!square) return void (w.poke(x, y), runner.wake());
      clearTimeout(timer);
      touched = true;
      live.current.onDemo(false);
      if (ply) { ply = 0; put(); }
      if (picked && legalTargets(start, picked).includes(square)) return live.current.onMove({ from: picked, to: square });
      const piece = story.pieces[0]!.find((p) => p.square === square);
      picked = piece?.color === mover && square !== picked ? square : null;
      w.mark({ ...NONE, selected: picked, targets: picked ? legalTargets(start, picked).map((s) => ({ square: s, capture: false })) : [] });
      if (!picked) w.poke(x, y);
      runner.wake();
    };
    hover.current = (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = box();
      root.current!.style.cursor = w.hover?.(e.clientX - b.left, e.clientY - b.top) ?? '';
      runner.wake();
    };
    put();
    const sizes = new ResizeObserver(put);
    sizes.observe(root.current!);
    const sight = new IntersectionObserver(([entry]) => {
      seen = entry!.intersectionRatio > 0.35;
      if (seen) later(ply ? NEXT : FIRST); else clearTimeout(timer);
    }, { threshold: [0, 0.35, 0.6] });
    sight.observe(root.current!);
    const hidden = () => (document.hidden ? clearTimeout(timer) : later(NEXT));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      clearTimeout(timer);
      sizes.disconnect();
      sight.disconnect();
      document.removeEventListener('visibilitychange', hidden);
      runner.stop();
      place.current = undefined;
      w.skip();
      w.mark(NONE);
      keepBerth(berth);
    };
  }, [mod]);
  useLayoutEffect(() => place.current?.(), [insets.top, insets.right, insets.bottom, insets.left, motion]);

  return (
    <div
      ref={root} className="stage" aria-hidden="true"
      onPointerMove={(e) => hover.current?.(e)}
      // A click, not a press: a finger that starts to scroll has not chosen a piece.
      onClick={(e) => touch.current?.(e as unknown as React.PointerEvent)}
    />
  );
}
