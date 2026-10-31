import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const enabled = process.env.RUN_GUEST_INTEGRATION === '1';
const base = process.env.TEST_API_BASE ?? 'http://127.0.0.1:3000/api/v1';
const origin =
  process.env.APP_ORIGINS?.split(',')[0] ?? 'http://localhost:3000';
const keys: string[] = [];
const prisma = enabled ? new PrismaClient() : null;
let draft: Record<string, string>;
let wrongSite: string;
const employeeId = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
let ownsEmployee = false;

function key() {
  const value = randomUUID();
  keys.push(value);
  return value;
}
async function options(path: string): Promise<{ id: string; name: string }[]> {
  const response = await fetch(base + path);
  expect(response.status).toBe(200);
  return response.json();
}
function submit(body: unknown, idempotencyKey: string, from = origin) {
  return fetch(base + '/public/tickets', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
      Origin: from,
    },
    body: JSON.stringify(body),
  });
}

describe.runIf(enabled)('guest API with real PostgreSQL', () => {
  beforeAll(async () => {
    await prisma!.employee.create({
      data: { employeeId, name: 'Synthetic', phone: '0000' },
    });
    ownsEmployee = true;
    const sites = await options('/public/sites');
    expect(sites.map((site) => site.name)).toEqual(['CDC', 'HDC']);
    const units = await options('/public/business-units?siteId=' + sites[0].id);
    expect(units).toHaveLength(3);
    expect(Object.keys(units[0]).sort()).toEqual(['id', 'name']);
    const departments = await options(
      '/public/departments?businessUnitId=' + units[0].id,
    );
    expect(departments).toHaveLength(11);
    const categories = await options('/public/categories');
    const leaf = categories.find(
      (category) =>
        !categories.some(
          (child) => (child as { parentId?: string }).parentId === category.id,
        ),
    );
    expect(leaf).toBeDefined();
    draft = {
      employeeId,
      siteId: sites[0].id,
      businessUnitId: units[0].id,
      departmentId: departments[0].id,
      categoryId: leaf!.id,
      requesterName: 'Automated verification',
      requesterPhone: '0000',
      requesterEmail: '',
      title: 'Automated test only',
      description: 'Synthetic verification record',
      priority: 'HIGH',
      location: '',
      website: '',
    };
    wrongSite = sites[1].id;
  });
  afterAll(async () => {
    if (!prisma) return;
    await prisma.ticketAttachment.deleteMany({ where: { ticket: { idempotencyKey: { in: keys } } } });
    await prisma.ticketEvent.deleteMany({
      where: { ticket: { idempotencyKey: { in: keys } } },
    });
    await prisma.ticket.deleteMany({ where: { idempotencyKey: { in: keys } } });
    if (ownsEmployee) await prisma.employee.delete({ where: { employeeId } });
    await prisma.$disconnect();
  });
  it('stores a multipart report with an attachment and derives its title from the topic', async () => {
    const id = key();
    const form = new FormData();
    form.append('draft', JSON.stringify({ ...draft, title: '' }));
    for (let i = 0; i < 6; i++) form.append('files', new Blob(['sample evidence'], { type: 'text/plain' }), 'evidence.txt');
    const response = await fetch(base + '/public/tickets-with-files', { method: 'POST', headers: { Origin: origin, 'Idempotency-Key': id }, body: form });
    expect(response.status).toBe(201);
    const stored = await prisma!.ticket.findUnique({ where: { idempotencyKey: id }, include: { category: true, attachments: true } });
    expect(stored?.title).toBe(stored?.category.name);
    expect(stored?.attachments).toHaveLength(6);
    expect(stored?.attachments[0]).toMatchObject({ fileName: 'evidence.txt', size: 15 });
  });
  it('stores exactly one ticket and event for concurrent retries', async () => {
    const id = key();
    const responses = await Promise.all(
      Array.from({ length: 4 }, () => submit(draft, id)),
    );
    expect(responses.map((response) => response.status)).toEqual([
      201, 201, 201, 201,
    ]);
    const receipts = await Promise.all(
      responses.map((response) => response.json()),
    );
    expect(new Set(receipts.map((receipt) => receipt.ticketNumber)).size).toBe(
      1,
    );
    expect(Object.keys(receipts[0]).sort()).toEqual([
      'createdAt',
      'ticketNumber',
    ]);
    const stored = await prisma!.ticket.findMany({
      where: { idempotencyKey: id },
      include: { events: true },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      status: 'NEW_TASK',
      priority: 'HIGH',
      requesterEmail: null,
    });
    expect(stored[0].events).toHaveLength(1);
    expect((await submit({ ...draft, title: 'Changed' }, id)).status).toBe(409);
  });
  it('allocates unique numbers for concurrent requests', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => submit(draft, key())),
    );
    for (const response of responses) expect(response.status).toBe(201);
    const receipts = await Promise.all(
      responses.map((response) => response.json()),
    );
    const numbers = receipts.map((receipt) => {
      expect(receipt.ticketNumber).toMatch(/^CJL-\d{6,9}$/);
      return Number(receipt.ticketNumber.slice(4));
    }).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 5 }, (_, index) => numbers[0] + index));
    expect(new Set(receipts.map((receipt) => receipt.ticketNumber)).size).toBe(
      5,
    );
  });
  it('rejects mismatched organization, privileged fields and foreign origins', async () => {
    expect((await submit({ ...draft, siteId: wrongSite }, key())).status).toBe(
      400,
    );
    expect((await submit({ ...draft, status: 'CLOSED' }, key())).status).toBe(
      400,
    );
    expect(
      (await submit(draft, key(), 'https://untrusted.example')).status,
    ).toBe(403);
    expect((await fetch(base + '/public/tickets')).status).toBe(404);
    expect((await fetch(base + '/tickets')).status).toBe(404);
  });
  it('looks up contact details only through an exact no-store POST', async () => {
    await submit(draft, key());
    const response = await fetch(base + '/public/contacts/lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ employeeId: employeeId.toLowerCase() }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      contact: {
        employeeId,
        name: draft.requesterName,
        phone: draft.requesterPhone,
        email: null,
      },
    });
    expect(await prisma!.employee.count({ where: { employeeId } })).toBe(1);
    expect((await fetch(base + '/public/contacts/lookup')).status).toBe(404);
  });
});
