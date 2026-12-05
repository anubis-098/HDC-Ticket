import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { ItLiveService } from '../src/it/it-live.service';
import type { M365MailService } from '../src/mail/m365-mail.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { PublicTicketsService } from '../src/public-tickets/public-tickets.service';
import { validateTicketInput } from '../src/public-tickets/ticket-input';
import { SubmissionLimiter } from '../src/public-tickets/submission-limiter';

const body = {
  employeeId: 'th000000',
  siteId: '11111111-1111-4111-8111-111111111111',
  businessUnitId: '11111111-1111-4111-8111-111111111112',
  departmentId: '11111111-1111-4111-8111-111111111113',
  categoryId: '11111111-1111-4111-8111-111111111114',
  requesterName: '  ผู้ทดสอบ  ',
  requesterPhone: '1234',
  title: 'หน้าจอไม่ติด',
  description: 'เปิดเครื่องแล้วหน้าจอไม่แสดงผล',
};

describe('guest input', () => {
  it('sums submitted ticket counts for each visible category and its descendants', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { id: 'root', parentId: null, _count: { tickets: 2 } },
      { id: 'branch', parentId: 'root', _count: { tickets: 0 } },
      { id: 'leaf', parentId: 'branch', _count: { tickets: 7 } },
      { id: 'separate', parentId: null, _count: { tickets: 3 } },
    ]);
    const prisma = { category: { findMany }, itUser: { findMany: vi.fn().mockResolvedValue([]) } };
    const service = new PublicTicketsService(prisma as never, {} as never, {} as never, {} as never);
    expect((await service.categories()).map(({ id, ticketCount }) => [id, ticketCount]))
      .toEqual([['root', 9], ['branch', 7], ['leaf', 7], ['separate', 3]]);
  });

  it('accepts an extension without an email and normalizes text', () => {
    expect(validateTicketInput(body)).toMatchObject({
      employeeId: 'TH000000',
      requesterName: 'ผู้ทดสอบ',
      requesterEmail: '',
      location: '',
      requesterPhone: '1234',
      priority: 'MEDIUM',
    });
    expect(validateTicketInput({ ...body, priority: 'HIGH' }).priority).toBe(
      'HIGH',
    );
    expect(validateTicketInput({ ...body, priority: 'LOW' }).priority).toBe(
      'LOW',
    );
  });
  it('allows a report without a separate short title', () => {
    expect(validateTicketInput({ ...body, title: '' }).title).toBe('');
  });
  it.each([
    { employeeId: '' },
    { employeeId: 'TH00000' },
    { employeeId: 'TH0000000' },
    { employeeId: 'TH00000!' },
    { priority: 'CRITICAL' },
    { status: 'CLOSED' },
    { assigneeId: 'admin' },
    { constructor: 'bad' },
    { website: 'spam' },
    { description: 'x'.repeat(5001) },
    { requesterName: '' },
    { requesterPhone: 'ab' },
    { requesterEmail: 'bad-email' },
    { siteId: ['invalid'] },
  ])('rejects unsafe or invalid input %j', (change) => {
    expect(() => validateTicketInput({ ...body, ...change })).toThrow();
  });
});

describe('shared-office submission limits', () => {
  it('allows normal office traffic, rejects floods, then expires', () => {
    const limiter = new SubmissionLimiter();
    for (let index = 0; index < 120; index++) limiter.consume('office', 0);
    expect(() => limiter.consume('office', 1)).toThrow();
    expect(() => limiter.consume('other-office', 1)).not.toThrow();
    expect(() => limiter.consume('office', 600_001)).not.toThrow();
  });
});

it.each([
  { approvalMethod: '', expectedMethod: 'SYSTEM', expectedStatus: 'PENDING' },
  { approvalMethod: 'EVIDENCE', expectedMethod: 'EVIDENCE', expectedStatus: 'EVIDENCE_PENDING' },
])('routes a report with an attachment to $expectedMethod approval', async ({
  approvalMethod, expectedMethod, expectedStatus,
}) => {
  const manager = { id: 'manager' };
  const create = vi.fn(({ data }: { data: { requestHash: string; ticketNumber: string } }) => ({
    createdAt: new Date(),
    ...data,
  }));
  const tx = {
    department: { findFirst: vi.fn().mockResolvedValue({}) },
    category: { findFirst: vi.fn().mockResolvedValue({ approvalPolicy: 'REQUIRED' }), count: vi.fn().mockResolvedValue(0) },
    itUser: { findMany: vi.fn().mockResolvedValue(approvalMethod ? [] : [manager]) },
    ticketCounter: { upsert: vi.fn().mockResolvedValue({ value: 1 }) },
    employee: { upsert: vi.fn() },
    ticket: { create },
  };
  const findUnique = vi.fn().mockResolvedValue(null);
  const prisma = {
    ticket: { findUnique },
    $transaction: (run: (transaction: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaService;
  const mail = { send: vi.fn() } as unknown as M365MailService;
  const live = new ItLiveService();
  const notify = vi.spyOn(live, 'notify');
  const service = new PublicTicketsService(prisma, new SubmissionLimiter(), mail, live);
  const buffer = Buffer.from('supporting file');
  const draft = { ...body, approverEmail: 'manager@example.com', approvalMethod };
  const requestId = '11111111-1111-4111-8111-111111111115';
  const files = [{ buffer, size: buffer.length, originalname: 'attached.txt' }];

  const receipt = await service.submit(draft, requestId, 'office', files);

  expect(create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      approvalMethod: expectedMethod,
      approvalStatus: expectedStatus,
    }),
  });
  expect(notify).toHaveBeenCalledTimes(1);
  findUnique.mockResolvedValueOnce(create.mock.results[0].value);
  expect(await service.submit(draft, requestId, 'office', files)).toEqual(receipt);
  expect(notify).toHaveBeenCalledTimes(1);
});
