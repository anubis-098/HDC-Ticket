import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { ItTicketsService } from '../src/it/it-tickets.service';

it('returns a full Bangkok calendar month, including zero days, within department scope', async () => {
  const query = vi.fn().mockResolvedValue([{ date: '2024-02-29', count: 7 }]);
  const departmentId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const service = new ItTicketsService({ $queryRaw: query } as never);
  const result = await service.ticketHeatmap('2024-02', { id: 'user', role: 'DEPARTMENT', departmentId });
  expect(result.days).toHaveLength(29);
  expect(result.days[0]).toEqual({ date: '2024-02-01', count: 0 });
  expect(result.days.at(-1)).toEqual({ date: '2024-02-29', count: 7 });
  expect(query.mock.calls[0].slice(1)).toEqual([
    new Date('2024-01-31T17:00:00Z'), new Date('2024-02-29T17:00:00Z'), departmentId, departmentId,
  ]);
  await expect(service.ticketHeatmap('2024-13', { id: 'admin', role: 'ADMIN', departmentId: null }))
    .rejects.toThrow(BadRequestException);
});
