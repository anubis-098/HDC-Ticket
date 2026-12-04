import 'reflect-metadata';
import { ConflictException, BadRequestException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { ItTicketsService } from '../src/it/it-tickets.service';

const id = '11111111-1111-4111-8111-111111111111';

it.each([
  ['SUCCESS', 'IN_PROGRESS'],
  ['SUCCESS', 'PENDING'],
  ['PENDING', 'CLOSED'],
])('rejects changing %s to %s', async (current, status) => {
  const updateMany = vi.fn();
  const service = new ItTicketsService({
    $transaction: (run: (tx: unknown) => unknown) => run({
      ticket: { findUnique: vi.fn().mockResolvedValue({ status: current, approvalStatus: 'APPROVED' }), updateMany },
    }),
  } as never);
  await expect(service.transition(id, 'actor', { status, reason: 'รออะไหล่', resolution: 'แก้ไขแล้ว' }))
    .rejects.toThrow(ConflictException);
  expect(updateMany).not.toHaveBeenCalled();
});

it('requires a reason before moving work to Pending', async () => {
  const service = new ItTicketsService({} as never);
  await expect(service.transition(id, 'actor', { status: 'PENDING', reason: '  ' }))
    .rejects.toThrow(BadRequestException);
});
