import type { IncomingMessage } from 'node:http';
import { UnauthorizedException } from '@nestjs/common';
import { expect, it, vi } from 'vitest';
import { centralAccounts, type CentralAccount } from '../src/it/data-center-accounts';
import { ItAuthService } from '../src/it/it-auth.service';

vi.mock('../src/it/data-center-accounts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/it/data-center-accounts')>(),
  centrallyManaged: () => true,
  centralAccounts: vi.fn(),
}));

it('uses the Data Center password and invalidates the previous Ticket session after a central edit', async () => {
  let account: CentralAccount = {
    id: 'b550581e-b372-49b7-b956-8453e492578a', username: 'central-user', fullName: 'Central user',
    role: 'SUPPORT', revision: 1, email: 'user@example.com', departmentId: null, employeeId: null, isActive: true,
  };
  let password = 'original-test-password';
  vi.mocked(centralAccounts).mockImplementation(async (endpoint, body) => {
    if (endpoint === '/login' && (body?.username !== account.username || body.password !== password))
      throw new UnauthorizedException();
    return account as never;
  });
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date; revokedAt: null }>();
  const upsert = vi.fn(async () => account);
  const db = {
    $transaction: async (run: (tx: unknown) => unknown) => run(db),
    $executeRaw: vi.fn(),
    itUser: { upsert, findMany: async () => [], update: vi.fn() },
    itSession: {
      create: async ({ data }: { data: { userId: string; expiresAt: Date } }) => {
        const session = { ...data, id: String(sessions.size + 1), revokedAt: null };
        sessions.set(session.id, session);
        return session;
      },
      update: async ({ where, data }: { where: { id: string }; data: { tokenHash: string } }) => {
        sessions.set(data.tokenHash, sessions.get(where.id)!);
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) => {
        const session = sessions.get(where.tokenHash);
        return session ? { ...session, user: account } : null;
      },
    },
  };
  const auth = new ItAuthService(db as never);
  const request = (token: string) => ({ headers: { cookie: 'cjl_it_session=' + token } }) as IncomingMessage;
  const original = await auth.login({ username: account.username, password }, 'test');
  expect(original.user.id).toBe(account.id);
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { id: account.id } }));
  await expect(auth.requireUser(request(original.token))).resolves.toMatchObject({ user: { fullName: 'Central user' } });

  const oldPassword = password;
  password = 'replacement-test-password';
  account = { ...account, fullName: 'Edited name', revision: 2 };
  await expect(auth.requireUser(request(original.token))).rejects.toBeInstanceOf(UnauthorizedException);
  await expect(auth.login({ username: account.username, password: oldPassword }, 'test')).rejects.toBeInstanceOf(UnauthorizedException);
  const updated = await auth.login({ username: account.username, password }, 'test');
  expect(updated.user).toMatchObject({ id: original.user.id, fullName: 'Edited name' });
  await expect(auth.login({ username: account.username, password }, 'test', true)).rejects.toBeInstanceOf(UnauthorizedException);
  account = { ...account, role: 'DEPARTMENT', revision: 3 };
  const userLogin = await auth.login({ username: account.username, password }, 'test', true);
  const claims = JSON.parse(Buffer.from(userLogin.token.split('.')[1], 'base64url').toString());
  expect(claims.exp - claims.iat).toBe(7 * 24 * 60 * 60);
  expect(auth.cookie(userLogin.token, true)).toContain('Max-Age=604800');
  await expect(auth.requireUser(request(userLogin.token))).rejects.toBeInstanceOf(UnauthorizedException);
  const userRequest = { headers: { cookie: 'cjl_user_session=' + userLogin.token } } as IncomingMessage;
  await expect(auth.requireUser(userRequest, true)).resolves.toMatchObject({ user: { role: 'DEPARTMENT' } });

  account = { ...account, role: 'ADMIN', revision: 4 };
  const adminLogin = await auth.login({ username: account.username, password }, 'test', true);
  const adminRequest = { headers: { cookie: 'cjl_user_session=' + adminLogin.token } } as IncomingMessage;
  await expect(auth.requireUser(adminRequest, true)).resolves.toMatchObject({ user: { role: 'ADMIN' } });
  await expect(auth.requireUser(request(adminLogin.token))).rejects.toBeInstanceOf(UnauthorizedException);
});
