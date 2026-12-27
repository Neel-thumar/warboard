import { ARMY_IDS, ARMY_NAMES, BANNERS, SIGIL_IDS, type BannerId, type Color, type Player } from '@chess/core';
import { Piece, Sigil } from '../art';

type Props = {
  /** Which metal to preview, and the accessible prefix for the name box. */
  color: Color;
  label: string;
  player: Player;
  taken?: BannerId;
  onChange: (patch: Partial<Player>) => void;
};

export function PlayerPicker({ color, label, player, taken, onChange }: Props) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <input
        aria-label={`${label} player name`}
        placeholder="Name (optional)"
        maxLength={20}
        value={player.name}
        onChange={(e) => onChange({ name: e.target.value })}
      />
      <div className="picker">
        {ARMY_IDS.map((army) => (
          <button key={army} type="button" className="army" aria-pressed={player.army === army} onClick={() => onChange({ army })}>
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
            aria-pressed={player.banner === banner}
            disabled={taken === banner}
            style={{ background: BANNERS[banner] }}
            onClick={() => onChange({ banner })}
          />
        ))}
      </div>
      <div className="picker">
        {SIGIL_IDS.map((sigil) => (
          <button key={sigil} type="button" className="sigil" aria-label={`${sigil} sigil`} aria-pressed={player.sigil === sigil} onClick={() => onChange({ sigil })}>
            <Sigil id={sigil} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}
