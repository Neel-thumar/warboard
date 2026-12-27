import type { Position, Square } from '@chess/core';
import { useState, type PointerEvent } from 'react';
import { colorName, pieceName } from './names';
import { PieceIcon } from './PieceIcon';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const DRAG_THRESHOLD = 6;

type Drag = { from: Square; startX: number; startY: number; x: number; y: number; moved: boolean; wasSelected: boolean };

type Props = {
  position: Position;
  flipped: boolean;
  selected: Square | null;
  targets: Square[];
  onSelect: (square: Square | null) => void;
  onMove: (from: Square, to: Square) => void;
};

export function Board({ position, flipped, selected, targets, onSelect, onMove }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const files = flipped ? [...FILES].reverse() : FILES;
  const ranks = flipped ? [...RANKS].reverse() : RANKS;
  const pieces = new Map(position.pieces.map((p) => [p.square, p]));
  const playing = position.status.kind === 'playing';

  const canPick = (square: Square) => playing && pieces.get(square)?.color === position.turn;

  // Handles the first half of both tap-to-move and drag-to-move.
  function press(square: Square) {
    if (selected && targets.includes(square)) onMove(selected, square);
    else onSelect(canPick(square) ? square : null);
  }

  function pointerDown(event: PointerEvent, square: Square) {
    if (!event.isPrimary || event.button !== 0) return;
    if (canPick(square)) {
      event.currentTarget.setPointerCapture(event.pointerId);
      const { clientX: x, clientY: y } = event;
      setDrag({ from: square, startX: x, startY: y, x, y, moved: false, wasSelected: selected === square });
    }
    press(square);
  }

  function pointerMove(event: PointerEvent) {
    if (!drag || !event.isPrimary) return;
    const { clientX: x, clientY: y } = event;
    const moved = drag.moved || Math.hypot(x - drag.startX, y - drag.startY) > DRAG_THRESHOLD;
    setDrag({ ...drag, x, y, moved });
  }

  function pointerUp(event: PointerEvent) {
    if (!drag || !event.isPrimary) return;
    setDrag(null);
    if (!drag.moved) {
      if (drag.wasSelected) onSelect(null);
      return;
    }
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const to = element?.closest<HTMLElement>('[data-square]')?.dataset.square as Square | undefined;
    if (to && targets.includes(to)) onMove(drag.from, to);
  }

  const dragged = drag?.moved ? pieces.get(drag.from) : undefined;

  return (
    <div className="board" onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => setDrag(null)}>
      {ranks.map((rank, row) =>
        files.map((file, col) => {
          const square = `${file}${rank}` as Square;
          const piece = pieces.get(square);
          const dark = (FILES.indexOf(file) + Number(rank)) % 2 === 1;
          const classes = [
            'square',
            dark ? 'dark' : 'light',
            selected === square && 'selected',
            (position.lastMove?.from === square || position.lastMove?.to === square) && 'last',
            position.inCheck && piece?.type === 'k' && piece.color === position.turn && 'check',
            targets.includes(square) && (piece ? 'capture' : 'target'),
            drag?.moved && drag.from === square && 'lifted',
          ];
          return (
            <button
              key={square}
              type="button"
              className={classes.filter(Boolean).join(' ')}
              data-square={square}
              aria-label={piece ? `${square}, ${colorName[piece.color]} ${pieceName[piece.type]}` : square}
              aria-pressed={selected === square}
              onPointerDown={(event) => pointerDown(event, square)}
              // detail is 0 only for keyboard activation; pointers are handled above.
              onClick={(event) => event.detail === 0 && press(square)}
            >
              {col === 0 && <span className="coord rank">{rank}</span>}
              {row === 7 && <span className="coord file">{file}</span>}
              {piece && <PieceIcon type={piece.type} color={piece.color} />}
            </button>
          );
        }),
      )}
      {drag && dragged && (
        <div className="ghost" style={{ left: drag.x, top: drag.y }}>
          <PieceIcon type={dragged.type} color={dragged.color} />
        </div>
      )}
    </div>
  );
}
