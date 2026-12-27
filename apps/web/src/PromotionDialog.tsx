import type { Color, PromotionPiece } from '@chess/core';
import { useEffect, useRef } from 'react';
import { pieceName } from './names';
import { PieceIcon } from './PieceIcon';

const CHOICES: PromotionPiece[] = ['q', 'r', 'b', 'n'];

type Props = { color: Color; onChoose: (piece: PromotionPiece) => void; onCancel: () => void };

export function PromotionDialog({ color, onChoose, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog ref={ref} className="promotion" onCancel={onCancel}>
      <p>Promote pawn to</p>
      <div className="choices">
        {CHOICES.map((piece) => (
          <button key={piece} type="button" aria-label={pieceName[piece]} onClick={() => onChoose(piece)}>
            <PieceIcon type={piece} color={color} />
          </button>
        ))}
      </div>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </dialog>
  );
}
