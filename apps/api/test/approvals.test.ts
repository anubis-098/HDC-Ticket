import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { ApprovalsController } from '../src/it/approvals.controller';
import { operator } from '../src/it/it-accounts.service';

describe('approval permissions', () => {
  const req = { headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' }, socket: {} };
  function setup(approverId = 'manager', status = 'PENDING', changed = 1) {
    const tx = { ticket: { findUnique: vi.fn().mockResolvedValue({ id: 'ticket', approverId, approvalStatus: status, approvalMethod: 'SYSTEM', updatedAt: new Date() }), updateMany: vi.fn().mockResolvedValue({ count: changed }) }, ticketEvent: { create: vi.fn() } };
    const db = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) };
    const auth = { requireUser: vi.fn().mockResolvedValue({ user: { id: 'manager', role: 'MANAGER' } }) };
    return { controller: new ApprovalsController(db as never, auth as never, { send: vi.fn() } as never), tx };
  }
  it('blocks Manager from ticket mutations', () => {
    expect(() => operator({ id: 'manager', role: 'MANAGER', departmentId: null })).toThrow();
  });
  it('rejects another manager’s request', async () => {
    const { controller, tx } = setup('other');
    await expect(controller.decide(req as never, 'ticket', { decision: 'APPROVED', reason: '' })).rejects.toThrow();
    expect(tx.ticket.updateMany).not.toHaveBeenCalled();
  });
  it('records assigned manager decision and audit event atomically', async () => {
    const { controller, tx } = setup();
    await expect(controller.decide(req as never, 'ticket', { decision: 'APPROVED', reason: 'ตรวจแล้ว' })).resolves.toEqual({ ok: true });
    expect(tx.ticket.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { approvalStatus: 'APPROVED', approvedMailNextAt: expect.any(Date) },
    }));
    expect(tx.ticketEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ actorUserId: 'manager', eventType: 'APPROVAL_APPROVED' }) });
  });
  it('rejects repeated and concurrent decisions', async () => {
    await expect(setup('manager', 'APPROVED').controller.decide(req as never, 'ticket', { decision: 'APPROVED', reason: '' })).rejects.toThrow();
    const { controller, tx } = setup('manager', 'PENDING', 0);
    await expect(controller.decide(req as never, 'ticket', { decision: 'APPROVED', reason: '' })).rejects.toThrow();
    expect(tx.ticketEvent.create).not.toHaveBeenCalled();
  });
});
