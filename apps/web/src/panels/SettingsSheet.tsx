import { BATTLEFIELDS, type BattlefieldId } from '@chess/core';
import type { Level } from '../contract';
import type { Settings } from '../state/storage';
import { Modal } from './Modal';

const TOGGLES = [
  ['sound', 'Sound'],
  ['banners', 'Battle banners'],
  ['scars', 'Battle scars on the board'],
  ['hints', 'Show legal moves'],
  ['coords', 'Board coordinates'],
  ['autoFlip', 'Turn the board after each move'],
  ['tabletop', 'Tabletop mode (players face each other)'],
] as const;

type Props = { settings: Settings; level: Level; onChange: (patch: Partial<Settings>) => void; onClose: () => void };

export function SettingsSheet({ settings, level, onChange, onClose }: Props) {
  return (
    <Modal title="Settings" onClose={onClose}>
      <h3>Spectacle</h3>
      <div className="picker">
        {(['epic', 'calm', 'off'] as const).map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => onChange({ level: l })}>
            {l[0]!.toUpperCase() + l.slice(1)}
          </button>
        ))}
      </div>
      <h3>Battlefield</h3>
      <div className="picker">
        {(['surprise', ...Object.keys(BATTLEFIELDS)] as (BattlefieldId | 'surprise')[]).map((id) => (
          <button key={id} type="button" aria-pressed={settings.battlefield === id} onClick={() => onChange({ battlefield: id })}>
            {id === 'surprise' ? 'Surprise me' : BATTLEFIELDS[id].name}
          </button>
        ))}
      </div>
      {TOGGLES.map(([key, label]) => (
        <label key={key} className="toggle">
          {label}
          <input type="checkbox" checked={settings[key]} onChange={(e) => onChange({ [key]: e.target.checked })} />
        </label>
      ))}
      <label className="toggle">
        Volume
        <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => onChange({ volume: Number(e.target.value) })} />
      </label>
      <div className="actions">
        <button type="button" className="primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
