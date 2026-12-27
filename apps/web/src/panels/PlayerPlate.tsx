import { BANNERS, pieceValue, type ArmyId, type Color, type PieceSymbol } from '@chess/core';
import { Piece, Sigil } from '../art';
import type { Player } from '../state/storage';

export function formatTime(ms: number): string {
  if (ms < 20_000) return (Math.ceil(ms / 100) / 10).toFixed(1);
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

type Props = {
  color: Color;
  name: string;
  player: Player;
  active: boolean;
  checked: boolean;
  time: number | null;
  /** Enemy pieces this player has taken. */
  taken: PieceSymbol[];
  takenArmy: ArmyId;
  lead: number;
  announcement: { text: string; key: number } | null;
  turned: boolean;
};

export function PlayerPlate({ color, name, player, active, checked, time, taken, takenArmy, lead, announcement, turned }: Props) {
  const sorted = [...taken].sort((a, b) => pieceValue(b) - pieceValue(a));
  const enemy = color === 'w' ? 'b' : 'w';
  return (
    <div className={`plate ${active ? 'active' : ''} ${turned ? 'turned' : ''}`}>
      <div className="flag" style={{ background: BANNERS[player.banner] }}>
        <Sigil id={player.sigil} />
      </div>
      <div className="who">
        {announcement ? (
          <div className="announce" key={announcement.key}>
            {announcement.text}
          </div>
        ) : (
          <div className="name">
            {name}
            {active && <span className={checked ? 'turn danger' : 'turn'}>{checked ? 'in check' : 'to move'}</span>}
          </div>
        )}
        <div className="tray" aria-label={`${sorted.length} pieces taken`}>
          {sorted.map((type, i) => (
            <span key={i} className="fallen">
              <Piece army={takenArmy} type={type} color={enemy} />
            </span>
          ))}
          {lead > 0 && <span className="lead">+{lead}</span>}
        </div>
      </div>
      {time !== null && <div className={`time ${time < 20_000 ? 'low' : ''}`}>{formatTime(time)}</div>}
    </div>
  );
}
