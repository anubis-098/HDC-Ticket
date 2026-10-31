import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { PrismaService } from '../prisma/prisma.service';
import { ItAuthService } from './it-auth.service';
import { checkItWrite } from './it-request';
import { input } from './it-accounts.service';

@Controller('it/approvals')
export class ApprovalsController {
  constructor(private readonly db: PrismaService, private readonly auth: ItAuthService) {}

  @Get()
  async list(@Req() req: IncomingMessage) {
    const { user } = await this.auth.requireUser(req);
    if (!['ADMIN', 'SUPPORT', 'MANAGER'].includes(user.role)) throw new ForbiddenException();
    return this.db.ticket.findMany({
      where: user.role === 'MANAGER' ? { approverId: user.id } : { approvalStatus: { not: 'NOT_REQUIRED' } },
      select: { id: true, ticketNumber: true, title: true, requesterName: true, createdAt: true, approvalStatus: true, approverEmail: true, approverId: true, approvalMethod: true },
      orderBy: { createdAt: 'desc' }, take: 500,
    });
  }

  @Post(':id/decision')
  async decide(@Req() req: IncomingMessage, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: unknown) {
    checkItWrite(req);
    const { user } = await this.auth.requireUser(req);
    const b = input(body);
    if (!['APPROVED', 'REJECTED', 'NEEDS_INFO'].includes(String(b.decision)) || typeof b.reason !== 'string' || b.reason.length > 1000 || (b.decision !== 'APPROVED' && !b.reason.trim()))
      throw new BadRequestException('กรุณาระบุผลและเหตุผลการพิจารณา');
    return this.db.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({ where: { id } });
      if (!ticket) throw new BadRequestException('ไม่พบ Ticket');
      const evidenceReviewer = ['ADMIN', 'SUPPORT'].includes(user.role) && ticket.approvalMethod === 'EVIDENCE';
      if (!(user.role === 'MANAGER' && ticket.approverId === user.id && ticket.approvalMethod === 'SYSTEM') && !evidenceReviewer) throw new ForbiddenException('คุณไม่ใช่ผู้อนุมัติคำขอนี้');
      if (!['PENDING', 'EVIDENCE_PENDING', 'NEEDS_INFO'].includes(ticket.approvalStatus)) throw new ConflictException('คำขอนี้ถูกพิจารณาแล้ว');
      if (evidenceReviewer && !(await tx.ticketAttachment.count({ where: { ticketId: id } }))) throw new BadRequestException('ยังไม่มีหลักฐานแนบ');
      const updated = await tx.ticket.updateMany({ where: { id, updatedAt: ticket.updatedAt, approvalStatus: ticket.approvalStatus }, data: { approvalStatus: String(b.decision) } });
      if (!updated.count) throw new ConflictException('คำขอเปลี่ยนแปลง กรุณาโหลดใหม่');
      await tx.ticketEvent.create({ data: { ticketId: id, actorUserId: user.id, eventType: `APPROVAL_${b.decision}`, details: `${evidenceReviewer ? 'ตรวจหลักฐานภายนอก' : 'หัวหน้าอนุมัติผ่านระบบ'}: ${b.reason}` } });
      return { ok: true };
    });
  }
}
