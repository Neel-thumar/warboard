import type { ArmyId, Color, PromotionPiece } from '@chess/core';
import { Piece } from '../art';
import { pieceName } from '../names';
import { Modal } from './Modal';

const CHOICES: PromotionPiece[] = ['q', 'r', 'b', 'n'];

type Props = {
  color: Color;
  army: ArmyId;
  turned: boolean;
  onChoose: (piece: PromotionPiece) => void;
  onCancel: () => void;
};

export function PromotionDialog({ color, army, turned, onChoose, onCancel }: Props) {
  return (
    <Modal title="Promote pawn to" className={turned ? 'turned' : ''} onClose={onCancel}>
      <div className="choices">
        {CHOICES.map((piece) => (
          <button key={piece} type="button" aria-label={pieceName[piece]} onClick={() => onChoose(piece)}>
            <Piece army={army} type={piece} color={color} />
          </button>
        ))}
      </div>
      <div className="actions">
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </Modal>
  );
}
