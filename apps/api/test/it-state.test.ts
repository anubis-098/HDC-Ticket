import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { ItTicketsService } from '../src/it/it-tickets.service';

it('separates assigned work and tied Success rankings by site within department scope', async () => {
  const groupBy = vi.fn(({ where, by }) => {
    if (where.department.businessUnit.site.name !== 'CDC') return [];
    return by[0] === 'status'
      ? [{ status: 'SUCCESS', _count: { _all: 6 } }, { status: 'PENDING', _count: { _all: 1 } }]
      : [
          { assigneeId: 'bob', _count: { _all: 3 } },
          { assigneeId: 'ann', _count: { _all: 3 } },
        ];
  });
  const service = new ItTicketsService({
    ticket: { groupBy },
    itUser: { findMany: vi.fn().mockResolvedValue([
      { id: 'bob', fullName: 'Bob' },
      { id: 'ann', fullName: 'Ann' },
    ]) },
    $transaction: (queries: unknown[]) => Promise.all(queries),
  } as never);
  const [cdc, hdc] = await service.state({ id: 'staff', role: 'DEPARTMENT', departmentId: 'dept' });
  expect(cdc).toMatchObject({
    site: 'CDC', assignedTotal: 7, counts: { NEW_TASK: 0, PENDING: 1, SUCCESS: 6 },
    ranking: [
      { id: 'ann', rank: 1, successCount: 3 },
      { id: 'bob', rank: 1, successCount: 3 },
    ],
  });
  expect(hdc).toMatchObject({ site: 'HDC', assignedTotal: 0, ranking: [] });
  expect(groupBy.mock.calls[0][0].where).toMatchObject({ departmentId: 'dept', assigneeId: { not: null } });
  expect(groupBy.mock.calls[1][0].where.OR).toContainEqual({
    status: 'CLOSED', events: { some: { eventType: 'SUCCESS' } },
  });
});
