import type { Color, Player, TimeControl } from '@chess/core';
import { useState } from 'react';
import { Modal } from '../panels/Modal';
import { PlayerPicker } from '../panels/PlayerPicker';
import { TimePicker } from '../panels/TimePicker';
import type { Settings } from '../state/storage';
import { createRoom, inviteLink, rememberRoom } from './api';

type Props = {
  settings: Settings;
  /** Stores the player's choices before leaving the page. */
  onSave: (player: Player, timeControl: TimeControl | null) => void;
  onClose: () => void;
};

export function OnlineSheet({ settings, onSave, onClose }: Props) {
  const [player, setPlayer] = useState(settings.players.w);
  const [timeControl, setTimeControl] = useState(settings.timeControl);
  const [color, setColor] = useState<Color | 'random'>('random');
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  async function create() {
    setState('busy');
    try {
      const code = await createRoom({ timeControl, color });
      onSave(player, timeControl);
      rememberRoom(code);
      location.assign(inviteLink(code));
    } catch {
      setState('failed');
    }
  }

  return (
    <Modal title="Play a friend online" className="setup" onClose={onClose}>
      <PlayerPicker color="w" label="You" player={player} onChange={(patch) => setPlayer({ ...player, ...patch })} />
      <h3>You play</h3>
      <div className="picker">
        {(['w', 'random', 'b'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={color === c} onClick={() => setColor(c)}>
            {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
          </button>
        ))}
      </div>
      <TimePicker value={timeControl} onChange={setTimeControl} />
      {state === 'failed' && <p role="alert">Could not reach the game server. Please try again.</p>}
      <div className="actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" data-autofocus disabled={state === 'busy'} onClick={create}>
          Create invite link
        </button>
      </div>
    </Modal>
  );
}
