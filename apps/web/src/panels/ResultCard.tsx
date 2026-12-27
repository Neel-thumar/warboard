import { BANNERS } from '@chess/core';
import { useEffect, useState } from 'react';
import { Sigil } from '../art';
import type { Player } from '../state/storage';
import { Modal } from './Modal';

type Props = {
  title: string;
  detail: string;
  facts: string[];
  /** The winner, or both players after a draw. */
  honoured: Player[];
  score: { text: string; onReset: () => void } | null;
  pgn: string;
  onRematch: () => void;
  rematchLabel?: string;
  newLabel?: string;
  onNew: () => void;
  onClose: () => void;
};

export function ResultCard({ title, detail, facts, honoured, score, pgn, onRematch, rematchLabel = 'Rematch', newLabel = 'New battle', onNew, onClose }: Props) {
  // A tap meant to skip the animation must not land on a button.
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, []);
  const guard = (action: () => void) => () => ready && action();

  return (
    <Modal title={title} className="result" onClose={onClose}>
      <div className="pennants" aria-hidden="true">
        {honoured.map((p, i) => (
          <div key={i} className="flag" style={{ background: BANNERS[p.banner] }}>
            <Sigil id={p.sigil} />
          </div>
        ))}
      </div>
      <p className="detail">{detail}</p>
      <ul>
        {facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {score && (
        <p className="score">
          {score.text}
          <button type="button" className="link" onClick={guard(score.onReset)}>reset</button>
        </p>
      )}
      <div className="actions">
        <button type="button" className="primary" onClick={guard(onRematch)}>{rematchLabel}</button>
        <button type="button" onClick={guard(onNew)}>{newLabel}</button>
        <button type="button" onClick={guard(onClose)}>View board</button>
        <button type="button" onClick={guard(() => navigator.clipboard?.writeText(pgn).then(() => setCopied(true), () => {}))}>
          {copied ? 'Copied' : 'Copy PGN'}
        </button>
      </div>
    </Modal>
  );
}
