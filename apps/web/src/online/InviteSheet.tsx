import { useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { inviteLink } from './api';

export function InviteSheet({ code, onClose }: { code: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);
  return (
    <Sheet title="A chair for your friend" className="invite" onClose={onClose}>
      <p>Send this link to a friend. The game begins when they sit down.</p>
      <input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
      <div className="actions">
        <button
          type="button"
          className="action primary"
          data-autofocus
          onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {'share' in navigator && (
          <button type="button" className="action" onClick={() => navigator.share({ title: 'Small Wars', text: 'Play chess with me', url: link }).catch(() => {})}>
            Share
          </button>
        )}
        <button type="button" className="action" onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}
