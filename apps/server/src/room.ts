import {
  PING, PONG, act, cleanGesture, flagAt, join, restoreRoom, snapshot, tick,
  type ClientMessage, type Color, type Room as RoomState, type ServerMessage,
} from '@chess/core';
import { DurableObject } from 'cloudflare:workers';

export type Env = { ROOMS: DurableObjectNamespace<Room> };

/** A room nobody has used for this long is deleted, so storage does not grow. */
const IDLE_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGE = 1000;
/** A gesture is a sign, not a chat: one every few seconds. */
const GESTURE_MS = 2500;

type Attachment = { color: Color } | null;

const colorOf = (ws: WebSocket) => (ws.deserializeAttachment() as Attachment)?.color;

/** One object per game. It sleeps between messages while the sockets stay open. */
export class Room extends DurableObject<Env> {
  private room: RoomState | null = null;
  private gestured: Partial<Record<Color, number>> = {};

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<RoomState>('room');
      this.room = stored ? restoreRoom(stored) : null;
    });
  }

  async create(room: RoomState) {
    if (this.room) throw new Error('room exists');
    await this.save(room);
  }

  override async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    let message: ClientMessage;
    try {
      if (typeof data !== 'string' || data.length > MAX_MESSAGE) throw new Error('size');
      message = JSON.parse(data);
      if (!message || typeof message !== 'object') throw new Error('shape');
    } catch {
      return this.reject(ws, 'bad-request');
    }
    if (!this.room) return this.reject(ws, 'gone');

    const color = colorOf(ws);
    if (message.type === 'join') {
      if (color || typeof message.token !== 'string' || message.token.length < 16) return this.reject(ws, 'bad-request');
      const joined = join(this.room, message.token, message.player);
      if (!joined) return this.reject(ws, 'full');
      // The same player opening the room again takes over from the old tab.
      for (const old of this.ctx.getWebSockets()) {
        if (old !== ws && colorOf(old) === joined.color) {
          old.serializeAttachment(null);
          this.reject(old, 'replaced');
        }
      }
      ws.serializeAttachment({ color: joined.color } satisfies Attachment);
      await this.save(joined.room);
      return this.broadcast();
    }

    if (!color) return this.reject(ws, 'bad-request');
    if (message.type === 'gesture') {
      const gesture = cleanGesture(message.gesture);
      const now = Date.now();
      if (!gesture || now - (this.gestured[color] ?? 0) < GESTURE_MS) return;
      this.gestured[color] = now;
      for (const other of this.ctx.getWebSockets()) {
        const seat = colorOf(other);
        if (seat && seat !== color) this.post(other, { type: 'gesture', gesture });
      }
      return;
    }
    const next = act(this.room, color, message, Date.now());
    if (next !== this.room) {
      // A rematch swaps the seats, so the sockets swap colours too.
      if (next.round !== this.room.round) {
        for (const socket of this.ctx.getWebSockets()) {
          const was = colorOf(socket);
          if (was) socket.serializeAttachment({ color: was === 'w' ? 'b' : 'w' } satisfies Attachment);
        }
      }
      await this.save(next);
      return this.broadcast();
    }
    // Nothing changed: resend, so a client that guessed wrong gets back in step.
    this.send(ws, color);
  }

  override async webSocketClose(ws: WebSocket) {
    ws.serializeAttachment(null);
    this.broadcast();
  }

  override async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  override async alarm() {
    if (!this.room) return;
    const next = tick(this.room, Date.now());
    if (next !== this.room) {
      await this.save(next);
      return this.broadcast();
    }
    if (this.ctx.getWebSockets().length === 0) {
      this.room = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.schedule();
  }

  private async save(room: RoomState) {
    this.room = room;
    await this.ctx.storage.put('room', room);
    await this.schedule();
  }

  private async schedule() {
    const now = Date.now();
    await this.ctx.storage.setAlarm((this.room && flagAt(this.room, now)) ?? now + IDLE_MS);
  }

  private broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      const color = colorOf(ws);
      if (color) this.send(ws, color);
    }
  }

  private send(ws: WebSocket, you: Color) {
    if (!this.room) return;
    const online = new Set(this.ctx.getWebSockets().map(colorOf));
    const state = snapshot(this.room, { w: online.has('w'), b: online.has('b') }, Date.now());
    this.post(ws, { type: 'state', you, snapshot: state });
  }

  private reject(ws: WebSocket, code: Extract<ServerMessage, { type: 'error' }>['code']) {
    this.post(ws, { type: 'error', code });
    ws.close(1008, code);
  }

  private post(ws: WebSocket, message: ServerMessage) {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket closed while we were answering.
    }
  }
}
