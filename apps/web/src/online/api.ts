import type { CreateRoom } from '@chess/core';

/** False on hosts that only serve files (such as GitHub Pages), where there is no game server. */
export const ONLINE = import.meta.env.VITE_ONLINE !== 'off';

const TOKEN_KEY = 'warboard.token';
const ROOM_KEY = 'warboard.room';

/** This browser's secret, which gets it the same seat again after a reload. */
export function token(): string {
  let value = localStorage.getItem(TOKEN_KEY);
  if (!value) {
    // getRandomValues works on plain http too, unlike randomUUID.
    value = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(TOKEN_KEY, value);
  }
  return value;
}

export const roomInUrl = () => new URLSearchParams(location.search).get('room');
export const inviteLink = (code: string) => `${location.origin}${location.pathname}?room=${code}`;
export const hasJoined = (code: string) => localStorage.getItem(ROOM_KEY) === code;
export const rememberRoom = (code: string) => localStorage.setItem(ROOM_KEY, code);
export const leaveRoom = () => location.assign(location.pathname);

export async function createRoom(options: CreateRoom): Promise<string> {
  const response = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  if (!response.ok) throw new Error(`Server answered ${response.status}`);
  return ((await response.json()) as { code: string }).code;
}
