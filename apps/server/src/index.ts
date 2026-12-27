import { ROOM_CODE, cleanTimeControl, cleanWorld, newRoom, type CreateRoom } from '@chess/core';
import { Room, type Env } from './room';

export { Room };

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const roomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => ALPHABET[n % ALPHABET.length]).join('');

const json = (body: unknown, status = 200) => Response.json(body, { status });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // Other websites must not be able to create rooms or play from a visitor's browser.
    const origin = request.headers.get('Origin');
    if (origin && new URL(origin).host !== url.host) return json({ error: 'forbidden' }, 403);

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = (await request.json().catch(() => null)) as Partial<CreateRoom> | null;
      if (!body) return json({ error: 'bad request' }, 400);
      const code = roomCode();
      const color = body.color === 'w' || body.color === 'b' ? body.color : 'random';
      await env.ROOMS.getByName(code).create(newRoom({ timeControl: cleanTimeControl(body.timeControl), color, world: cleanWorld(body.world) }));
      return json({ code });
    }

    const code = url.pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)?.[1];
    if (code && ROOM_CODE.test(code)) {
      if (request.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426);
      return env.ROOMS.getByName(code).fetch(request);
    }
    return json({ error: 'not found' }, 404);
  },
};
