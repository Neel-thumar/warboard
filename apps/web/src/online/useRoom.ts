import {
  PING, PONG, type ClientMessage, type Color, type Gesture, type Match, type Player, type ServerMessage, type Snapshot,
} from '@chess/core';
import { useEffect, useRef, useState } from 'react';
import { token } from './api';

export type RoomError = Extract<ServerMessage, { type: 'error' }>['code'];
export type Net = {
  code: string;
  you: Color;
  state: Snapshot;
  /** False while reconnecting. */
  live: boolean;
  send: (message: ClientMessage) => void;
  /** Show our own action at once; the server's next state replaces it. */
  predict: (match: Match) => void;
  /** Silent signs from the other player. Returns a function that stops listening. */
  onGesture: (listen: (gesture: Gesture) => void) => () => void;
};

const PING_MS = 20_000;
const sameMoves = (a: Match, b: Match) => JSON.stringify(a.game.moves) === JSON.stringify(b.game.moves);

// Keeping the old game object when the moves are unchanged avoids recomputing the history.
function adopt(previous: Match | undefined, snapshot: Snapshot): Match {
  const match = snapshot.match;
  return {
    ...match,
    game: previous && sameMoves(previous, match) ? previous.game : match.game,
    // Clock times are stamped by the server, whose clock may differ from ours.
    clock: match.clock && { ...match.clock, since: match.clock.since + (Date.now() - snapshot.now) },
  };
}

export function useRoom(code: string, player: Player) {
  const [data, setData] = useState<{ you: Color; state: Snapshot } | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<RoomError | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const listeners = useRef(new Set<(gesture: Gesture) => void>());

  useEffect(() => {
    let stopped = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout>;
    let ping: ReturnType<typeof setInterval>;
    let heard = Date.now();

    function connect() {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/rooms/${code}/ws`);
      socket.current = ws;
      ws.onopen = () => {
        heard = Date.now();
        ws.send(JSON.stringify({ type: 'join', token: token(), player } satisfies ClientMessage));
        ping = setInterval(() => {
          // A silent connection is dead even if the browser has not noticed.
          if (Date.now() - heard > PING_MS * 2.5) return ws.close();
          ws.send(PING);
        }, PING_MS);
      };
      ws.onmessage = (event) => {
        heard = Date.now();
        if (event.data === PONG) return;
        const message = JSON.parse(event.data) as ServerMessage;
        if (message.type === 'error') {
          stopped = true;
          return setError(message.code);
        }
        if (message.type === 'gesture') return listeners.current.forEach((f) => f(message.gesture));
        attempt = 0;
        setLive(true);
        setData((old) => ({
          you: message.you,
          state: { ...message.snapshot, match: adopt(old?.state.round === message.snapshot.round ? old.state.match : undefined, message.snapshot) },
        }));
      };
      ws.onclose = () => {
        clearInterval(ping);
        setLive(false);
        if (stopped) return;
        retry = setTimeout(connect, Math.min(10_000, 500 * 2 ** attempt++));
      };
    }
    connect();

    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket.current?.close();
    };
    // The player's look is fixed once the room is joined.
  }, [code]);

  const net: Net | null = data && {
    code,
    ...data,
    live,
    send: (message) => {
      if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message));
    },
    onGesture: (listen) => {
      listeners.current.add(listen);
      return () => void listeners.current.delete(listen);
    },
    predict: (match) => setData((old) => old && { ...old, state: { ...old.state, match } }),
  };
  return { net, error };
}
