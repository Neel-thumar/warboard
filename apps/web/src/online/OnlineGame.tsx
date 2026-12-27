import { BANNERS, type Player } from '@chess/core';
import { useState } from 'react';
import { App } from '../App';
import { ArmyDefs, Backdrop } from '../art';
import { PlayerPicker } from '../panels/PlayerPicker';
import { load, save } from '../state/storage';
import { hasJoined, leaveRoom, rememberRoom } from './api';
import { useRoom, type RoomError } from './useRoom';

const ERRORS: Record<RoomError, string> = {
  full: 'This game already has two players.',
  gone: 'This game no longer exists. Unused games are deleted after a day.',
  replaced: 'This game was opened in another tab.',
  'bad-request': 'The server did not understand this page. Try reloading.',
};

export function OnlineGame({ code }: { code: string }) {
  const [saved] = useState(load);
  const [player, setPlayer] = useState<Player>(saved.settings.players.w);
  const [joined, setJoined] = useState(() => hasJoined(code));

  function join() {
    save({ ...saved, settings: { ...saved.settings, players: { ...saved.settings.players, w: player } } });
    rememberRoom(code);
    setJoined(true);
  }

  if (joined) return <Connected code={code} player={player} />;
  return (
    <Lobby title="You are invited to battle" colors={{ w: BANNERS[player.banner], b: BANNERS[player.banner] }}>
      <PlayerPicker color="w" label="You" player={player} onChange={(patch) => setPlayer({ ...player, ...patch })} />
      <div className="actions">
        <button type="button" onClick={leaveRoom}>Not now</button>
        <button type="button" className="primary" onClick={join}>Join battle</button>
      </div>
    </Lobby>
  );
}

function Connected({ code, player }: { code: string; player: Player }) {
  const { net, error } = useRoom(code, player);
  const colors = { w: BANNERS[player.banner], b: BANNERS[player.banner] };

  if (error || !net) {
    return (
      <Lobby title={error ? 'Cannot join' : 'Connecting…'} colors={colors}>
        <p role="status">{error ? ERRORS[error] : 'Reaching the battlefield.'}</p>
        <div className="actions">
          {error === 'replaced' && (
            <button type="button" onClick={() => location.reload()}>Play here</button>
          )}
          <button type="button" className="primary" onClick={leaveRoom}>Back</button>
        </div>
      </Lobby>
    );
  }
  // A new round (rematch) starts the screen afresh.
  return <App key={`${net.state.round}${net.you}`} net={net} />;
}

function Lobby({ title, colors, children }: { title: string; colors: { w: string; b: string }; children: React.ReactNode }) {
  return (
    <>
      <ArmyDefs colors={colors} />
      <Backdrop theme="dawn" stage={0} />
      <div className="lobby">
        <h2>{title}</h2>
        {children}
      </div>
    </>
  );
}
