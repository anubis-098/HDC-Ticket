import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { scope, type Actor } from './it-accounts.service';

@Injectable()
export class ChatNotificationsService {
  constructor(private readonly db: PrismaService) {}

  async summary(user: Actor) {
    const ticketWhere = scope(user);
    const incoming: Prisma.ItChatMessageWhereInput = {
      userId: { not: user.id },
      OR: [
        { ticket: { is: ticketWhere } },
        ...(user.role !== 'DEPARTMENT' ? [{ ticketId: null }] : []),
      ],
    };
    const guestWhere = { ticket: ticketWhere };
    const [accountCount, guestCount, accounts, guests] = await Promise.all([
      this.db.itChatMessage.count({
        where: {
          ...incoming,
          ticket: { is: ticketWhere },
          reads: { none: { userId: user.id } },
        },
      }),
      user.role !== 'DEPARTMENT'
        ? this.db.ticketGuestMessage.count({
            where: { ...guestWhere, reads: { none: { userId: user.id } } },
          })
        : Promise.resolve(0),
      this.db.itChatMessage.findMany({
        where: incoming,
        select: { id: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
      }),
      user.role !== 'DEPARTMENT'
        ? this.db.ticketGuestMessage.findMany({
            where: guestWhere,
            select: { id: true, createdAt: true },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 20,
          })
        : Promise.resolve([]),
    ]);
    return {
      unreadCount: accountCount + guestCount,
      recent: [...accounts, ...guests]
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .slice(0, 20),
    };
  }
}
