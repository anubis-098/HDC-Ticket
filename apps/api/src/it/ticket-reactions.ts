import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { input } from './it-accounts.service';

const kinds = ['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'THANKS'];

export function readReactionKind(body: unknown) {
  const { kind } = input(body);
  if (kind !== null && (typeof kind !== 'string' || !kinds.includes(kind)))
    throw new BadRequestException('Reaction ไม่ถูกต้อง');
  return kind;
}

export async function saveTicketReaction(db: PrismaService, ticketId: string, userId: string, kind: string | null) {
  const key = { ticketId, userId };
  if (kind === null) await db.ticketReaction.deleteMany({ where: key });
  else await db.ticketReaction.upsert({ where: { ticketId_userId: key }, create: { ...key, kind }, update: { kind } });
  return { kind };
}
