import {
  getPosition, legalTargets, makeMove, needsPromotion, newGame,
  type Move, type Square, type Status,
} from '@chess/core';
import { useMemo, useState } from 'react';
import { Board } from './Board';
import { colorName } from './names';
import { PromotionDialog } from './PromotionDialog';

const drawText = {
  stalemate: 'stalemate',
  repetition: 'threefold repetition',
  'fifty-move': 'the fifty-move rule',
  material: 'insufficient material',
};

function statusText(status: Status, turn: 'w' | 'b', inCheck: boolean): string {
  if (status.kind === 'checkmate') return `Checkmate. ${colorName[status.winner]} wins.`;
  if (status.kind === 'draw') return `Draw by ${drawText[status.reason]}.`;
  return `${colorName[turn]} to move${inCheck ? ' (check)' : ''}`;
}

export function App() {
  const [game, setGame] = useState(newGame);
  const [flipped, setFlipped] = useState(false);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<Pick<Move, 'from' | 'to'> | null>(null);

  const position = useMemo(() => getPosition(game), [game]);
  const targets = useMemo(() => (selected ? legalTargets(game, selected) : []), [game, selected]);

  function play(move: Move) {
    const next = makeMove(game, move);
    if (next) setGame(next);
    setSelected(null);
    setPromotion(null);
  }

  function move(from: Square, to: Square) {
    if (needsPromotion(game, from, to)) setPromotion({ from, to });
    else play({ from, to });
  }

  function restart() {
    const unfinished = game.moves.length > 0 && position.status.kind === 'playing';
    if (unfinished && !window.confirm('Abandon this game and start a new one?')) return;
    setGame(newGame());
    setSelected(null);
  }

  return (
    <main>
      <p className="status" role="status">
        {statusText(position.status, position.turn, position.inCheck)}
      </p>
      <Board
        position={position}
        flipped={flipped}
        selected={selected}
        targets={targets}
        onSelect={setSelected}
        onMove={move}
      />
      <div className="controls">
        <button type="button" onClick={() => setFlipped(!flipped)}>
          Flip board
        </button>
        <button type="button" onClick={restart}>
          New game
        </button>
      </div>
      {promotion && (
        <PromotionDialog
          color={position.turn}
          onChoose={(piece) => play({ ...promotion, promotion: piece })}
          onCancel={() => {
            setPromotion(null);
            setSelected(null);
          }}
        />
      )}
    </main>
  );
}
