import { expect, it, vi } from 'vitest';
import { centralAccounts } from '../src/it/data-center-accounts';
import { ItAccountsService } from '../src/it/it-accounts.service';

vi.mock('../src/it/data-center-accounts', async (original) => ({
  ...await original<typeof import('../src/it/data-center-accounts')>(),
  centrallyManaged: () => true,
  centralAccounts: vi.fn(),
}));

it('creates a central account with the authenticated administrator as actor', async () => {
  vi.mocked(centralAccounts).mockClear();
  const account = { id: 'central', username: 'new.user', fullName: 'New User', role: 'SUPPORT', email: 'it@example.com', isActive: true };
  vi.mocked(centralAccounts).mockResolvedValue(account);
  const service = new ItAccountsService({} as never, {} as never, {} as never);
  const admin = { id: 'admin', role: 'ADMIN', departmentId: null };
  const data = { ...account, password: 'a-test-password', actorId: 'forged-actor' };
  await expect(service.create({ ...admin, role: 'SUPPORT' }, data)).rejects.toThrow();
  await expect(service.create(admin, data)).resolves.toMatchObject({ id: account.id, username: account.username });
  expect(centralAccounts).toHaveBeenCalledExactlyOnceWith('', expect.objectContaining({
    actorId: admin.id, username: account.username, isActive: true, departmentId: null,
  }));
});

it('lets an administrator save a Ticket-only preference for an eligible central account', async () => {
  const account = { id: 'central', role: 'SUPPORT', email: 'it@example.com', isActive: true };
  vi.mocked(centralAccounts).mockResolvedValue([account]);
  const updateMany = vi.fn().mockResolvedValue({ count: 1 });
  const syncCentralAccount = vi.fn().mockResolvedValue(account);
  const service = new ItAccountsService({ itUser: { updateMany } } as never, {} as never, { syncCentralAccount } as never);
  const admin = { id: 'admin', role: 'ADMIN', departmentId: null };
  await expect(service.setEmailNotifications({ ...admin, role: 'MANAGER' }, account.id, { enabled: true })).rejects.toThrow();
  await expect(service.setEmailNotifications(admin, account.id, { enabled: true })).resolves.toEqual({ emailNotifications: true });
  expect(syncCentralAccount).toHaveBeenCalledWith(account);
  expect(updateMany).toHaveBeenCalledExactlyOnceWith({ where: { id: account.id }, data: { emailNotifications: true } });
  vi.mocked(centralAccounts).mockResolvedValue([{ ...account, email: null }]);
  await expect(service.setEmailNotifications(admin, account.id, { enabled: true })).rejects.toThrow();
  await expect(service.setEmailNotifications(admin, account.id, { enabled: false })).resolves.toEqual({ emailNotifications: false });
});
