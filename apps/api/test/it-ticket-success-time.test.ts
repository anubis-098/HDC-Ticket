import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { ItTicketsService } from '../src/it/it-tickets.service';

it('keeps the actual Success time after closing and excludes cases closed without Success', async () => {
  const successTime = new Date('2026-11-30T08:20:00Z');
  const closeTime = new Date('2026-11-30T08:35:00Z');
  const findMany = vi.fn().mockResolvedValue([
    { id: 'success', status: 'SUCCESS', resolvedAt: successTime, events: [] },
    { id: 'closed-after-success', status: 'CLOSED', resolvedAt: successTime, events: [{ createdAt: successTime }] },
    { id: 'direct-close', status: 'CLOSED', resolvedAt: closeTime, events: [] },
    { id: 'reopened', status: 'IN_PROGRESS', resolvedAt: null, events: [{ createdAt: successTime }] },
  ]);
  const service = new ItTicketsService({
    ticket: { findMany, count: vi.fn().mockResolvedValue(4) },
    $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
  } as never);

  const result = await service.list('', '', 1, { id: '', role: 'ADMIN', departmentId: null });
  expect(result.items.map((ticket) => ticket.succeededAt)).toEqual([successTime, successTime, null, null]);
  expect(findMany.mock.calls[0][0].include.events.where).toEqual({ eventType: 'SUCCESS' });
});
