import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { TrackingController } from '../src/it/tracking.controller';

it('counts total, completed and remaining tickets for the selected department', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const groupBy = vi.fn().mockResolvedValue([
    { status: 'NEW_TASK', _count: { _all: 2 } },
    { status: 'IN_PROGRESS', _count: { _all: 2 } },
    { status: 'PENDING', _count: { _all: 1 } },
    { status: 'SUCCESS', _count: { _all: 4 } },
    { status: 'CLOSED', _count: { _all: 3 } },
  ]);
  const db = {
    department: {
      findFirst: vi.fn().mockResolvedValue({
        id, name: 'Inventory',
        businessUnit: { name: 'Fresh Food', isActive: true, site: { name: 'CDC', isActive: true } },
      }),
    },
    ticket: { groupBy },
  };
  const controller = new TrackingController(db as never, {} as never, {} as never, {} as never, {} as never);
  await expect(controller.summary(id)).resolves.toEqual({
    department: { id, name: 'Inventory', unit: 'Fresh Food', site: 'CDC' },
    total: 12, completed: 7, remaining: 5,
  });
  expect(groupBy).toHaveBeenCalledExactlyOnceWith({
    by: ['status'], where: { departmentId: id }, _count: { _all: true },
  });
});
