import 'reflect-metadata';
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { ItLiveService } from '../src/it/it-live.service';

describe('IT live stream', () => {
  it('delivers room messages only to the right room and broadcasts presence', () => {
    const live = new ItLiveService();
    const team = Object.assign(new EventEmitter(), { write: vi.fn(), destroyed: false });
    const task = Object.assign(new EventEmitter(), { write: vi.fn(), destroyed: false });
    live.subscribe('a', 'team', team as never);
    live.subscribe('b', 'task-1', task as never);
    live.chat('team', 'a', ['b']);
    expect(team.write).toHaveBeenCalledWith(expect.stringContaining('"mentions":["b"]'));
    expect(task.write).not.toHaveBeenCalledWith(expect.stringContaining('event: chat'));
    live.presence();
    expect(task.write).toHaveBeenCalledWith(expect.stringContaining('event: presence'));
    team.emit('close');
    task.emit('close');
  });
});

it('sends content-free global notifications and expires guest presence', () => {
  const live = new ItLiveService();
  const global = Object.assign(new EventEmitter(), { write: vi.fn(), destroyed: false });
  const guest = Object.assign(new EventEmitter(), { write: vi.fn(), destroyed: false });
  live.subscribe('admin', '@notifications', global as never);
  live.subscribe('guest', '@tracking:private-room', guest as never);
  live.chat('other-room', 'sender');
  live.chat('private-room', 'sender', [], 'read');
  expect(guest.write).toHaveBeenCalledTimes(1);
  live.chat('private-room', 'sender', ['private-mention']);
  expect(guest.write).toHaveBeenLastCalledWith('event: chat\ndata: {}\n\n');
  expect(global.write).toHaveBeenCalledWith('event: notification\ndata: {}\n\n');
  expect(global.write).not.toHaveBeenCalledWith(expect.stringContaining('private-room'));
  const now = vi.spyOn(Date, 'now').mockReturnValue(100000);
  live.guestHeartbeat('ticket', 'browser');
  expect(live.guestCount('ticket')).toBe(1);
  expect(live.guestCount('other')).toBe(0);
  now.mockReturnValue(176000);
  expect(live.guestCount('ticket')).toBe(0);
  now.mockRestore();
  global.emit('close');
  guest.emit('close');
});
