import { expect, it, vi } from 'vitest';
import { ItTicketsService } from '../src/it/it-tickets.service';

it('exports every matching batch within the account scope and escapes spreadsheet cells', async () => {
  const departmentId = '11111111-1111-4111-8111-111111111111';
  const createdAt = new Date('2026-12-05T00:00:00.000Z');
  const ticket = {
    id: 'first', ticketNumber: 'CJL-0001', title: '="ข้อความ, ทดสอบ"', description: 'บรรทัดแรก\nบรรทัดสอง',
    status: 'PENDING', approvalStatus: 'NOT_REQUIRED', createdAt,
    department: { name: 'IT', businessUnit: { name: 'Operations', site: { name: 'HDC' } } },
    category: { name: 'Printer' }, requesterName: 'Tester', assignee: null,
  };
  const findMany = vi.fn()
    .mockResolvedValueOnce(Array.from({ length: 250 }, (_, id) => ({ ...ticket, id: String(id) })))
    .mockResolvedValueOnce([{ ...ticket, id: 'last', ticketNumber: 'CJL-0251' }]);
  const service = new ItTicketsService({ ticket: { findMany } } as never);
  const rows = await service.exportCsv('PENDING', 'ทดสอบ', { id: 'user', role: 'DEPARTMENT', departmentId }, {});
  const result = [];
  for await (const row of rows) result.push(row);
  expect(result).toHaveLength(252);
  expect(result[0]).toMatch(/^\uFEFF"Ticket"/u);
  expect(result[1]).toContain(`"'=""ข้อความ, ทดสอบ"""`);
  expect(result[1]).toContain('"บรรทัดแรก\nบรรทัดสอง"');
  expect(result.at(-1)).toContain('CJL-0251');
  expect(findMany.mock.calls[0][0].where).toMatchObject({ departmentId, status: 'PENDING' });
  expect(findMany.mock.calls[1][0].where.AND[1]).toEqual({
    OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: '249' } }],
  });
});
