import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const enabled = process.env.RUN_IT_INTEGRATION === '1';
const prisma = enabled ? new PrismaClient() : null;
const base = process.env.IT_TEST_BASE ?? 'http://api:3000/api/v1';
const origin = process.env.APP_ORIGINS?.split(',')[0] ?? 'http://localhost:3000';
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const username = `test_${suffix}`;
const password = randomUUID();
let userId: string;
let ticketId: string;
let cookie: string;

function write(path: string, body: unknown, session = cookie) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...(session ? { Cookie: session } : {}) },
    body: JSON.stringify(body),
  });
}

describe.runIf(enabled)('IT workflow with real PostgreSQL', () => {
  beforeAll(async () => {
    const [department, category] = await Promise.all([
      prisma!.department.findFirstOrThrow(),
      prisma!.category.findFirstOrThrow(),
    ]);
    const user = await prisma!.itUser.create({
      data: { username, role: 'ADMIN', fullName: 'Synthetic IT', passwordHash: await argon2.hash(password, { type: argon2.argon2id }) },
    });
    userId = user.id;
    const ticket = await prisma!.ticket.create({
      data: {
        ticketNumber: `CJL-T-${suffix}`,
        idempotencyKey: randomUUID(),
        requestHash: '0'.repeat(64),
        requesterName: 'Synthetic requester',
        requesterPhone: '0000',
        departmentId: department.id,
        categoryId: category.id,
        title: 'Synthetic IT workflow',
        description: 'Integration verification only',
        events: { create: { eventType: 'GUEST_SUBMITTED' } },
      },
    });
    ticketId = ticket.id;
  });

  afterAll(async () => {
    if (!prisma) return;
    if (ticketId) {
      await prisma.ticketEvent.deleteMany({ where: { ticketId } });
      await prisma.ticket.delete({ where: { id: ticketId } });
    }
    if (userId) {
      await prisma.itChatMessage.deleteMany({ where: { userId } });
      await prisma.itSession.deleteMany({ where: { userId } });
      await prisma.itUser.delete({ where: { id: userId } });
    }
    await prisma.$disconnect();
  });

  it('protects staff data and authenticates with an HttpOnly session', async () => {
    expect((await fetch(base + '/it/dashboard')).status).toBe(401);
    expect((await write('/it/auth/login', { username, password: 'wrong' })).status).toBe(401);
    const response = await write('/it/auth/login', { username, password });
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
    expect(response.headers.get('set-cookie')).toContain('SameSite=Strict');
    cookie = response.headers.get('set-cookie')!.split(';')[0];
    expect((await response.json()).user).toMatchObject({ username });
    const dashboard = await fetch(base + '/it/dashboard', { headers: { Cookie: cookie } });
    expect(dashboard.status).toBe(200);
    expect((await dashboard.json()).counts.NEW_TASK).toBeGreaterThanOrEqual(1);
    expect((await fetch(base + '/it/dashboard/trend?period=week')).status).toBe(401);
    expect((await write(`/it/tickets/${ticketId}/claim`, {}, '')).status).toBe(401);
  });

  it('returns dated status trends for 7 and 30 days', async () => {
    for (const [period, length] of [['week', 7], ['month', 30]] as const) {
      const response = await fetch(`${base}/it/dashboard/trend?period=${period}`, { headers: { Cookie: cookie } });
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.period).toBe(period);
      expect(data.points).toHaveLength(length);
      expect(data.points[0]).toMatchObject({ date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), NEW_TASK: expect.any(Number), IN_PROGRESS: expect.any(Number), PENDING: expect.any(Number), SUCCESS: expect.any(Number), CLOSED: expect.any(Number) });
    }
    expect((await fetch(`${base}/it/dashboard/trend?period=year`, { headers: { Cookie: cookie } })).status).toBe(400);
  });

  it('persists shared team chat messages for authenticated staff', async () => {
    expect((await fetch(base + '/it/chat/messages')).status).toBe(401);
    const sent = await write('/it/chat/messages', { message: 'ฝากตรวจเครื่องพิมพ์ชั้น 2 ด้วยครับ' });
    expect(sent.status).toBe(201);
    const message = await sent.json();
    expect(message).toMatchObject({ message: 'ฝากตรวจเครื่องพิมพ์ชั้น 2 ด้วยครับ', user: { id: userId, username } });
    const listed = await fetch(base + '/it/chat/messages', { headers: { Cookie: cookie } });
    expect(listed.status).toBe(200);
    expect((await listed.json()).messages).toEqual(expect.arrayContaining([expect.objectContaining({ id: message.id, message: message.message })]));
    expect((await write('/it/chat/messages', { message: ' ' })).status).toBe(400);
  });

  it('enforces assignment and moves through all five statuses with audit data', async () => {
    expect((await write(`/it/tickets/${ticketId}/transition`, { status: 'IN_PROGRESS' })).status).toBe(409);
    const claimed = await write(`/it/tickets/${ticketId}/claim`, {});
    expect(claimed.status).toBe(200);
    expect(await claimed.json()).toMatchObject({ status: 'IN_PROGRESS', assigneeId: userId });
    expect((await write(`/it/tickets/${ticketId}/transition`, { status: 'PENDING' })).status).toBe(400);
    const pending = await write(`/it/tickets/${ticketId}/transition`, { status: 'PENDING', reason: 'รอ User' });
    expect(pending.status).toBe(200);
    expect(await pending.json()).toMatchObject({ status: 'PENDING', pendingReason: 'รอ User' });
    expect((await write(`/it/tickets/${ticketId}/transition`, { status: 'IN_PROGRESS' })).status).toBe(200);
    expect((await write(`/it/tickets/${ticketId}/transition`, { status: 'SUCCESS' })).status).toBe(400);
    const success = await write(`/it/tickets/${ticketId}/transition`, { status: 'SUCCESS', resolution: 'เปลี่ยนสายสัญญาณ' });
    expect(success.status).toBe(200);
    expect(await success.json()).toMatchObject({ status: 'SUCCESS', resolution: 'เปลี่ยนสายสัญญาณ', resolvedAt: expect.any(String) });
    const closed = await write(`/it/tickets/${ticketId}/transition`, { status: 'CLOSED' });
    expect(closed.status).toBe(200);
    expect(await closed.json()).toMatchObject({ status: 'CLOSED', closedById: userId, closedAt: expect.any(String) });
    expect(await prisma!.ticketEvent.count({ where: { ticketId } })).toBe(6);
    const trend = await fetch(`${base}/it/dashboard/trend?period=week`, { headers: { Cookie: cookie } });
    const latest = (await trend.json()).points.at(-1);
    for (const status of ['NEW_TASK', 'IN_PROGRESS', 'PENDING', 'SUCCESS', 'CLOSED'])
      expect(latest[status]).toBeGreaterThanOrEqual(1);
  });

  it('revokes the session on logout', async () => {
    expect((await write('/it/auth/logout', {})).status).toBe(200);
    expect((await fetch(base + '/it/dashboard', { headers: { Cookie: cookie } })).status).toBe(401);
  });
});
