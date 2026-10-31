import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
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
