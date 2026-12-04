import 'reflect-metadata';
import { afterEach, expect, it, vi } from 'vitest';
import { ItTicketMailService } from '../src/mail/it-ticket-mail.service';

afterEach(() => vi.unstubAllEnvs());

it.each([true, false])('records IT reminders only on Graph acceptance (%s)', async (accepted) => {
  vi.stubEnv('IT_NOTIFICATION_EMAIL', 'it@example.com');
  const now = new Date('2026-11-30T08:10:00Z');
  const ticket = { id: 'ticket', ticketNumber: 'CJL-000001', title: 'Printer', updatedAt: now };
  const findMany = vi.fn().mockResolvedValue([ticket]);
  const updateMany = vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
  const execute = vi.fn().mockResolvedValue(1);
  const send = vi.fn().mockResolvedValue(accepted);
  const findRecipients = vi.fn().mockResolvedValue([
    { email: 'IT@example.com' },
    { email: 'operator@example.com' },
  ]);
  const service = new ItTicketMailService(
    { ticket: { findMany, updateMany }, itUser: { findMany: findRecipients }, $executeRaw: execute } as never,
    { isConfigured: async () => true, send } as never,
  );
  await service.run(now);
  const cutoff = new Date('2026-11-30T08:00:00Z');
  expect(findMany.mock.calls[1][0].where.AND[0]).toEqual({
    status: 'NEW_TASK',
    assigneeId: null,
    OR: [
      { approvalStatus: 'NOT_REQUIRED', createdAt: { lte: cutoff } },
      { approvalStatus: 'APPROVED', events: { some: { eventType: 'APPROVAL_APPROVED', createdAt: { lte: cutoff } } } },
    ],
  });
  expect(findRecipients).toHaveBeenCalledWith(expect.objectContaining({
    where: { isActive: true, role: { in: ['ADMIN', 'SUPPORT'] }, emailNotifications: true, email: { not: null } },
  }));
  expect(send).toHaveBeenCalledExactlyOnceWith(
    ['it@example.com', 'operator@example.com'], expect.stringContaining('CJL-000001'), expect.stringContaining('Printer'),
    expect.stringContaining('IT SUPPORT'),
  );
  expect(execute).toHaveBeenCalledTimes(accepted ? 1 : 0);
});
