import { centralAccounts, centrallyManaged, type CentralAccount } from '../it/data-center-accounts';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { M365MailService } from './m365-mail.service';
import { helpdeskEmail } from './helpdesk-email';

const minute = 60_000;
const ticketMail = {
  approved: {
    nextAt: 'approvedMailNextAt',
    sentAt: 'approvedMailSentAt',
    nextColumn: Prisma.sql`"approved_mail_next_at"`,
    sentColumn: Prisma.sql`"approved_mail_sent_at"`,
  },
  unclaimed: {
    nextAt: 'unclaimedMailNextAt',
    sentAt: 'unclaimedMailSentAt',
    nextColumn: Prisma.sql`"unclaimed_mail_next_at"`,
    sentColumn: Prisma.sql`"unclaimed_mail_sent_at"`,
  },
} as const;

@Injectable()
export class ItTicketMailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ItTicketMailService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;

  constructor(private readonly db: PrismaService, private readonly mail: M365MailService) {}

  onModuleInit() {
    void this.run();
    this.timer = setInterval(() => void this.run(), minute);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async recipients() {
    const central = centrallyManaged() ? await centralAccounts<CentralAccount[]>() : null;
    const current = central && new Map(central.filter(a => a.isActive && ['ADMIN', 'SUPPORT'].includes(a.role)).map(a => [a.id, a.email]));
    const accounts = await this.db.itUser.findMany({
      where: {
        emailNotifications: true,
        ...(current ? { id: { in: [...current.keys()] } } : {
          isActive: true, role: { in: ['ADMIN', 'SUPPORT'] }, email: { not: null },
        }),
      },
      select: { id: true, email: true },
    });
    const addresses = [process.env.IT_NOTIFICATION_EMAIL, ...accounts.map(({ id, email }) => current ? current.get(id) : email)]
      .map((email) => email?.trim().toLowerCase() ?? '')
      .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    return [...new Set(addresses)];
  }

  async run(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      if (!await this.mail.isConfigured()) return;
      const to = await this.recipients();
      if (!to.length) return;
      const cutoff = new Date(now.getTime() - 10 * minute);
      await this.sendDue('approved', to, now, {
        approvalStatus: 'APPROVED',
        approvedMailNextAt: { lte: now },
      });
      await this.sendDue('unclaimed', to, now, {
        status: 'NEW_TASK',
        assigneeId: null,
        OR: [
          { approvalStatus: 'NOT_REQUIRED', createdAt: { lte: cutoff } },
          { approvalStatus: 'APPROVED', events: { some: { eventType: 'APPROVAL_APPROVED', createdAt: { lte: cutoff } } } },
        ],
      });
    } catch (error) {
      this.logger.error('IT ticket email scan failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.running = false;
    }
  }

  private async sendDue(kind: keyof typeof ticketMail, to: string[], now: Date, eligible: Prisma.TicketWhereInput) {
    const rule = ticketMail[kind];
    const where: Prisma.TicketWhereInput = {
      AND: [
        eligible,
        { [rule.sentAt]: null },
        { OR: [{ [rule.nextAt]: null }, { [rule.nextAt]: { lte: now } }] },
      ],
    };
    const tickets = await this.db.ticket.findMany({
      where,
      select: { id: true, ticketNumber: true, title: true, updatedAt: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 25,
    });
    for (const ticket of tickets) {
      // Lease doubles as retry time if the process exits or Graph rejects the send.
      const lease = new Date(Date.now() + 5 * minute);
      const claimed = await this.db.ticket.updateMany({
        where: { ...where, id: ticket.id, updatedAt: ticket.updatedAt },
        data: { [rule.nextAt]: lease, updatedAt: ticket.updatedAt },
      });
      if (!claimed.count) continue;
      const email = helpdeskEmail(kind, {
        ticketNumber: ticket.ticketNumber,
        ticketTitle: ticket.title,
        path: `/it/tickets/${ticket.id}`,
      });
      const sent = await this.mail.send(to, email.subject, email.text, email.html);
      if (sent) {
        await this.db.$executeRaw`
          UPDATE "tickets" SET ${rule.sentColumn} = CURRENT_TIMESTAMP, ${rule.nextColumn} = NULL
          WHERE "id" = ${ticket.id}::uuid AND ${rule.nextColumn} = ${lease}
        `;
      }
    }
  }
}
