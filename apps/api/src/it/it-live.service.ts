import { Injectable } from '@nestjs/common';
import type { ServerResponse } from 'node:http';

type LiveClient = { userId: string; room: string; response: ServerResponse };

@Injectable()
export class ItLiveService {
  private readonly guests = new Map<string, { room: string; expiresAt: number }>();

  guestHeartbeat(room: string, clientId: string) {
    for (const [key, entry] of this.guests) if (entry.expiresAt <= Date.now()) this.guests.delete(key);
    const key = room + ':' + clientId;
    if (this.guests.has(key) || this.guests.size < 10000)
      this.guests.set(key, { room, expiresAt: Date.now() + 75000 });
  }

  guestCount(room: string) {
    return [...this.guests.values()].filter((entry) => entry.room === room && entry.expiresAt > Date.now()).length;
  }

  private readonly clients = new Set<LiveClient>();

  subscribe(userId: string, room: string, response: ServerResponse) {
    const client = { userId, room, response };
    this.clients.add(client);
    response.write('event: ready\ndata: {}\n\n');
    const heartbeat = setInterval(() => {
      if (!response.destroyed) response.write(': heartbeat\n\n');
    }, 25_000);
    response.on('close', () => {
      clearInterval(heartbeat);
      this.clients.delete(client);
    });
  }

  chat(
    room: string,
    senderId: string,
    mentions: string[] = [],
    kind: 'message' | 'read' = 'message',
  ) {
    this.emit(
      'chat',
      { room, senderId, mentions, kind },
      (client) => client.room === room,
    );
    if (kind === 'message')
      this.emit('chat', {}, (client) => client.room === `@tracking:${room}`);
    this.notify();
  }

  notify() {
    this.emit('notification', {}, (client) => client.room === '@notifications');
  }

  presence() {
    this.emit('presence', {}, () => true);
  }

  private emit(
    name: string,
    payload: object,
    matches: (client: LiveClient) => boolean,
  ) {
    const event = `event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients)
      if (matches(client) && !client.response.destroyed)
        client.response.write(event);
  }
}
