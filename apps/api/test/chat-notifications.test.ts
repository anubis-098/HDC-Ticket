import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { ChatNotificationsService } from '../src/it/chat-notifications.service';

function setup() {
  const db = {
    ticket: {
      count: vi.fn().mockResolvedValue(38),
      findMany: vi.fn().mockResolvedValue([
        { id: 'ticket', createdAt: new Date('2026-10-28T09:00:00Z') },
      ]),
    },
    itChatMessage: {
      count: vi.fn().mockResolvedValue(4),
      findMany: vi
        .fn()
        .mockResolvedValue([
          { id: 'staff', createdAt: new Date('2026-10-28T10:00:00Z') },
        ]),
    },
    ticketGuestMessage: {
      count: vi.fn().mockResolvedValue(2),
      findMany: vi
        .fn()
        .mockResolvedValue([
          { id: 'guest', createdAt: new Date('2026-10-28T11:00:00Z') },
        ]),
    },
  };
  return { db, service: new ChatNotificationsService(db as never) };
}

describe('chat notification summary', () => {
  it('counts unread task messages across all pages, excludes own messages, and includes guest notifications', async () => {
    const { db, service } = setup();
    const result = await service.summary({
      id: 'admin',
      role: 'ADMIN',
      departmentId: null,
    });
    expect(result.unreadCount).toBe(6);
    expect(result.recent.map((m) => m.id)).toEqual(['guest', 'staff']);
    expect(result.recentTickets.map((ticket) => ticket.id)).toEqual(['ticket']);
    expect(result.newTaskCount).toBe(38);
    expect(db.ticket.count).toHaveBeenCalledWith({ where: { status: 'NEW_TASK' } });
    expect(db.itChatMessage.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        userId: { not: 'admin' },
        ticket: { is: {} },
        reads: { none: { userId: 'admin' } },
      }),
    });
    expect(db.itChatMessage.findMany.mock.calls[0][0].where.OR).toContainEqual({
      ticketId: null,
    });
  });
  it('limits department accounts to their tickets and never exposes team or guest notifications', async () => {
    const { db, service } = setup();
    await service.summary({
      id: 'department-user',
      role: 'DEPARTMENT',
      departmentId: 'dep-1',
    });
    expect(db.itChatMessage.findMany.mock.calls[0][0].where.OR).toEqual([
      { ticket: { is: { departmentId: 'dep-1' } } },
    ]);
    expect(db.itChatMessage.count.mock.calls[0][0].where.ticket).toEqual({
      is: { departmentId: 'dep-1' },
    });
    expect(db.ticketGuestMessage.count).not.toHaveBeenCalled();
    expect(db.ticketGuestMessage.findMany).not.toHaveBeenCalled();
    expect(db.ticket.findMany).not.toHaveBeenCalled();
    expect(db.ticket.count).not.toHaveBeenCalled();
  });
});
