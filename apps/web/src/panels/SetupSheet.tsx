import {
  ARMY_IDS, ARMY_NAMES, BANNERS, BATTLEFIELDS, SIGIL_IDS,
  type BannerId, type BattlefieldId, type Color, type TimeControl,
} from '@chess/core';
import { useState } from 'react';
import { Piece, Sigil } from '../art';
import { colorName } from '../names';
import type { Player, Settings } from '../state/storage';
import { Modal } from './Modal';

const PRESETS: (TimeControl | null)[] = [
  null,
  { minutes: 1, increment: 0 },
  { minutes: 3, increment: 2 },
  { minutes: 5, increment: 0 },
  { minutes: 10, increment: 0 },
  { minutes: 15, increment: 10 },
];
const timeLabel = (t: TimeControl | null) => (t ? `${t.minutes}+${t.increment}` : 'No clock');

type Props = { settings: Settings; onStart: (settings: Settings) => void; onClose: () => void };

export function SetupSheet({ settings, onStart, onClose }: Props) {
  const [draft, setDraft] = useState(settings);
  const [custom, setCustom] = useState(!PRESETS.some((p) => timeLabel(p) === timeLabel(settings.timeControl)));
  const set = (color: Color, patch: Partial<Player>) =>
    setDraft((d) => ({ ...d, players: { ...d.players, [color]: { ...d.players[color], ...patch } } }));
  const setTime = (patch: Partial<TimeControl>) =>
    setDraft((d) => ({ ...d, timeControl: { minutes: 10, increment: 0, ...d.timeControl, ...patch } }));
  const clamp = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(value)) || min));

  return (
    <Modal title="New battle" className="setup" onClose={onClose}>
      <div className="sides">
        {(['w', 'b'] as const).map((color) => {
          const p = draft.players[color];
          const rival = draft.players[color === 'w' ? 'b' : 'w'];
          return (
            <fieldset key={color}>
              <legend>{colorName[color]}</legend>
              <input
                aria-label={`${colorName[color]} player name`}
                placeholder="Name (optional)"
                maxLength={20}
                value={p.name}
                onChange={(e) => set(color, { name: e.target.value })}
              />
              <div className="picker">
                {ARMY_IDS.map((army) => (
                  <button key={army} type="button" className="army" aria-pressed={p.army === army} onClick={() => set(color, { army })}>
                    <span>
                      <Piece army={army} type="k" color={color} />
                    </span>
                    {ARMY_NAMES[army]}
                  </button>
                ))}
              </div>
              <div className="picker">
                {(Object.keys(BANNERS) as BannerId[]).map((banner) => (
                  <button
                    key={banner}
                    type="button"
                    className="swatch"
                    aria-label={`${banner} banner`}
                    aria-pressed={p.banner === banner}
                    disabled={rival.banner === banner}
                    style={{ background: BANNERS[banner] }}
                    onClick={() => set(color, { banner })}
                  />
                ))}
              </div>
              <div className="picker">
                {SIGIL_IDS.map((sigil) => (
                  <button key={sigil} type="button" className="sigil" aria-label={`${sigil} sigil`} aria-pressed={p.sigil === sigil} onClick={() => set(color, { sigil })}>
                    <Sigil id={sigil} />
                  </button>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
      <button type="button" onClick={() => setDraft((d) => ({ ...d, players: { w: d.players.b, b: d.players.w } }))}>
        ⇄ Swap colours
      </button>

      <h3>Time</h3>
      <div className="picker">
        {PRESETS.map((t) => (
          <button
            key={timeLabel(t)}
            type="button"
            aria-pressed={!custom && timeLabel(t) === timeLabel(draft.timeControl)}
            onClick={() => {
              setCustom(false);
              setDraft((d) => ({ ...d, timeControl: t }));
            }}
          >
            {timeLabel(t)}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => { setCustom(true); setTime({}); }}>
          Custom
        </button>
      </div>
      {custom && (
        <div className="custom">
          <label>
            Minutes
            <input type="number" min={1} max={180} value={draft.timeControl?.minutes ?? 10} onChange={(e) => setTime({ minutes: clamp(e.target.value, 1, 180) })} />
          </label>
          <label>
            Seconds per move
            <input type="number" min={0} max={60} value={draft.timeControl?.increment ?? 0} onChange={(e) => setTime({ increment: clamp(e.target.value, 0, 60) })} />
          </label>
        </div>
      )}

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
