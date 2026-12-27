import { useEffect, useState } from 'react';
import { Modal } from './Modal';

type Props = {
  title: string;
  detail: string;
  facts: string[];
  score: { text: string; onReset: () => void } | null;
  pgn: string;
  onRematch: () => void;
  onNew: () => void;
  onClose: () => void;
};

export function ResultCard({ title, detail, facts, score, pgn, onRematch, onNew, onClose }: Props) {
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
        <button type="button" className="primary" onClick={guard(onRematch)}>Rematch</button>
        <button type="button" onClick={guard(onNew)}>New battle</button>
        <button type="button" onClick={guard(onClose)}>View board</button>
        <button type="button" onClick={guard(() => navigator.clipboard?.writeText(pgn).then(() => setCopied(true), () => {}))}>
          {copied ? 'Copied' : 'Copy PGN'}
        </button>
      </div>
    </Modal>
  );
}
