/** Hosts one world: keeps it in step with the game, turns touches into moves, and says when a scene has ended. */
import type { Beat, Gesture, Color, PieceState, Result, Square } from '@chess/core';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { Runner } from '../worlds/runner';
import type { Insets, Marks, Motion, Pace, World, WorldModule } from '../worlds/types';
import { closeBerth, openBerth, type Berth } from './berth';

export type StageHandle = {
  /** Resolves when no scene is running. */
  idle(): Promise<void>;
  /** Ends the running scene. True if there was one. */
  skip(): boolean;
  busy(): boolean;
  project(square: Square): { x: number; y: number; size: number } | null;
  gesture(color: Color, gesture: Gesture): void;
  poster(): Promise<HTMLCanvasElement | null>;
  /** Film only: take over from the game, then give the stage back. */
  film: {
    show(ply: number): void;
    play(ply: number, squares: Square[], kind: 'wide' | 'close' | 'follow' | 'last'): void;
    end(result: Result): void;
    stop(): void;
  };
};

type Props = {
  ref: Ref<StageHandle>;
  mod: WorldModule;
  /** Changes when another game begins. */
  gameKey: string | number;
  beats: Beat[];
  pieces: PieceState[][];
  /** How many plies are shown. */
  view: number;
  result: Result | null;
  marks: Marks;
  pace: Pace;
  motion: Motion;
  flipped: boolean;
  insets: Insets;
  /** Play the arrival (only for a game that begins now). */
  arrive: boolean;
  onPress(square: Square): 'drag' | 'done' | 'none';
  onDrop(from: Square, to: Square | null): void;
  onHover(square: Square | null): void;
  onSay(line: string): void;
  onFound(secret: string): void;
  onFail(): void;
};

const DRAG = 7;

export function Stage(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const world = useRef<World | null>(null);
  const runner = useRef<Runner | null>(null);
  const waiting = useRef<(() => void)[]>([]);
  const filming = useRef(false);
  /** When the armies began to enter, and the frame the board was last put in. */
  const entered = useRef(-1e4);
  const framed = useRef('');
  const shown = useRef({ key: '' as string | number, ply: -1, ended: false });
  const { mod, beats, pieces, view, gameKey, result } = props;

  const settle = () => {
    const calls = waiting.current;
    waiting.current = [];
    for (const call of calls) call();
  };

  useLayoutEffect(() => {
    let berth: Berth;
    // Whatever happens to the picture, the game goes on: on the plain board, with nobody left waiting.
    const fail = (error: unknown) => {
      console.warn('This world cannot be shown here; using the plain board.', error);
      world.current = null;
      live.current.onFail();
      settle();
    };
    try {
      berth = openBerth(mod, root.current!, {
        flipped: () => live.current.flipped,
        motion: () => live.current.motion,
        insets: () => live.current.insets,
        wake: () => runner.current?.wake(),
        say: (line) => live.current.onSay(line),
        found: (secret) => live.current.onFound(secret),
      });
    } catch (error) {
      fail(error);
      return;
    }
    const w = berth.world;
    world.current = w;
    let width = 0;
    const fit = () => {
      const box = root.current!.getBoundingClientRect();
      if (!box.width || !box.height) return;
      // The device was turned: no scene goes on in a frame it was not made for.
      if (width && width !== box.width) w.skip();
      width = box.width;
      w.resize(box.width, box.height, devicePixelRatio || 1);
      runner.current?.wake();
    };
    fit();
    // Promises about the end of a scene are kept from inside the world's own time.
    const watched = {
      frame(dt: number) {
        let next: number;
        try {
          next = w.frame(dt);
        } catch (error) {
          fail(error);
          return Infinity;
        }
        if (waiting.current.length && !w.busy()) settle();
        return next;
      },
    };
    const r = new Runner(watched, () => {
      if (!berth.quality) return;
      berth.quality--;
      fit();
    });
    runner.current = r;
    const observer = new ResizeObserver(fit);
    observer.observe(root.current!);
    const hidden = () => {
      if (!document.hidden) return;
      w.skip();
      settle();
    };
    document.addEventListener('visibilitychange', hidden);
    const lost = () => fail('the graphics context was lost');
    root.current!.addEventListener('webglcontextlost', lost, true);
    const element = root.current!;
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      element.removeEventListener('webglcontextlost', lost, true);
      observer.disconnect();
      r.stop();
      closeBerth(berth);
      settle();
      world.current = runner.current = null;
      shown.current = { key: '', ply: -1, ended: false };
    };
  }, [mod]);

  // The interface or the side changed: frame the board again.
  const { insets, flipped } = props;
  useLayoutEffect(() => {
    const box = root.current!.getBoundingClientRect();
    if (!world.current || !box.width) return;
    const w = world.current;
    const fit = () => w === world.current && w.resize(box.width, box.height, devicePixelRatio || 1);
    const turned = framed.current !== `${flipped}${props.motion}${box.width}`;
    framed.current = `${flipped}${props.motion}${box.width}`;
    // The interface is measured just after the armies have begun to enter: they begin again, in the right frame.
    const entering = w.busy() && performance.now() - entered.current < 600;
    if (w.busy() && !turned && !entering) {
      // A line of text more or less is no reason to cut a scene short.
      waiting.current.push(() => { fit(); runner.current?.wake(); });
      return;
    }
    w.skip();
    fit();
    if (entering) w.arrive(live.current.pace);
    runner.current?.wake();
  }, [insets.top, insets.right, insets.bottom, insets.left, flipped, props.motion]);

  // Play the newest move; jump for everything else (review, restored games, several moves at once).
  useLayoutEffect(() => {
    const w = world.current;
    if (!w || filming.current) return;
    const was = shown.current;
    const { pace, arrive } = live.current;
    if (was.key !== gameKey || was.ply < 0) {
      w.skip();
      w.show(pieces[view]!, beats.slice(0, view));
      if (arrive && view === 0 && pace !== 'instant') {
        w.arrive(pace);
        entered.current = performance.now();
      }
      shown.current = { key: gameKey, ply: view, ended: !!result };
    } else {
      if (view !== was.ply) {
        w.skip();
        if (view === was.ply + 1) w.play(beats[view - 1]!, pieces[view]!, pace);
        else w.show(pieces[view]!, beats.slice(0, view));
      }
      if (result && !was.ended) w.end(result, pace);
      shown.current = { key: gameKey, ply: view, ended: !!result };
    }
    runner.current?.wake();
  }, [mod, gameKey, view, beats, result]);

  const { marks } = props;
  useLayoutEffect(() => {
    if (filming.current) return;
    world.current?.mark(marks);
    runner.current?.wake();
  }, [mod, marks]);

  // ----- touches -----
  const press = useRef<{ id: number; from: Square; x: number; y: number; moved: boolean } | null>(null);
  const place = (e: React.PointerEvent) => {
    const box = root.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: React.PointerEvent) => {
    const w = world.current;
    if (!w || filming.current || !e.isPrimary || e.button > 0) return;
    const { x, y } = place(e);
    const square = w.squareAt(x, y);
    const taken = square && live.current.onPress(square);
    if (taken === 'drag') {
      press.current = { id: e.pointerId, from: square!, x, y, moved: false };
      root.current!.setPointerCapture(e.pointerId);
    } else if (taken !== 'done') w.poke(x, y);
    runner.current?.wake();
  };
  const move = (e: React.PointerEvent) => {
    const w = world.current;
    if (!w || filming.current) return;
    const { x, y } = place(e);
    const p = press.current;
    if (p) {
      if (e.pointerId !== p.id) return;
      p.moved ||= Math.hypot(x - p.x, y - p.y) > DRAG;
      if (p.moved) {
        w.drag({ from: p.from, x, y });
        live.current.onHover(w.squareAt(x, y));
      }
    } else if (e.pointerType === 'mouse') {
      root.current!.style.cursor = w.hover?.(x, y) ?? '';
    }
    runner.current?.wake();
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id) return;
    press.current = null;
    const w = world.current;
    if (!w) return;
    const { x, y } = place(e);
    if (p.moved) live.current.onDrop(p.from, e.type === 'pointerup' ? w.squareAt(x, y) : null);
    // After the move, so the piece can go on from where the hand let go.
    w.drag(null);
    live.current.onHover(null);
    runner.current?.wake();
  };

  useImperativeHandle(props.ref, (): StageHandle => {
    const wake = () => runner.current?.wake();
    return {
      idle: () =>
        new Promise((resolve) => {
          if (!world.current?.busy() || document.hidden) return resolve();
          waiting.current.push(resolve);
          wake();
        }),
      skip() {
        const w = world.current;
        if (!w?.busy()) return false;
        w.skip();
        wake();
        return true;
      },
      busy: () => !!world.current?.busy(),
      project: (square) => world.current?.project(square) ?? null,
      gesture(color, gesture) {
        world.current?.gesture?.(color, gesture);
        wake();
      },
      poster: async () => (await world.current?.poster()) ?? null,
      film: {
        show(ply) {
          filming.current = true;
          const { beats: b, pieces: p } = live.current;
          world.current?.skip();
          world.current?.show(p[ply]!, b.slice(0, ply));
          world.current?.mark({ selected: null, targets: [], last: null, check: null, focus: null });
          wake();
        },
        play(ply, squares, kind) {
          const { beats: b, pieces: p } = live.current;
          world.current?.shot?.({ kind, squares });
          world.current?.play(b[ply - 1]!, p[ply]!, 'film');
          wake();
        },
        end(result) {
          world.current?.end(result, 'film');
          wake();
        },
        stop() {
          filming.current = false;
          const { beats: b, pieces: p, view: v, marks: m } = live.current;
          world.current?.skip();
          world.current?.show(p[v]!, b.slice(0, v));
          world.current?.mark(m);
          wake();
        },
      },
    };
  }, []);

  useEffect(() => settle, []);

  return (
    <div
      ref={root}
      className="stage"
      aria-hidden="true"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
