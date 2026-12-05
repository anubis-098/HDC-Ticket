import 'reflect-metadata';
import { afterEach, expect, it, vi } from 'vitest';
import { ItTicketMailService } from '../src/mail/it-ticket-mail.service';

afterEach(() => vi.unstubAllEnvs());

it.each([true, false])('records IT reminders only on Graph acceptance (%s)', async (accepted) => {
  vi.stubEnv('IT_NOTIFICATION_EMAIL', 'it@example.com');
  const now = new Date('2026-11-30T08:10:00Z');
  const ticket = { id: 'ticket', ticketNumber: 'CJL-000001', title: 'Printer', updatedAt: now };
  const findMany = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([ticket]);
  const updateMany = vi.fn().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
  const execute = vi.fn().mockResolvedValue(1);
  const send = vi.fn().mockResolvedValue(accepted);
  const findRecipients = vi.fn().mockResolvedValue([
    { email: 'IT@example.com' },
    { email: 'operator@example.com' },
  ]);
  const service = new ItTicketMailService(
    { ticketMailSetting: { findUnique: vi.fn().mockResolvedValue(null) }, ticket: { findMany, updateMany }, itUser: { findMany: findRecipients }, $executeRaw: execute } as never,
    { isConfigured: async () => true, send } as never,
  );
  await service.run(now);
  const cutoff = new Date('2026-11-30T08:00:00Z');
  expect(findMany.mock.calls[2][0].where.AND[0]).toEqual({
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

it('honors configured approval delays and sends directly to the manager independently of IT email', async () => {
  const now = new Date('2026-11-30T08:30:00Z');
  const settings = {
    approvalEnabled: true, approvalMinutes: 15,
    approvedEnabled: false, approvedMinutes: 0,
    unclaimedEnabled: false, unclaimedMinutes: 10,
  };
  const findMany = vi.fn().mockResolvedValue([{ id: 'ticket', updatedAt: now, ticketNumber: 'CJL-02', title: 'Sample', approverEmail: 'manager@example.com' }]);
  const send = vi.fn().mockResolvedValue(true);
  const upsert = vi.fn().mockResolvedValue(settings);
  const service = new ItTicketMailService({
    ticketMailSetting: { findUnique: vi.fn().mockResolvedValue(settings), upsert },
    ticket: { findMany, updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    $executeRaw: vi.fn(),
  } as never, { isConfigured: async () => true, send } as never);
  await expect(service.saveSettings({ ...settings, approvalMinutes: -1 })).rejects.toThrow();
  await expect(service.saveSettings(settings)).resolves.toEqual(settings);
  await service.run(now);
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(findMany.mock.calls[0][0].where.AND[0]).toEqual({
    approvalStatus: 'PENDING', approverEmail: { not: null }, createdAt: { lte: new Date('2026-11-30T08:15:00Z') },
  });
  expect(send).toHaveBeenCalledWith('manager@example.com', expect.stringContaining('CJL-02'), expect.any(String), expect.stringContaining('MANAGER'));
});

it('uses the configured approval and claim deadlines for IT mail', async () => {
  vi.stubEnv('IT_NOTIFICATION_EMAIL', 'it@example.com');
  const now = new Date('2026-11-30T08:30:00Z');
  const findMany = vi.fn().mockResolvedValue([]);
  const service = new ItTicketMailService({
    ticketMailSetting: { findUnique: vi.fn().mockResolvedValue({
      approvalEnabled: false, approvalMinutes: 0,
      approvedEnabled: true, approvedMinutes: 5,
      unclaimedEnabled: true, unclaimedMinutes: 30,
    }) },
    itUser: { findMany: vi.fn().mockResolvedValue([]) },
    ticket: { findMany },
  } as never, { isConfigured: async () => true } as never);
  await service.run(now);
  expect(findMany).toHaveBeenCalledTimes(2);
  expect(findMany.mock.calls[0][0].where.AND[0].events.some.createdAt.lte).toEqual(new Date('2026-11-30T08:25:00Z'));
  expect(findMany.mock.calls[1][0].where.AND[0].OR[0].createdAt.lte).toEqual(new Date('2026-11-30T08:00:00Z'));
});
