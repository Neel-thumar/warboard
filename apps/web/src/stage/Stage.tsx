/** Hosts one world: keeps it in step with the game, turns touches into moves, and says when a scene has ended. */
import type { Beat, Gesture, Color, PieceState, Square } from '@chess/core';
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
  /** Back to the playing view, after the player has looked around. */
  unturn(): void;
};

type Props = {
  ref: Ref<StageHandle>;
  mod: WorldModule;
  /** Changes when another game begins. */
  gameKey: string | number;
  beats: Beat[];
  pieces: PieceState[][];
  /** Premoves not yet played, shown as if they had been. */
  preview: PieceState[] | null;
  /** How many plies are shown. */
  view: number;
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
  /** The player has turned the camera (true) or brought it back; squares are elsewhere on the screen now. */
  onTurn?(turned: boolean): void;
};

const DRAG = 7;

/** The mating or drawing move is told like any other: no ending is played, only the last position stays. */
const quiet = ({ end, ...beat }: Beat): Beat => (end ? { ...beat, feats: beat.feats.filter((f) => !f.endsWith('Mate')) } : beat);

export function Stage(props: Props) {
  const root = useRef<HTMLDivElement>(null);
  const live = useRef(props);
  live.current = props;
  const world = useRef<World | null>(null);
  const runner = useRef<Runner | null>(null);
  const waiting = useRef<(() => void)[]>([]);
  /** When the armies began to enter, and the frame the board was last put in. */
  const entered = useRef(-1e4);
  const framed = useRef('');
  /** The camera has been turned and has not come to rest yet. */
  const looked = useRef(false);
  const shown = useRef({ key: '' as string | number, ply: -1, preview: false });
  const { mod, beats, pieces, view, gameKey, preview } = props;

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
        if (next && looked.current) { looked.current = false; live.current.onTurn?.(!!w.astray); }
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
    // The wheel brings the eye nearer.
    const wheel = (e: WheelEvent) => {
      if (!w.orbit) return;
      e.preventDefault();
      w.orbit(0, 0, Math.exp(Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 18 : e.deltaY)) * 0.0022));
      looked.current = true;
      runner.current?.wake();
    };
    root.current!.addEventListener('wheel', wheel, { passive: false });
    const lost = () => fail('the graphics context was lost');
    root.current!.addEventListener('webglcontextlost', lost, true);
    const element = root.current!;
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      element.removeEventListener('webglcontextlost', lost, true);
      element.removeEventListener('wheel', wheel);
      observer.disconnect();
      r.stop();
      closeBerth(berth);
      settle();
      world.current = runner.current = null;
      shown.current = { key: '', ply: -1, preview: false };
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
    if (!w) return;
    const was = shown.current;
    const { pace, arrive } = live.current;
    const past = () => beats.slice(0, view).map(quiet);
    if (was.key !== gameKey || was.ply < 0) {
      w.skip();
      w.show(pieces[view]!, past());
      if (arrive && view === 0 && pace !== 'instant') {
        w.arrive(pace);
        entered.current = performance.now();
      }
    } else if (preview || was.preview) {
      // Premoves are made for speed: with them on the board nothing is played out.
      w.skip();
      w.show(preview ?? pieces[view]!, past());
    } else if (view !== was.ply) {
      w.skip();
      if (view === was.ply + 1) w.play(quiet(beats[view - 1]!), pieces[view]!, pace);
      else w.show(pieces[view]!, past());
    }
    shown.current = { key: gameKey, ply: view, preview: !!preview };
    runner.current?.wake();
  }, [mod, gameKey, view, beats, preview]);

  const { marks } = props;
  useLayoutEffect(() => {
    world.current?.mark(marks);
    runner.current?.wake();
  }, [mod, marks]);

  // ----- touches -----
  const press = useRef<{ id: number; from: Square; x: number; y: number; moved: boolean } | null>(null);
  /** Looking around: which fingers are down beside the pieces, and whether they have moved. */
  const eyes = useRef<{ points: Map<number, { x: number; y: number }>; x: number; y: number; moved: boolean } | null>(null);
  const place = (e: React.PointerEvent) => {
    const box = root.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: React.PointerEvent) => {
    const w = world.current;
    if (!w) return;
    const { x, y } = place(e);
    if (eyes.current && !e.isPrimary) {
      eyes.current.points.set(e.pointerId, { x, y });
      eyes.current.moved = true;
      root.current!.setPointerCapture(e.pointerId);
      return;
    }
    if (!e.isPrimary || e.button > 0) return;
    const square = w.squareAt(x, y);
    const taken = square && live.current.onPress(square);
    if (taken === 'drag') {
      press.current = { id: e.pointerId, from: square!, x, y, moved: false };
      root.current!.setPointerCapture(e.pointerId);
    } else if (taken !== 'done') {
      // Where the camera can be turned, only letting go tells a touch from a turn.
      if (w.orbit) { eyes.current = { points: new Map([[e.pointerId, { x, y }]]), x, y, moved: false }; root.current!.setPointerCapture(e.pointerId); } else w.poke(x, y);
    }
    runner.current?.wake();
  };
  const move = (e: React.PointerEvent) => {
    const w = world.current;
    if (!w) return;
    const { x, y } = place(e);
    const p = press.current, eye = eyes.current, was = eye?.points.get(e.pointerId);
    if (eye && was) {
      eye.moved ||= Math.hypot(x - eye.x, y - eye.y) > DRAG;
      if (!eye.moved) return;
      const others = [...eye.points].filter(([id]) => id !== e.pointerId).map(([, q]) => q), share = 1 / eye.points.size;
      const zoom = others[0] ? Math.hypot(was.x - others[0].x, was.y - others[0].y) / Math.max(20, Math.hypot(x - others[0].x, y - others[0].y)) : 1;
      w.orbit!((x - was.x) * share, (y - was.y) * share, zoom);
      eye.points.set(e.pointerId, { x, y });
      looked.current = true;
      root.current!.style.cursor = 'grabbing';
    } else if (p) {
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
    const p = press.current, eye = eyes.current;
    if (eye?.points.delete(e.pointerId)) {
      if (!eye.points.size) {
        eyes.current = null;
        root.current!.style.cursor = '';
        if (!eye.moved && e.type === 'pointerup') world.current?.poke(eye.x, eye.y);
      }
      runner.current?.wake();
      return;
    }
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
      unturn() { world.current?.level?.(); looked.current = true; wake(); },
      poster: async () => (await world.current?.poster()) ?? null,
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
