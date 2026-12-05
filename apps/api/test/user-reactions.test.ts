import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { UserController } from '../src/it/user.controller';
import { ItTicketsController } from '../src/it/it-tickets.controller';
import { ItTicketsService } from '../src/it/it-tickets.service';

it('scopes reaction writes to the authenticated user and their department', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: 'user', departmentId: 'department' };
  const requireUser = vi.fn().mockResolvedValue({ user });
  const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValue({ id });
  const upsert = vi.fn();
  const deleteMany = vi.fn();
  const controller = new UserController({ requireUser } as never, {} as never, {
    ticket: { findFirst }, ticketReaction: { upsert, deleteMany },
  } as never);
  const origin = process.env.APP_ORIGINS?.split(',')[0].trim() ?? 'http://localhost:5173';
  const request = { headers: { origin, 'content-type': 'application/json' } } as IncomingMessage;
  await expect(controller.react(request, id, { kind: 'OTHER' })).rejects.toThrow();
  await expect(controller.react(request, id, { kind: 'LIKE' })).rejects.toThrow();
  expect(upsert).not.toHaveBeenCalled();
  await expect(controller.react(request, id, { kind: 'LOVE', userId: 'other' })).resolves.toEqual({ kind: 'LOVE' });
  expect(requireUser).toHaveBeenCalledWith(request, true);
  expect(findFirst).toHaveBeenCalledWith({ where: { id, departmentId: user.departmentId }, select: { id: true } });
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { ticketId: id, userId: user.id, kind: 'LOVE' } }));
  await controller.react(request, id, { kind: null });
  expect(deleteMany).toHaveBeenCalledWith({ where: { ticketId: id, userId: user.id } });
});

it('lets IT operators react using their staff session and blocks read-only accounts', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: 'staff', role: 'SUPPORT', departmentId: null };
  const requireUser = vi.fn().mockResolvedValue({ user });
  const room = vi.fn();
  const upsert = vi.fn();
  const tickets = new ItTicketsService({ ticketReaction: { upsert } } as never);
  const controller = new ItTicketsController({ requireUser } as never, tickets, { room } as never, {} as never);
  const origin = process.env.APP_ORIGINS?.split(',')[0].trim() ?? 'http://localhost:5173';
  const request = { headers: { origin, 'content-type': 'application/json' } } as IncomingMessage;
  await expect(controller.react(request, id, { kind: 'WOW' })).resolves.toEqual({ kind: 'WOW' });
  expect(room).toHaveBeenCalledWith(user, id);
  expect(upsert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ create: { ticketId: id, userId: user.id, kind: 'WOW' } }));
  requireUser.mockResolvedValue({ user: { ...user, role: 'MANAGER' } });
  await expect(controller.react(request, id, { kind: 'WOW' })).rejects.toThrow();
  expect(upsert).toHaveBeenCalledTimes(1);
});
