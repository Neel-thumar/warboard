import { cleanPlayer, cleanWorld } from '@chess/core';
import { useEffect, useState } from 'react';
import { Game } from '../play/Game';
import type { Session } from '../play/session';
import type { SavedState } from '../state/useSaved';
import { useWorld } from '../worlds/useWorld';
import { hasJoined, leaveRoom, rememberRoom } from './api';
import { useRoom, type Net, type RoomError } from './useRoom';

const ERRORS: Record<RoomError, string> = {
  full: 'Two players already sit at this table.',
  gone: 'This table is no longer there. Unused ones are cleared after a day.',
  replaced: 'This game was opened in another tab.',
  'bad-request': 'The server did not understand this page. Try reloading.',
};

export function OnlineGame({ code, state }: { code: string; state: SavedState }) {
  const [name, setName] = useState(state.saved.wish.names.w);
  const [joined, setJoined] = useState(() => hasJoined(code));
  if (joined) return <Connected code={code} name={name} state={state} />;
  return (
    <main className="post">
      <form
        className="letter"
        onSubmit={(e) => {
          e.preventDefault();
          state.update({ wish: { ...state.saved.wish, names: { ...state.saved.wish.names, w: cleanPlayer({ name }).name } } });
          rememberRoom(code);
          setJoined(true);
        }}
      >
        <h1>Come and sit down</h1>
        <p>There is a chessboard on the table, and the chair across from me is still empty. Bring nothing. I have kept your side warm.</p>
        <p>We play by the usual rules. The pieces take them personally.</p>
        <label>I will come. My name is <input value={name} maxLength={28} placeholder="nobody’s business" autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></label>
        <div className="actions">
          <button type="button" className="action" onClick={leaveRoom}>Not now</button>
          <button type="submit" className="action primary">Sit down</button>
        </div>
        <svg className="wax" viewBox="0 0 60 60" aria-hidden="true">
          <path d="M31 3c9-1 13 5 18 9 6 5 8 11 7 19-1 9-3 15-10 20-6 5-12 7-20 6-9-1-15-5-19-12C3 38 2 31 5 23 8 13 13 9 20 6c4-2 7-3 11-3z" />
          <path className="cut" d="M18 18h24v24H18zM18 18h12v12H18zM30 30h12v12H30z" />
        </svg>
      </form>
    </main>
  );
}

function Connected({ code, name, state }: { code: string; name: string; state: SavedState }) {
  const { net, error } = useRoom(code, { name });
  if (error || !net) {
    return (
      <main className="lobby">
        <h1>{error ? 'You cannot sit here' : 'Finding the table…'}</h1>
        {error && <p role="status">{ERRORS[error]}</p>}
        <div className="actions">
          {error === 'replaced' && <button type="button" className="action" onClick={() => location.reload()}>Play here</button>}
          <button type="button" className="action primary" onClick={leaveRoom}>Back</button>
        </div>
      </main>
    );
  }
  // A new round starts the screen afresh.
  return <Table key={`${net.state.round}${net.you}`} net={net} state={state} />;
}

function Table({ net, state }: { net: Net; state: SavedState }) {
  const mod = useWorld(cleanWorld(net.state.world));
  const [flipped, setFlipped] = useState(net.you === 'b');
  const [fresh] = useState(net.state.match.game.moves.length === 0);
  useEffect(() => {
    if (mod.module) document.documentElement.classList.add(mod.module.skin);
    return () => { if (mod.module) document.documentElement.classList.remove(mod.module.skin); };
  }, [mod.module]);
  if (!mod.module) return <main className="lobby"><h1>{mod.failed ? 'This world could not be fetched' : 'Setting the table…'}</h1>{mod.failed && <button type="button" className="action primary" onClick={mod.retry}>Try again</button>}</main>;
  const session: Session = {
    key: `${net.code}${net.state.round}`,
    match: net.state.match,
    world: net.state.world,
    mode: { kind: 'duo' },
    flipped,
    names: { w: net.state.players.w?.name.trim() ?? '', b: net.state.players.b?.name.trim() ?? '' },
    fresh,
  };
  return (
    <Game
      session={session}
      mod={mod.module}
      net={net}
      settings={state.saved.settings}
      onSettings={state.settings}
      onMatch={() => {}}
      onFlip={setFlipped}
      onFound={state.found}
      onAgain={() => {}}
      onLeave={leaveRoom}
    />
  );
}
