import { useState } from 'react';
import { Modal } from '../panels/Modal';
import { inviteLink } from './api';

export function InviteCard({ code, onClose }: { code: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);
  return (
    <Modal title="Invite your opponent" className="invite" onClose={onClose}>
      <p>Send this link to a friend. The battle starts when they join.</p>
      <input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
      <div className="actions">
        <button
          type="button"
          className="primary"
          data-autofocus
          onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {'share' in navigator && (
          <button type="button" onClick={() => navigator.share({ title: 'Warboard', text: 'Play chess with me', url: link }).catch(() => {})}>
            Share
          </button>
        )}
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
