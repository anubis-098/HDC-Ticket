import 'reflect-metadata';
import argon2 from 'argon2';
import { expect, it, vi } from 'vitest';
import { ItAccountsService } from '../src/it/it-accounts.service';

vi.mock('../src/it/data-center-accounts', async (original) => ({
  ...await original<typeof import('../src/it/data-center-accounts')>(),
  centrallyManaged: () => false,
}));

it('accepts a five-character Ticket password and rejects a four-character password', async () => {
  const update = vi.fn();
  const db = {
    itUser: { findUnique: vi.fn().mockResolvedValue({ id: 'target' }), update },
    itSession: { updateMany: vi.fn() },
    $transaction: vi.fn().mockResolvedValue([]),
  };
  const accounts = new ItAccountsService(db as never, {} as never, {} as never);
  const admin = { id: 'admin', role: 'ADMIN', departmentId: null };
  await expect(accounts.resetPassword(admin, 'target', { password: 'qa04' })).rejects.toThrow('5–128');
  expect(update).not.toHaveBeenCalled();
  await expect(accounts.resetPassword(admin, 'target', { password: 'qa-05' })).resolves.toEqual({ ok: true });
  expect(await argon2.verify(update.mock.calls[0][0].data.passwordHash, 'qa-05')).toBe(true);
});
