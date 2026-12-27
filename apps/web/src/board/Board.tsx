import type { ArmyId, Color, PieceState, Square } from '@chess/core';
import { useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { FrameCorner, Piece } from '../art';
import { colorName, pieceName } from '../names';
import './board.css';

const FILES = 'abcdefgh';
const DRAG_THRESHOLD = 6;

/** Screen column and row (0..7) of a square. */
export function cell(square: Square, flipped: boolean) {
  const col = FILES.indexOf(square[0]!);
  const row = 8 - Number(square[1]);
  return flipped ? { col: 7 - col, row: 7 - row } : { col, row };
}
const squareAt = (col: number, row: number, flipped: boolean) =>
  `${FILES[flipped ? 7 - col : col]}${flipped ? row + 1 : 8 - row}` as Square;

export type ShownPiece = PieceState & { captured: boolean; pips: number };

type Props = {
  frameRef: RefObject<HTMLDivElement | null>;
  pieces: ShownPiece[];
  army: Record<Color, ArmyId>;
  turn: Color;
  flipped: boolean;
  tabletop: boolean;
  coords: boolean;
  hints: boolean;
  interactive: boolean;
  selected: Square | null;
  targets: Square[];
  lastMove: { from: Square; to: Square } | null;
  check: Square | null;
  scars: { square: Square; ply: number }[];
  onSelect: (square: Square | null) => void;
  onMove: (from: Square, to: Square, dropped: boolean) => void;
};

type Drag = { id: number; from: Square; node: HTMLElement; x: number; y: number; moved: boolean; wasSelected: boolean };

const SCARS = [
  'M50 50 30 34 26 18M50 50 70 40 84 44M50 50 46 72 56 86M46 72 30 78',
  'M50 52 52 28 66 14M50 52 24 58 14 72M50 52 72 70 74 88M24 58 16 46',
  'M48 50 22 28M48 50 80 30 88 16M48 50 66 62 90 66M48 50 34 74 36 90',
];

export function Board(props: Props) {
  const { pieces, flipped, selected, targets, turn, interactive } = props;
  const drag = useRef<Drag | null>(null);
  const [focus, setFocus] = useState<Square>('e2');
  const boardRef = useRef<HTMLDivElement>(null);

  const standing = new Map(pieces.filter((p) => !p.captured).map((p) => [p.square, p]));
  const scarAt = new Map(props.scars.map((s) => [s.square, s])); // newest wins
  const canPick = (square: Square) => interactive && standing.get(square)?.color === turn;

  function press(square: Square) {
    if (selected && targets.includes(square)) props.onMove(selected, square, false);
    else props.onSelect(canPick(square) ? square : null);
  }

  function pointerDown(event: PointerEvent, square: Square) {
    if (!event.isPrimary || event.button !== 0) return;
    setFocus(square);
    if (canPick(square)) {
      const id = standing.get(square)!.id;
      const node = props.frameRef.current?.querySelector<HTMLElement>(`.slot[data-id="${id}"] .motion`);
      if (node) {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: event.pointerId, from: square, node,
          x: event.clientX, y: event.clientY, moved: false, wasSelected: selected === square,
        };
      }
    }
    press(square);
  }

  // The dragged piece is moved directly, so dragging causes no React renders.
  function pointerMove(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    d.moved = true;
    d.node.style.transform = `translate(${dx}px, ${dy}px) scale(1.15)`;
    d.node.parentElement!.classList.add('dragging');
  }

  function release(event: PointerEvent, cancelled: boolean) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    d.node.style.transform = '';
    d.node.parentElement!.classList.remove('dragging');
    if (cancelled) return;
    if (!d.moved) {
      if (d.wasSelected) props.onSelect(null);
      return;
    }
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const to = element?.closest<HTMLElement>('[data-square]')?.dataset.square as Square | undefined;
    if (to && targets.includes(to)) props.onMove(d.from, to, true);
  }

  // The board is a single tab stop; arrows move between squares.
  function keyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') return props.onSelect(null);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const { col, row } = cell(focus, flipped);
    const next = squareAt(Math.min(7, Math.max(0, col + step[0]!)), Math.min(7, Math.max(0, row + step[1]!)), flipped);
    setFocus(next);
    boardRef.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus();
  }

  return (
    <div className="board-frame" ref={props.frameRef}>
      <div
        className="board"
        ref={boardRef}
        onKeyDown={keyDown}
        onPointerMove={pointerMove}
        onPointerUp={(e) => release(e, false)}
        onPointerCancel={(e) => release(e, true)}
      >
        {Array.from({ length: 64 }, (_, i) => {
          const col = i % 8;
          const row = Math.floor(i / 8);
          const square = squareAt(col, row, flipped);
          const piece = standing.get(square);
          const scar = scarAt.get(square);
          const dark = (FILES.indexOf(square[0]!) + Number(square[1])) % 2 === 1;
          const target = targets.includes(square);
          const classes = [
            'square',
            dark ? 'dark' : 'light',
            selected === square && 'selected',
            (props.lastMove?.from === square || props.lastMove?.to === square) && 'last',
            props.check === square && 'check',
            target && props.hints && (piece ? 'capture' : 'target'),
          ];
          return (
            <button
              key={square}
              type="button"
              tabIndex={square === focus ? 0 : -1}
              className={classes.filter(Boolean).join(' ')}
              data-square={square}
              aria-label={
                (piece ? `${square}, ${colorName[piece.color]} ${pieceName[piece.type]}` : square) +
                (target ? ', legal move' : '')
              }
              aria-pressed={selected === square}
              onPointerDown={(event) => pointerDown(event, square)}
              // detail is 0 only for keyboard activation; pointers are handled above.
              onClick={(event) => event.detail === 0 && press(square)}
            >
              {scar && (
                <svg className="scar" viewBox="0 0 100 100" aria-hidden="true">
                  <path d={SCARS[scar.ply % 3]} transform={`rotate(${(scar.ply * 67) % 360} 50 50)`} />
                </svg>
              )}
              {props.coords && col === 0 && <span className="coord rank">{square[1]}</span>}
              {props.coords && row === 7 && <span className="coord file">{square[0]}</span>}
              <span className="mark" />
            </button>
          );
        })}
      </div>
      <div className="piece-layer" aria-hidden="true">
        {pieces.map((p) => {
          const { col, row } = cell(p.square, flipped);
          const classes = ['slot', p.captured && 'captured', selected === p.square && !p.captured && 'lifted'];
          return (
            <div
              key={p.id}
              data-id={p.id}
              className={classes.filter(Boolean).join(' ')}
              style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}
            >
              <div className="motion">
                <div className={props.tabletop && p.color === (flipped ? 'w' : 'b') ? 'art turned' : 'art'}>
                  <Piece army={props.army[p.color]} type={p.type} color={p.color} pips={p.pips} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="fx-overlay" aria-hidden="true" />
      <canvas className="fx-canvas" aria-hidden="true" />
      {['tl', 'tr', 'bl', 'br'].map((corner) => (
        <span key={corner} className={`boss ${corner}`} aria-hidden="true">
          <FrameCorner />
        </span>
      ))}
    </div>
  );
}
