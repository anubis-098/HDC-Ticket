import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { TrackingController } from '../src/it/tracking.controller';

const departmentId = '11111111-1111-4111-8111-111111111111';
const ticketId = '22222222-2222-4222-8222-222222222222';
const staffId = '33333333-3333-4333-8333-333333333333';

it('uses the session display name for signed-in tracking messages', async () => {
  const requestId = '44444444-4444-4444-8444-444444444444';
  const saved = { id: 'message', ticketId, requestId, senderId: staffId, senderName: 'Account User', message: 'Hello', attachmentId: null, createdAt: new Date() };
  const createMany = vi.fn().mockResolvedValue({ count: 1 });
  const requireUser = vi.fn().mockResolvedValue({ user: { id: staffId, fullName: saved.senderName } });
  const db = {
    department: { findFirst: vi.fn().mockResolvedValue({ businessUnit: { isActive: true, site: { isActive: true } } }) },
    ticket: { findFirst: vi.fn().mockResolvedValue({ id: ticketId }) },
    ticketGuestMessage: { createMany, findUniqueOrThrow: vi.fn().mockResolvedValue(saved) },
  };
  const live = { chat: vi.fn() };
  const controller = new TrackingController(db as never, {} as never, live as never, { consume: vi.fn() } as never, { requireUser } as never);
  const origin = (process.env.APP_ORIGINS ?? 'http://localhost:5173').split(',')[0].trim();
  const request = { headers: { origin, 'content-type': 'application/json' }, socket: {} } as IncomingMessage;

  await expect(controller.sendAsUser(departmentId, ticketId, request, { requestId, senderName: 'Different Name', message: 'Hello' }))
    .resolves.toMatchObject({ id: saved.id });
  expect(requireUser).toHaveBeenCalledWith(request, true);
  expect(createMany).toHaveBeenCalledWith(expect.objectContaining({ data: [expect.objectContaining({ senderId: staffId, senderName: 'Account User' })] }));
  expect(live.chat).toHaveBeenCalledWith(ticketId, 'guest:message');
});

describe('public chat staff profiles', () => {
  it('returns only display profile fields for active IT authors', async () => {
    const user = {
      id: staffId,
      fullName: 'IT Support',
      role: 'SUPPORT',
      avatarId: 'avatar',
      isActive: true,
      presence: 'ONLINE',
      lastSeenAt: new Date(),
      email: 'private@example.test',
      username: 'internal',
      passwordHash: 'private',
    };
    const db = {
      department: {
        findFirst: vi
          .fn()
          .mockResolvedValue({
            id: departmentId,
            name: 'Department',
            isActive: true,
            businessUnit: {
              isActive: true,
              name: 'BU',
              site: { isActive: true, name: 'Site' },
            },
          }),
      },
      ticket: { findFirst: vi.fn().mockResolvedValue({ id: ticketId }) },
      itChatMessage: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'm1',
            user,
            message: 'Hello',
            createdAt: new Date(),
            image: null,
          },
          {
            id: 'm2',
            user: { ...user, role: 'DEPARTMENT' },
            message: 'Department',
            createdAt: new Date(),
            image: null,
          },
          {
            id: 'm3',
            user: { ...user, isActive: false },
            message: 'Former staff',
            createdAt: new Date(),
            image: null,
          },
        ]),
      },
      ticketGuestMessage: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const controller = new TrackingController(
      db as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const result = await controller.messages(departmentId, ticketId);
    expect(result.messages.find((m) => m.id === 'm1')).toMatchObject({
      staff: {
        id: staffId,
        fullName: 'IT Support',
        role: 'SUPPORT',
        avatarId: 'avatar',
        presence: 'ONLINE',
      },
    });
    const json = JSON.stringify(result);
    expect(json).not.toContain('private');
    expect(json).not.toContain('username');
    expect(result.messages.find((m) => m.id === 'm2')).toMatchObject({
      staff: null,
    });
    expect(result.messages.find((m) => m.id === 'm3')).toMatchObject({
      staff: null,
    });
  });
});
