import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma, TicketPriority } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SubmissionLimiter } from './submission-limiter';
import { M365MailService } from '../mail/m365-mail.service';
import { helpdeskEmail } from '../mail/helpdesk-email';
import { ItLiveService } from '../it/it-live.service';
import {
  type TicketInput,
  uuidPattern,
  validateTicketInput,
} from './ticket-input';

@Injectable()
export class PublicTicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: SubmissionLimiter,
    private readonly mail: M365MailService,
    private readonly live: ItLiveService,
  ) {}

  sites() {
    return this.prisma.site.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { sortOrder: 'asc' },
    });
  }
  async contact(body: unknown, client: string) {
    this.limiter.consume(`contact:${client}`);
    const id =
      body && typeof body === 'object' && 'employeeId' in body
        ? (body as { employeeId: unknown }).employeeId
        : null;
    if (typeof id !== 'string' || !/^[A-Za-z0-9]{8}$/.test(id))
      throw new BadRequestException('รหัสพนักงานต้องมี 8 ตัว');
    const contact = await this.prisma.employee.findUnique({
      where: { employeeId: id.toUpperCase() },
      select: { employeeId: true, name: true, phone: true, email: true },
    });
    return { contact };
  }
  businessUnits(siteId: string) {
    this.requireId(siteId);
    return this.prisma.businessUnit.findMany({
      where: { siteId, isActive: true, site: { isActive: true } },
      select: { id: true, name: true },
      orderBy: { sortOrder: 'asc' },
    });
  }
  departments(businessUnitId: string) {
    this.requireId(businessUnitId);
    return this.prisma.department.findMany({
      where: {
        businessUnitId,
        isActive: true,
        businessUnit: { isActive: true, site: { isActive: true } },
      },
      select: { id: true, name: true },
      orderBy: { sortOrder: 'asc' },
    });
  }
  async categories() {
    const items = await this.prisma.category.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        key: true,
        parentId: true,
        sortOrder: true,
        approvalPolicy: true,
        approvalMethod: true,
        approvalInstructions: true,
        approverId: true,
        _count: { select: { tickets: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    const managers = await this.prisma.itUser.findMany({ where: { id: { in: items.flatMap((c) => c.approverId ? [c.approverId] : []) }, role: 'MANAGER', isActive: true }, select: { id: true, fullName: true, email: true } });
    const byId = new Map(items.map((category) => [category.id, category]));
    const totals = new Map<string, number>();
    for (const category of items) {
      const seen = new Set<string>();
      let current: typeof category | undefined = category;
      while (current && !seen.has(current.id)) {
        seen.add(current.id);
        totals.set(current.id, (totals.get(current.id) ?? 0) + category._count.tickets);
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
    }
    return items.map(({ _count, ...category }) => ({
      ...category,
      ticketCount: totals.get(category.id) ?? _count.tickets,
      approver: managers.find((manager) => manager.id === category.approverId) ?? null,
    }));
  }
  private requireId(id: unknown): asserts id is string {
    if (typeof id !== 'string' || !uuidPattern.test(id))
      throw new BadRequestException('กรุณาเลือกข้อมูลให้ถูกต้อง');
  }

  approvers(search: string) {
    if (!search?.trim() || search.length > 254) return [];
    return this.prisma.itUser.findMany({ where: { role: 'MANAGER', isActive: true, email: { not: null }, OR: [{ email: { startsWith: search.trim(), mode: 'insensitive' } }, { fullName: { startsWith: search.trim(), mode: 'insensitive' } }] }, select: { id: true, fullName: true, email: true }, take: 8, orderBy: { fullName: 'asc' } });
  }
  private receipt(
    ticket: { ticketNumber: string; createdAt: Date; requestHash: string },
    hash: string,
  ) {
    if (ticket.requestHash !== hash)
      throw new ConflictException(
        'คำขอเดิมมีข้อมูลต่างกัน กรุณาตรวจสอบหรือเริ่มแจ้งปัญหาใหม่',
      );
    return {
      ticketNumber: ticket.ticketNumber,
      createdAt: ticket.createdAt.toISOString(),
    };
  }
  async submit(
    body: unknown,
    key: string,
    client: string,
    files: { buffer: Buffer; size: number; originalname: string }[] = [],
  ) {
    this.requireId(key);
    const input: TicketInput = validateTicketInput(body);
    if (
      files.length > 6 ||
      files.reduce((total, file) => total + file.size, 0) > 80 * 1024 * 1024 ||
      files.some((file) => !file.size || file.size > 20 * 1024 * 1024)
    )
      throw new BadRequestException('แนบได้สูงสุด 6 ไฟล์ ไฟล์ละไม่เกิน 20 MB และรวมไม่เกิน 80 MB');
    const hashInput: Partial<TicketInput> = { ...input };
    if (!Object.hasOwn(body as object, 'approverEmail')) delete hashInput.approverEmail;
    if (!Object.hasOwn(body as object, 'approvalMethod')) delete hashInput.approvalMethod;
    if (!Object.hasOwn(body as object, 'priority')) delete hashInput.priority;
    const hasher = createHash('sha256').update(JSON.stringify(hashInput));
    for (const file of files)
      hasher.update(file.originalname).update(file.buffer);
    const hash = hasher.digest('hex');
    const existing = await this.prisma.ticket.findUnique({
      where: { idempotencyKey: key },
    });
    if (existing) return this.receipt(existing, hash);
    this.limiter.consume(client);
    try {
      const ticket = await this.prisma.$transaction(async (tx) => {
        const department = await tx.department.findFirst({
          where: {
            id: input.departmentId,
            isActive: true,
            businessUnitId: input.businessUnitId,
            businessUnit: {
              siteId: input.siteId,
              isActive: true,
              site: { isActive: true },
            },
          },
        });
        const category = await tx.category.findFirst({
          where: { id: input.categoryId, isActive: true },
        });
        if (!department || !category)
          throw new BadRequestException(
            'ข้อมูลแผนกหรือประเภทปัญหามีการเปลี่ยนแปลง กรุณาย้อนกลับไปเลือกใหม่',
          );
        if (
          await tx.category.count({
            where: { parentId: category.id, isActive: true },
          })
        )
          throw new BadRequestException('กรุณาเลือกหัวข้อปัญหาระดับสุดท้าย');
        let parentId = category.parentId;
        let policy = category;
        while (parentId) {
          const parent = await tx.category.findUnique({
            where: { id: parentId },
          });
          if (!parent?.isActive)
            throw new BadRequestException(
              'หัวข้อปัญหานี้ไม่พร้อมใช้งาน กรุณาเลือกใหม่',
            );
          parentId = parent.parentId;
          if (policy.approvalPolicy === 'INHERIT') policy = parent;
        }
        let approvalStatus = 'NOT_REQUIRED';
        let approverId: string | null = null;
        let approverEmail: string | null = null;
        let approvalMethod: string | null = null;
        if (policy.approvalPolicy === 'REQUIRED') {
          approverEmail = input.approverEmail.toLowerCase();
          if (input.approvalMethod !== 'EVIDENCE' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(approverEmail)) throw new BadRequestException('กรุณาระบุอีเมลหัวหน้างาน');
          if (input.approvalMethod === 'EVIDENCE') approverEmail = '';
          const managers = await tx.itUser.findMany({ where: { role: 'MANAGER', isActive: true, email: { equals: approverEmail, mode: 'insensitive' } }, take: 2 });
          const manager = managers.length === 1 ? managers[0] : null;
          if (input.approvalMethod !== 'EVIDENCE' && policy.approverId && manager?.id !== policy.approverId) throw new BadRequestException('กรุณาเลือกผู้อนุมัติที่กำหนดในหมวดหมู่');
          approvalMethod = input.approvalMethod === 'EVIDENCE' || !manager ? 'EVIDENCE' : 'SYSTEM';
          if (approvalMethod === 'EVIDENCE' && !files.length) throw new BadRequestException('กรุณาแนบหลักฐานการยืนยันจากหัวหน้างาน');
          approverId = manager?.id ?? null;
          approvalStatus = approvalMethod === 'SYSTEM' ? 'PENDING' : 'EVIDENCE_PENDING';
        }
        // Counter bucket 0 is global: references no longer restart each year.
        const year = 0;
        const counter = await tx.ticketCounter.upsert({
          where: { year },
          create: { year, value: 1 },
          update: { value: { increment: 1 } },
        });
        await tx.employee.upsert({
          where: { employeeId: input.employeeId },
          create: {
            employeeId: input.employeeId,
            name: input.requesterName,
            phone: input.requesterPhone,
            email: input.requesterEmail || null,
          },
          update: {
            name: input.requesterName,
            phone: input.requesterPhone,
            email: input.requesterEmail || null,
          },
        });
        return tx.ticket.create({
          data: {
            ticketNumber: `CJL-${String(counter.value).padStart(6, '0')}`,
            approvalStatus, approverId, approverEmail, approvalMethod,
            idempotencyKey: key,
            requestHash: hash,
            employeeId: input.employeeId,
            departmentId: input.departmentId,
            categoryId: input.categoryId,
            requesterName: input.requesterName,
            requesterPhone: input.requesterPhone,
            requesterEmail: input.requesterEmail || null,
            title: input.title || category.name.slice(0, 160),
            description: input.description,
            priority: input.priority as TicketPriority,
            location: input.location || null,
            events: { create: { eventType: 'GUEST_SUBMITTED' } },
            attachments: {
              create: files.map((file) => {
                const buffer = file.buffer;
                const mime = buffer
                  .subarray(0, 8)
                  .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
                  ? 'image/png'
                  : buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255
                    ? 'image/jpeg'
                    : buffer.toString('ascii', 0, 4) === 'RIFF' &&
                        buffer.toString('ascii', 8, 12) === 'WEBP'
                      ? 'image/webp'
                      : 'application/octet-stream';
                return {
                  fileName:
                    file.originalname
                      .split(/[\\/]/)
                      .pop()
                      ?.replace(/[\p{Cc}]/gu, '')
                      .trim()
                      .slice(0, 255) || 'attachment',
                  mime,
                  size: file.size,
                  data: new Uint8Array(buffer),
                };
              }),
            },
          },
        });
      });
      this.live.notify();
      const details = { ticketNumber: ticket.ticketNumber, ticketTitle: ticket.title };
      if (ticket.requesterEmail) {
        const email = helpdeskEmail('receipt', { ...details, path: '/track' });
        void this.mail.send(ticket.requesterEmail, email.subject, email.text, email.html);
      }
      if (ticket.approvalStatus === 'PENDING' && ticket.approverEmail) {
        const email = helpdeskEmail('approval', { ...details, path: '/it/approvals' });
        void this.mail.send(ticket.approverEmail, email.subject, email.text, email.html);
      }
      return this.receipt(ticket, hash);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.ticket.findUnique({
          where: { idempotencyKey: key },
        });
        if (duplicate) return this.receipt(duplicate, hash);
      }
      throw error;
    }
  }
}
