import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
const enabled = process.env.RUN_IT_INTEGRATION === '1';
const db = enabled ? new PrismaClient() : null;
const base = process.env.IT_TEST_BASE ?? 'http://api:3000/api/v1';
const origin =
  process.env.APP_ORIGINS?.split(',')[0] ?? 'http://localhost:3000';
const suffix = randomUUID().slice(0, 8);
const password = randomUUID();
const users: string[] = [];
const tickets: string[] = [];
const cookies: string[] = [];
let departmentId: string;
let imageId: string;
function get(path: string, role = 0) {
  return fetch(base + '/it' + path, { headers: { Cookie: cookies[role] } });
}
function post(path: string, body: unknown, role = 0) {
  return fetch(base + '/it' + path, {
    method: 'POST',
    headers: {
      Cookie: cookies[role] ?? '',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}
async function upload(bytes: Uint8Array, role = 0) {
  const form = new FormData();
  form.append(
    'image',
    new Blob([bytes as BlobPart], { type: 'image/png' }),
    'test.png',
  );
  return fetch(base + '/it/images', {
    method: 'POST',
    headers: { Cookie: cookies[role], Origin: origin },
    body: form,
  });
}
async function uploadChat(bytes: Uint8Array, role = 0) {
  const form = new FormData();
  form.append('file', new Blob([bytes as BlobPart]), 'notes.txt');
  return fetch(base + '/it/chat/attachments', {
    method: 'POST', headers: { Cookie: cookies[role], Origin: origin }, body: form,
  });
}
describe.runIf(enabled)('Accounts, scoped access, presence and images', () => {
  beforeAll(async () => {
    const deps = await db!.department.findMany({ take: 2 });
    departmentId = deps[0].id;
    const category = await db!.category.findFirstOrThrow();
    const hash = await argon2.hash(password);
    for (const [i, role] of (
      ['ADMIN', 'SUPPORT', 'DEPARTMENT'] as const
    ).entries()) {
      const username = `roles_${suffix}_${i}`;
      const u = await db!.itUser.create({
        data: {
          username,
          fullName: username,
          passwordHash: hash,
          role,
          departmentId,
        },
      });
      users.push(u.id);
      const login = await post('/auth/login', { username, password });
      expect(login.status).toBe(200);
      cookies.push(login.headers.get('set-cookie')!.split(';')[0]);
    }
    for (const d of deps) {
      const t = await db!.ticket.create({
        data: {
          ticketNumber: `CJL-QA-${suffix}-${tickets.length}`,
          idempotencyKey: randomUUID(),
          requestHash: '0'.repeat(64),
          requesterName: 'Synthetic',
          requesterPhone: '0000',
          departmentId: d.id,
          categoryId: category.id,
          title: 'Role verification',
          description: 'Synthetic data',
          events: { create: { eventType: 'GUEST_SUBMITTED' } },
        },
      });
      tickets.push(t.id);
    }
  });
  afterAll(async () => {
    if (!db) return;
    await db.itChatRead.deleteMany({ where: { userId: { in: users } } });
    await db.itChatMessage.deleteMany({ where: { userId: { in: users } } });
    await db.ticketEvent.deleteMany({ where: { ticketId: { in: tickets } } });
    await db.ticket.deleteMany({ where: { id: { in: tickets } } });
    await db.itUser.updateMany({
      where: { id: { in: users } },
      data: { avatarId: null },
    });
    await db.itImage.deleteMany({ where: { ownerId: { in: users } } });
    await db.itSession.deleteMany({ where: { userId: { in: users } } });
    await db.itUser.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });
  it('restricts Department list, detail, dashboard, trend and rooms', async () => {
    expect((await get(`/tickets/${tickets[0]}`, 2)).status).toBe(200);
    expect((await get(`/tickets/${tickets[1]}`, 2)).status).toBe(404);
    const list = await (
      await get(`/tickets?search=CJL-QA-${suffix}`, 2)
    ).json();
    expect(list.items.map((t: { id: string }) => t.id)).toEqual([tickets[0]]);
    const dashboard = await (await get('/dashboard', 2)).json();
    expect(
      dashboard.recent.every(
        (t: { departmentId: string }) => t.departmentId === departmentId,
      ),
    ).toBe(true);
    expect((await get('/dashboard/trend?period=week', 2)).status).toBe(200);
    expect((await get('/chat/messages', 2)).status).toBe(403);
    expect((await get(`/chat/messages?ticketId=${tickets[1]}`, 2)).status).toBe(
      404,
    );
    expect((await post(`/tickets/${tickets[0]}/claim`, {}, 2)).status).toBe(
      403,
    );
    expect(
      (
        await post(
          '/chat/messages',
          { ticketId: tickets[1], message: 'blocked' },
          2,
        )
      ).status,
    ).toBe(404);
  });
  it('links signed-in tracking messages and reactions to the correct account', async () => {
    const headers = { Origin: origin, 'Content-Type': 'application/json' };
    const login = await fetch(`${base}/user/auth/login`, {
      method: 'POST', headers, body: JSON.stringify({ username: `roles_${suffix}_2`, password }),
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const requestId = randomUUID();
    const send = await fetch(`${base}/user/tracking/${departmentId}/tickets/${tickets[0]}/messages`, {
      method: 'POST', headers: { ...headers, Cookie: cookie }, body: JSON.stringify({ requestId, message: 'Signed-in verification' }),
    });
    expect(send.status).toBe(201);
    const { id } = await send.json();
    const react = await fetch(`${base}/user/tickets/${tickets[0]}/reaction`, {
      method: 'PUT', headers: { ...headers, Cookie: cookie }, body: JSON.stringify({ kind: 'LIKE' }),
    });
    expect(react.status).toBe(200);
    const detail = await get(`/tickets/${tickets[0]}`).then((r) => r.json());
    expect(detail.reactions).toContainEqual(expect.objectContaining({ kind: 'LIKE', user: expect.objectContaining({ id: users[2] }) }));
    const conversation = await fetch(`${base}/tracking/${departmentId}/tickets/${tickets[0]}/messages`).then((r) => r.json());
    expect(conversation.messages).toContainEqual(expect.objectContaining({ id, sender: expect.objectContaining({ id: users[2] }) }));
    await db!.ticketGuestMessage.delete({ where: { id } });
  });

  it('provides department tracking and two-way guest chat without exposing internal data', async () => {
    const root = `${base}/tracking/${departmentId}`;
    const list = await fetch(`${root}/tickets?search=CJL-QA-${suffix}`).then((r) => r.json());
    expect(list.items.map((item: { id: string }) => item.id)).toEqual([tickets[0]]);
    expect(list.items[0]).not.toHaveProperty('requestHash');
    expect(list.items[0]).not.toHaveProperty('requesterPhone');
    const detail = await fetch(`${root}/tickets/${tickets[0]}`).then((r) => r.json());
    expect(detail.description).toBe('Synthetic data');
    expect(detail).not.toHaveProperty('employeeId');
    expect(detail).not.toHaveProperty('requesterEmail');
    expect(detail).not.toHaveProperty('events');
    expect((await fetch(`${root}/tickets/${tickets[1]}`)).status).toBe(404);
    expect((await fetch(`${root}/tickets/${tickets[1]}/messages`)).status).toBe(404);
    const body = { senderName: 'Guest verification', message: 'ติดตามงานจากแผนก', requestId: randomUUID() };
    const send = (id = tickets[0], data = body, requestOrigin = origin) => fetch(`${root}/tickets/${id}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin }, body: JSON.stringify(data),
    });
    expect((await send(tickets[1])).status).toBe(404);
    expect((await send(tickets[0], body, 'https://foreign.invalid')).status).toBe(403);
    const responses = await Promise.all([send(), send()]);
    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    expect(await db!.ticketGuestMessage.count({ where: { requestId: body.requestId } })).toBe(1);
    expect((await send(tickets[0], { ...body, message: 'changed' })).status).toBe(409);
    const staffView = await get(`/chat/messages?ticketId=${tickets[0]}`).then((r) => r.json());
    expect(staffView.messages).toEqual(expect.arrayContaining([expect.objectContaining({ isGuest: true, message: body.message })]));
    const unreadCount = async (role = 0) => {
      const result = await get(`/tickets?search=CJL-QA-${suffix}`, role).then((r) => r.json());
      return result.items.find((item: { id: string }) => item.id === tickets[0]).unreadMessageCount;
    };
    const guest = await db!.ticketGuestMessage.findUniqueOrThrow({ where: { requestId: body.requestId } });
    expect(await unreadCount()).toBe(1);
    expect(await unreadCount(1)).toBe(1);
    // Reading another room must not mark this message read.
    expect((await post('/chat/read', { ticketId: tickets[1], ids: [guest.id] })).status).toBe(201);
    expect(await unreadCount()).toBe(1);
    expect((await post('/chat/read', { ticketId: tickets[0], ids: [guest.id] })).status).toBe(201);
    expect(await unreadCount()).toBe(0);
    expect(await unreadCount(1)).toBe(1);
    // A later message must appear even after this IT account read the first.
    expect((await send(tickets[0], { ...body, requestId: randomUUID(), message: 'เพิ่มเติม' })).status).toBe(201);
    expect(await unreadCount()).toBe(1);
    const beforeReply = await fetch(`${root}/tickets?search=CJL-QA-${suffix}`).then((r) => r.json());
    expect(beforeReply.items[0].hasNewMessage).toBe(false);
    expect((await post('/chat/messages', { ticketId: tickets[0], message: 'IT response for guest' })).status).toBe(201);
    const afterReply = await fetch(`${root}/tickets?search=CJL-QA-${suffix}`).then((r) => r.json());
    expect(afterReply.items[0].hasNewMessage).toBe(true);
    const conversation = await fetch(`${root}/tickets/${tickets[0]}/messages`).then((r) => r.json());
    expect(conversation.messages).toEqual(expect.arrayContaining([
      expect.objectContaining({ senderName: body.senderName, message: body.message, isStaff: false }),
      expect.objectContaining({ message: 'IT response for guest', isStaff: true }),
    ]));
    const attachment = await db!.ticketAttachment.create({ data: { ticketId: tickets[0], fileName: 'tracking.txt', mime: 'text/plain', size: 4, data: Buffer.from('test') } });
    expect((await fetch(`${root}/tickets/${tickets[0]}/files/${attachment.id}`)).status).toBe(200);
    expect((await fetch(`${root}/tickets/${tickets[1]}/files/${attachment.id}`)).status).toBe(404);
  });
  it('enforces Super Admin restrictions but permits normal task work', async () => {
    expect((await get('/accounts', 1)).status).toBe(403);
    expect(
      (
        await post(
          `/accounts/${users[0]}/password`,
          { password: randomUUID() },
          1,
        )
      ).status,
    ).toBe(403);
    expect((await post(`/tickets/${tickets[0]}/delete`, {}, 1)).status).toBe(
      403,
    );
    expect((await post(`/tickets/${tickets[0]}/claim`, {}, 1)).status).toBe(
      200,
    );
    expect(
      (
        await post(
          `/tickets/${tickets[0]}/transition`,
          { status: 'SUCCESS', resolution: 'Test complete' },
          1,
        )
      ).status,
    ).toBe(200);
    expect(
      (await post(`/tickets/${tickets[0]}/transition`, { status: 'CLOSED' }, 1))
        .status,
    ).toBe(403);
    expect(
      (await post(`/tickets/${tickets[0]}/transition`, { status: 'CLOSED' }, 0))
        .status,
    ).toBe(200);
  });
  it('assigns owners and applies direct status choices with required details and role checks', async () => {
    const path = `/tickets/${tickets[1]}`;
    expect((await post(`${path}/assign`, { assigneeId: users[1] }, 2)).status).toBe(403);
    expect((await post(`${path}/assign`, { assigneeId: users[2] })).status).toBe(400);
    const assigned = await post(`${path}/assign`, { assigneeId: users[1] });
    expect(assigned.status).toBe(200);
    expect((await assigned.json()).status).toBe('NEW_TASK');
    expect((await post(`${path}/transition`, { status: 'PENDING' })).status).toBe(400);
    expect((await post(`${path}/transition`, { status: 'PENDING', reason: 'Waiting for parts', assigneeId: users[0] }, 1)).status).toBe(200);
    const pending = await get(path).then((r) => r.json());
    expect(pending.assignee.id).toBe(users[0]);
    expect(pending.events.some((event: { eventType: string }) => event.eventType === 'ASSIGNED')).toBe(true);
    expect((await post(`${path}/transition`, { status: 'SUCCESS', resolution: 'Replaced cable' }, 1)).status).toBe(200);
    const succeeded = await get(path).then((r) => r.json());
    expect((await post(`${path}/transition`, { status: 'IN_PROGRESS' }, 1)).status).toBe(409);
    expect((await post(`${path}/transition`, { status: 'CLOSED', resolution: 'Verified connection' }, 1)).status).toBe(403);
    const closed = await post(`${path}/transition`, { status: 'CLOSED' });
    expect(closed.status).toBe(200);
    const result = await closed.json();
    expect(result.closedBy.id).toBe(users[0]);
    expect(succeeded.resolvedAt).toBeTruthy();
    expect(result.resolvedAt).toBe(succeeded.resolvedAt);
    expect(result.resolution).toBe('Replaced cable');
    expect(result.closedAt).toBeTruthy();
    expect((await post(`${path}/assign`, { assigneeId: users[1] })).status).toBe(409);
  });
  it('creates accounts, validates fields and prevents privilege escalation', async () => {
    const employeeId = `QA${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
    const body = {
      employeeId,
      fullName: 'Synthetic created',
      departmentId,
      role: 'DEPARTMENT',
      password,
    };
    expect((await post('/accounts', { ...body, role: 'ADMIN' }, 1)).status).toBe(403);
    const supportResponse = await post('/accounts', { ...body, employeeId: `QB${employeeId.slice(2)}` }, 1);
    expect(supportResponse.status).toBe(201);
    const supportCreated = await supportResponse.json();
    users.push(supportCreated.id);
    expect(supportCreated.role).toBe('DEPARTMENT');
    const response = await post('/accounts', body);
    expect(response.status).toBe(201);
    const created = await response.json();
    users.push(created.id);
    expect(created.email).toBeNull();
    expect(created.passwordHash).toBeUndefined();
    expect((await post('/accounts', body)).status).toBe(409);
    expect(
      (await post('/accounts', { ...body, employeeId: 'BAD' })).status,
    ).toBe(400);
    expect(
      (
        await post(`/accounts/${users[0]}`, {
          ...body,
          fullName: 'Admin',
          role: 'DEPARTMENT',
        })
      ).status,
    ).toBe(400);
    expect((await post('/profile', { role: 'ADMIN' }, 2)).status).toBe(201);
    expect((await (await get('/auth/me', 2)).json()).user.role).toBe(
      'DEPARTMENT',
    );
    expect(
      (await post(`/accounts/${created.id}`, { ...body, role: 'SUPPORT' }))
        .status,
    ).toBe(201);
    expect(
      (
        await post(`/accounts/${created.id}/password`, {
          password: randomUUID(),
        })
      ).status,
    ).toBe(201);
  });
  it('stores explicit presence and profile without exposing hashes', async () => {
    const updated = await post(
      '/profile',
      { presence: 'AWAY', fullName: 'Updated Synthetic' },
      1,
    );
    expect((await updated.json()).user).toMatchObject({
      presence: 'AWAY',
      fullName: 'Updated Synthetic',
    });
    const directory = await (await get('/directory')).json();
    expect(
      directory.find((u: { id: string }) => u.id === users[1]).presence,
    ).toBe('AWAY');
    expect(directory[0].passwordHash).toBeUndefined();
    expect((await post('/profile', { presence: 'INVALID' }, 1)).status).toBe(
      400,
    );
  });
  it('validates upload size/type and protects images by room', async () => {
    expect((await upload(new Uint8Array([1, 2, 3]))).status).toBe(400);
    expect((await upload(new Uint8Array(8 * 1024 * 1024 + 1))).status).toBe(
      413,
    );
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRuoAAAAASUVORK5CYII=',
      'base64',
    );
    const uploaded = await upload(png);
    expect(uploaded.status).toBe(201);
    imageId = (await uploaded.json()).id;
    expect((await get(`/images/${imageId}`, 1)).status).toBe(404);
    const sent = await post('/chat/messages', {
      ticketId: tickets[1],
      imageId,
      message: '',
    });
    expect(sent.status).toBe(201);
    expect((await get(`/images/${imageId}`, 2)).status).toBe(404);
    const image = await get(`/images/${imageId}`, 1);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect((await post('/profile', { avatarId: imageId }, 1)).status).toBe(400);
  });
  it('stores a non-image chat attachment and restricts it to the task room', async () => {
    const uploaded = await uploadChat(new TextEncoder().encode('hello team'));
    expect(uploaded.status).toBe(201);
    const attachment = await uploaded.json();
    expect(attachment).toMatchObject({ mime: 'application/octet-stream', fileName: 'notes.txt' });
    expect((await get(`/images/${attachment.id}`, 1)).status).toBe(404);
    expect((await post('/chat/messages', { ticketId: tickets[1], imageId: attachment.id, message: '@roles status' })).status).toBe(201);
    expect((await get(`/images/${attachment.id}`, 2)).status).toBe(404);
    const downloaded = await get(`/images/${attachment.id}`, 1);
    expect(downloaded.status).toBe(200);
    expect(downloaded.headers.get('content-disposition')).toContain('attachment;');
    expect(await downloaded.text()).toBe('hello team');
  });
  it('persists per-message receipts and restricts read marks to the selected room', async () => {
    const sent = await post('/chat/messages', {
      message: 'Read receipt test',
      ticketId: tickets[0],
    });
    const message = await sent.json();
    expect(
      (await post('/chat/read', { ticketId: tickets[0], ids: [message.id] }, 2))
        .status,
    ).toBe(201);
    const room = await (
      await get(`/chat/messages?ticketId=${tickets[0]}`)
    ).json();
    expect(
      room.messages.find((m: { id: string }) => m.id === message.id).reads,
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ userId: users[2] })]),
    );
    expect(
      (await post('/chat/read', { ticketId: tickets[1], ids: [message.id] }, 2))
        .status,
    ).toBe(404);
  });
  it('streams new team messages without polling', async () => {
    const controller = new AbortController();
    try {
      const stream = await fetch(base + '/it/chat/events', { headers: { Cookie: cookies[0] }, signal: controller.signal });
      expect(stream.status).toBe(200);
      expect(stream.headers.get('content-type')).toContain('text/event-stream');
      const reader = stream.body!.getReader();
      expect(new TextDecoder().decode((await reader.read()).value)).toContain('event: ready');
      expect((await post('/chat/messages', { message: `Live ${suffix} @${users[1]}` })).status).toBe(201);
      const update = new TextDecoder().decode((await reader.read()).value);
      expect(update).toContain('event: chat');
      expect(update).toContain('"kind":"message"');
    } finally { controller.abort(); }
  });
});
