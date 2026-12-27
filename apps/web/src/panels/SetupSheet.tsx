import { BATTLEFIELDS, type BattlefieldId, type Color, type Player } from '@chess/core';
import { useState } from 'react';
import { colorName } from '../names';
import type { Settings } from '../state/storage';
import { Modal } from './Modal';
import { PlayerPicker } from './PlayerPicker';
import { TimePicker } from './TimePicker';

type Props = { settings: Settings; onStart: (settings: Settings) => void; onClose: () => void };

export function SetupSheet({ settings, onStart, onClose }: Props) {
  const [draft, setDraft] = useState(settings);
  const set = (color: Color, patch: Partial<Player>) =>
    setDraft((d) => ({ ...d, players: { ...d.players, [color]: { ...d.players[color], ...patch } } }));

  return (
    <Modal title="New battle" className="setup" onClose={onClose}>
      <div className="sides">
        {(['w', 'b'] as const).map((color) => (
          <PlayerPicker
            key={color}
            color={color}
            label={colorName[color]}
            player={draft.players[color]}
            taken={draft.players[color === 'w' ? 'b' : 'w'].banner}
            onChange={(patch) => set(color, patch)}
          />
        ))}
      </div>
      <button type="button" onClick={() => setDraft((d) => ({ ...d, players: { w: d.players.b, b: d.players.w } }))}>
        ⇄ Swap colours
      </button>

      <TimePicker value={draft.timeControl} onChange={(timeControl) => setDraft((d) => ({ ...d, timeControl }))} />

      <h3>Battlefield</h3>
      <div className="picker">
        {(['surprise', ...Object.keys(BATTLEFIELDS)] as (BattlefieldId | 'surprise')[]).map((id) => (
          <button key={id} type="button" aria-pressed={draft.battlefield === id} onClick={() => setDraft((d) => ({ ...d, battlefield: id }))}>
            {id === 'surprise' ? 'Surprise me' : BATTLEFIELDS[id].name}
          </button>
        ))}
      </div>

      <div className="actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" data-autofocus onClick={() => onStart(draft)}>Start</button>
      </div>
    </Modal>
  );
}
