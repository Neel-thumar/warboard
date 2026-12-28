/**
 * The same 64 buttons in two roles: an invisible board over the world for keyboards and screen readers,
 * and the visible, plain tactical board.
 */
import type { PieceState, Square } from '@chess/core';
import { memo, useEffect, useRef, useState } from 'react';
import { SHAPES, plinth } from '../ui/silhouettes';
import type { Marks } from '../worlds/types';

export const PieceIcon = memo(function PieceIcon({ type, color }: Pick<PieceState, 'type' | 'color'>) {
  const s = SHAPES[type];
  return (
    <svg viewBox="0 0 100 100" className={`icon ${color}`} aria-hidden="true">
      <path d={[s.body, ...plinth(s.foot)].join('')} />
      <path d={s.seams} className="seams" />
    </svg>
  );
});

type Props = {
  pieces: PieceState[];
  marks: Marks;
  flipped: boolean;
  visible: boolean;
  coords: boolean;
  /** Something else paints the board (TopView): the buttons only take touches and keys. */
  painted?: { drag(ghost: { from: Square; x: number; y: number } | null): void; poke(square: Square): void };
  label(square: Square, piece: PieceState | undefined): string;
  onPress(square: Square): 'drag' | 'done' | 'none';
  onDrop(from: Square, to: Square | null): void;
  onFocus(square: Square | null): void;
};

const FILES = 'abcdefgh';
export const squareOf = (col: number, row: number, flipped: boolean) =>
  `${FILES[flipped ? 7 - col : col]}${flipped ? row + 1 : 8 - row}` as Square;

export function Board({ pieces, marks, flipped, visible, coords, painted, label, onPress, onDrop, onFocus }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(() => (flipped ? 60 : 52));
  const [ghost, show] = useState<{ from: Square; x: number; y: number } | null>(null);
  const setGhost = (g: typeof ghost) => (painted ? painted.drag(g) : show(g));
  const press = useRef<{ id: number; from: Square; x: number; y: number; moved: boolean } | null>(null);

  // Focus must not stay behind when the board turns under it.
  useEffect(() => setCursor((c) => 63 - c), [flipped]);

  const under = (e: React.PointerEvent): Square | null => {
    const b = ref.current!.getBoundingClientRect();
    const col = Math.floor(((e.clientX - b.left) / b.width) * 8);
    const row = Math.floor(((e.clientY - b.top) / b.height) * 8);
    return col >= 0 && col < 8 && row >= 0 && row < 8 ? squareOf(col, row, flipped) : null;
  };

  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const col = (cursor % 8) + (Math.abs(step) === 1 ? step : 0);
    const next = cursor + step;
    if (col < 0 || col > 7 || next < 0 || next > 63) return;
    setCursor(next);
    ref.current!.querySelectorAll<HTMLElement>('button')[next]!.focus();
  }

  return (
    <div
      ref={ref}
      className={visible ? `board tactical ${painted ? 'painted' : ''}` : 'board ghostly'}
      role="group"
      aria-label="Chess board. Arrow keys move, Enter picks up and puts down."
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        const square = under(e);
        if (!square || e.button > 0 || !e.isPrimary) return;
        const taken = onPress(square);
        if (taken === 'none') painted?.poke(square);
        if (taken !== 'drag') return;
        press.current = { id: e.pointerId, from: square, x: e.clientX, y: e.clientY, moved: false };
        ref.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (!p || p.id !== e.pointerId) return;
        p.moved ||= Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6;
        const b = ref.current!.getBoundingClientRect();
        if (p.moved) setGhost({ from: p.from, x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 });
      }}
      onPointerUp={(e) => {
        const p = press.current;
        press.current = null;
        setGhost(null);
        if (p?.moved) onDrop(p.from, under(e));
      }}
      onPointerCancel={() => {
        press.current = null;
        setGhost(null);
      }}
    >
      {Array.from({ length: 64 }, (_, i) => {
        const col = i % 8;
        const row = Math.floor(i / 8);
        const square = squareOf(col, row, flipped);
        const piece = pieces.find((p) => p.square === square);
        const target = marks.targets.find((t) => t.square === square);
        const dark = (col + row) % 2 === 1;
        const classes = [
          dark ? 'dark' : 'light',
          marks.selected === square && 'selected',
          target && (target.capture ? 'takes' : 'target'),
          (marks.last?.from === square || marks.last?.to === square) && 'last',
          marks.check === square && 'check',
        ].filter(Boolean).join(' ');
        const drag = ghost?.from === square;
        return (
          <button
            key={i}
            type="button"
            data-square={square}
            className={classes}
            tabIndex={i === cursor ? 0 : -1}
            aria-label={label(square, piece)}
            aria-pressed={marks.selected === square}
            onFocus={(e) => {
              setCursor(i);
              onFocus(e.currentTarget.matches(':focus-visible') ? square : null);
            }}
            onBlur={() => onFocus(null)}
            // Pointers are handled above; a click without one is a key press or a screen reader.
            onClick={(e) => e.detail === 0 && onPress(square)}
          >
            {visible && !painted && piece && (
              <span className={drag ? 'lifted' : undefined} style={drag ? { transform: `translate(${ghost.x * 8 - col * 100 - 50}%, ${ghost.y * 8 - row * 100 - 60}%)` } : undefined}>
                <PieceIcon type={piece.type} color={piece.color} />
              </span>
            )}
            {visible && !painted && coords && row === 7 && <i className="file">{square[0]}</i>}
            {visible && !painted && coords && col === 0 && <i className="rank">{square[1]}</i>}
          </button>
        );
      })}
    </div>
  );
}
