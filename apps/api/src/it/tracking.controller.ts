import { chatProfileFields, effective } from './it-accounts.service';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PrismaService } from '../prisma/prisma.service';
import { ItTicketsService } from './it-tickets.service';
import { ItLiveService } from './it-live.service';
import { ItAuthService } from './it-auth.service';
import { SubmissionLimiter } from '../public-tickets/submission-limiter';
import { checkPublicRequest } from '../public-tickets/public-tickets.controller';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trackingPath = 'tracking/:departmentId';
const messagePath = 'tickets/:ticketId/messages';

@Controller()
export class TrackingController {
  constructor(
    private readonly db: PrismaService,
    private readonly tickets: ItTicketsService,
    private readonly live: ItLiveService,
    private readonly limiter: SubmissionLimiter,
    private readonly auth: ItAuthService,
  ) {}

  private async department(id: string) {
    if (!uuid.test(id)) throw new BadRequestException('แผนกไม่ถูกต้อง');
    const department = await this.db.department.findFirst({
      where: { id, isActive: true },
      include: { businessUnit: { include: { site: true } } },
    });
    if (!department || !department.businessUnit.isActive || !department.businessUnit.site.isActive)
      throw new NotFoundException('ไม่พบแผนกนี้');
    return {
      id: department.id,
      name: department.name,
      unit: department.businessUnit.name,
      site: department.businessUnit.site.name,
    };
  }

  private async room(departmentId: string, ticketId: string) {
    await this.department(departmentId);
    if (
      !uuid.test(ticketId) ||
      !(await this.db.ticket.findFirst({
        where: { id: ticketId, departmentId },
        select: { id: true },
      }))
    )
      throw new NotFoundException('ไม่พบงานในแผนกนี้');
  }

  @Get(`${trackingPath}/summary`)
  @Header('Cache-Control', 'no-store')
  async summary(@Param('departmentId') departmentId: string) {
    const department = await this.department(departmentId);
    const counts = await this.db.ticket.groupBy({
      by: ['status'],
      where: { departmentId },
      _count: { _all: true },
    });
    let total = 0;
    let completed = 0;
    for (const { status, _count } of counts) {
      total += _count._all;
      if (status === 'SUCCESS' || status === 'CLOSED') completed += _count._all;
    }
    return { department, total, completed, remaining: total - completed };
  }

  @Get(`${trackingPath}/tickets`)
  @Header('Cache-Control', 'no-store')
  async list(
    @Param('departmentId') departmentId: string,
    @Query('status') status: string,
    @Query('search') search: string,
    @Query('page') page: string,
  ) {
    const department = await this.department(departmentId);
    const result = await this.tickets.list(status, search, page, {
      id: '',
      role: 'DEPARTMENT',
      departmentId,
    });
    const ticketIds = result.items.map((ticket) => ticket.id);
    const [events, staffMessages] = ticketIds.length
      ? await Promise.all([
          this.db.ticketEvent.groupBy({
            by: ['ticketId'],
            where: { ticketId: { in: ticketIds }, eventType: { in: ['IN_PROGRESS', 'PENDING', 'SUCCESS', 'CLOSED'] } },
            _max: { createdAt: true },
          }),
          this.db.itChatMessage.groupBy({
            by: ['ticketId'],
            where: { ticketId: { in: ticketIds }, user: { role: { in: ['ADMIN', 'SUPPORT'] } } },
            _max: { createdAt: true },
          }),
        ])
      : [[], []];
    const statusActivityAt = new Map<string, Date>();
    const messageActivityAt = new Map<string, Date>();
    for (const activity of events) {
      const ticketId = activity.ticketId;
      const createdAt = activity._max.createdAt;
      if (!ticketId || !createdAt) continue;
      const previous = statusActivityAt.get(ticketId);
      if (!previous || createdAt > previous) statusActivityAt.set(ticketId, createdAt);
    }
    for (const activity of staffMessages) {
      const ticketId = activity.ticketId;
      const createdAt = activity._max.createdAt;
      if (!ticketId || !createdAt) continue;
      const previous = messageActivityAt.get(ticketId);
      if (!previous || createdAt > previous) messageActivityAt.set(ticketId, createdAt);
    }
    return {
      ...result,
      department,
      items: result.items.map((ticket) => ({
        id: ticket.id,
        ticketNumber: ticket.ticketNumber,
        title: ticket.title,
        status: ticket.status,
        priority: ticket.priority,
        requesterName: ticket.requesterName,
        createdAt: ticket.createdAt,
        assignee: ticket.assignee
          ? {
              id: ticket.assignee.id,
              fullName: ticket.assignee.fullName,
              role: ticket.assignee.role,
              avatarId: ticket.assignee.avatarId,
              coverId: ticket.assignee.coverId,
              presence: ticket.assignee.presence,
            }
          : null,
        hasStatusUpdate: statusActivityAt.has(ticket.id),
        statusUpdatedAt: statusActivityAt.get(ticket.id)?.toISOString() ?? null,
        hasNewMessage: messageActivityAt.has(ticket.id),
        messageActivityAt: messageActivityAt.get(ticket.id)?.toISOString() ?? null,
      })),
    };
  }

  @Get(`${trackingPath}/staff/:staffId/:kind`)
  @Header('Cache-Control', 'private, max-age=60')
  async staffImage(
    @Param('departmentId') departmentId: string,
    @Param('staffId') staffId: string,
    @Param('kind') kind: string,
    @Res() response: ServerResponse,
  ) {
    await this.department(departmentId);
    if (!uuid.test(staffId) || (kind !== 'avatar' && kind !== 'cover')) throw new NotFoundException();
    const user = await this.db.itUser.findFirst({
      where: {
        id: staffId, isActive: true, role: { in: ['ADMIN', 'SUPPORT'] },
        OR: [
          { assigned: { some: { departmentId } } },
          { chatMessages: { some: { ticket: { is: { departmentId } } } } },
        ],
      },
      select: {
        avatar: { select: { mime: true, data: true } },
        cover: { select: { mime: true, data: true } },
      },
    });
    const image = user?.[kind];
    if (!image) throw new NotFoundException();
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', image.mime);
    response.end(Buffer.from(image.data));
  }

  @Get(`${trackingPath}/tickets/:ticketId`)
  @Header('Cache-Control', 'no-store')
  async detail(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
  ) {
    await this.room(departmentId, ticketId);
    const ticket = await this.tickets.detail(ticketId);
    // Public tracking deliberately excludes contact numbers, employee IDs, emails,
    // request hashes and internal audit entries.
    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      title: ticket.title,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      requesterName: ticket.requesterName,
      createdAt: ticket.createdAt,
      resolvedAt: ticket.resolvedAt,
      closedAt: ticket.closedAt,
      pendingReason: ticket.pendingReason,
      resolution: ticket.resolution,
      categoryPath: ticket.categoryPath,
      categorySegments: ticket.categorySegments,
      history: ticket.events
        .filter((event) => ['GUEST_SUBMITTED', 'NEW_TASK', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'SUCCESS', 'CLOSED'].includes(event.eventType))
        .map((event) => ({
          id: event.id,
          eventType: event.eventType,
          createdAt: event.createdAt,
          actor: event.actor ? { fullName: event.actor.fullName } : null,
          details: ['PENDING', 'SUCCESS', 'CLOSED'].includes(event.eventType) ? event.details : null,
        })),
      assignee: ticket.assignee ? { fullName: ticket.assignee.fullName } : null,
      department: await this.department(departmentId),
      attachments: ticket.attachments,
      approvalStatus: ticket.approvalStatus,
    };
  }

  @Post(`${trackingPath}/tickets/:ticketId/presence`)
  @Header('Cache-Control', 'no-store')
  async presence(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Req() request: IncomingMessage,
    @Body() body: { clientId?: unknown; active?: unknown },
  ) {
    const ip = checkPublicRequest(request, 'application/json');
    await this.room(departmentId, ticketId);
    if (!body || typeof body.clientId !== 'string' || !uuid.test(body.clientId))
      throw new BadRequestException('รหัสการเชื่อมต่อไม่ถูกต้อง');
    this.limiter.consume('presence:' + ip + ':' + body.clientId);
    if (body.active === true) this.live.guestHeartbeat(ticketId, body.clientId);
    const staff = await this.db.itUser.count({ where: {
      isActive: true, role: { in: ['ADMIN', 'SUPPORT'] }, presence: 'ONLINE',
      lastSeenAt: { gt: new Date(Date.now() - 90000) },
    } });
    return { staffOnline: staff, guestsOnline: this.live.guestCount(ticketId) };
  }

  @Get(`${trackingPath}/tickets/:ticketId/events`)
  async events(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Res() response: ServerResponse,
  ) {
    await this.room(departmentId, ticketId);
    if (response.destroyed) return;
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    this.live.subscribe('guest', `@tracking:${ticketId}`, response);
  }

  @Get(`${trackingPath}/${messagePath}`)
  @Header('Cache-Control', 'no-store')
  async messages(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Query('before') before?: string,
  ) {
    await this.room(departmentId, ticketId);
    let cursor: { createdAt: Date; id: string } | undefined;
    if (before) {
      try {
        cursor = JSON.parse(Buffer.from(before, 'base64url').toString());
      } catch {
        throw new BadRequestException('หน้าข้อความไม่ถูกต้อง');
      }
      if (
        !cursor ||
        !uuid.test(cursor.id) ||
        !Number.isFinite(Date.parse(String(cursor.createdAt)))
      )
        throw new BadRequestException('หน้าข้อความไม่ถูกต้อง');
      cursor.createdAt = new Date(cursor.createdAt);
    }
    const where = {
      ticketId,
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    };
    const [staff, guests] = await Promise.all([
      this.db.itChatMessage.findMany({
        where,
        take: 51,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          message: true,
          createdAt: true,
          user: { select: { id: true, fullName: true, role: true, avatarId: true, coverId: true, isActive: true, presence: true, lastSeenAt: true } },
          image: { select: { id: true, mime: true, fileName: true } },
        },
      }),
      this.db.ticketGuestMessage.findMany({
        where,
        take: 51,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true, senderName: true, message: true, createdAt: true,
          sender: { select: chatProfileFields },
          attachment: { select: { id: true, mime: true, fileName: true } },
        },
      }),
    ]);
    const merged = [
      ...staff.map((m) => ({
        id: m.id,
        message: m.message,
        createdAt: m.createdAt,
        senderName: m.user.fullName,
        staff: m.user.isActive && m.user.role !== 'DEPARTMENT' ? {
          id: m.user.id, fullName: m.user.fullName, role: m.user.role,
          avatarId: m.user.avatarId, coverId: m.user.coverId, presence: effective(m.user).presence,
        } : null,
        presence: effective(m.user).presence,
        isStaff: m.user.role !== 'DEPARTMENT',
        image: m.image,
      })),
      ...guests.map(({ attachment, sender, ...m }) => ({
        ...m, isStaff: false, image: attachment,
        sender: sender?.isActive ? {
          id: sender.id, fullName: m.senderName, role: sender.role,
          avatarId: sender.avatarId, coverId: sender.coverId, profileBio: sender.profileBio,
          presence: effective(sender).presence,
        } : null,
      })),
    ].sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    );
    const page = merged.slice(0, 50);
    const oldest = page.at(-1);
    return {
      messages: page.reverse(),
      next:
        merged.length > 50 && oldest
          ? Buffer.from(
              JSON.stringify({ id: oldest.id, createdAt: oldest.createdAt }),
            ).toString('base64url')
          : null,
    };
  }

  @Post(`${trackingPath}/${messagePath}`)
  @Header('Cache-Control', 'no-store')
  async send(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Req() request: IncomingMessage,
    @Body() body: unknown,
  ) {
    const ip = checkPublicRequest(request, 'application/json');
    return this.saveMessage(departmentId, ticketId, ip, body);
  }

  @Post(`user/${trackingPath}/${messagePath}`)
  @Header('Cache-Control', 'no-store')
  async sendAsUser(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Req() request: IncomingMessage,
    @Body() body: unknown,
  ) {
    const ip = checkPublicRequest(request, 'application/json');
    const { user } = await this.auth.requireUser(request, true);
    return this.saveMessage(departmentId, ticketId, ip, body, user);
  }

  private async saveMessage(departmentId: string, ticketId: string, ip: string, body: unknown, account?: { id: string; fullName: string }) {
    await this.room(departmentId, ticketId);
    const input = body as {
      senderName?: unknown;
      message?: unknown;
      requestId?: unknown;
      attachmentId?: unknown;
    } | null;
    const senderName = account?.fullName ?? input?.senderName;
    if (
      !input ||
      typeof senderName !== 'string' ||
      !senderName.trim() ||
      senderName.trim().length > 120 ||
      typeof input.message !== 'string' ||
      (!input.message.trim() && !input.attachmentId) ||
      input.message.trim().length > 1000 ||
      typeof input.requestId !== 'string' ||
      !uuid.test(input.requestId)
    )
      throw new BadRequestException(
        'กรุณาระบุชื่อและข้อความไม่เกิน 1,000 ตัวอักษร',
      );
    this.limiter.consume(`tracking:${ip}`);
    if (input.attachmentId !== undefined && (typeof input.attachmentId !== 'string' || !uuid.test(input.attachmentId)))
      throw new BadRequestException('ไฟล์แนบไม่ถูกต้อง');
    const attachmentId = typeof input.attachmentId === 'string' ? input.attachmentId : null;
    if (attachmentId && !(await this.db.ticketAttachment.findFirst({ where: { id: attachmentId, ticketId, guestMessage: null } })))
      throw new BadRequestException('ไม่พบไฟล์แนบหรือไฟล์นี้ถูกส่งแล้ว');
    const data = {
      ticketId,
      requestId: input.requestId,
      senderName: senderName.trim(),
      senderId: account?.id ?? null,
      message: input.message.trim(),
      attachmentId,
    };
    const inserted = await this.db.ticketGuestMessage.createMany({ data: [data], skipDuplicates: true });
    const saved = await this.db.ticketGuestMessage.findUniqueOrThrow({
      where: { requestId: data.requestId },
    });
    if (
      saved.ticketId !== ticketId ||
      saved.senderId !== data.senderId ||
      saved.senderName !== data.senderName ||
      saved.message !== data.message ||
      saved.attachmentId !== data.attachmentId
    )
      throw new ConflictException('คำขอซ้ำมีข้อมูลไม่ตรงกัน');
    if (inserted.count) this.live.chat(ticketId, `guest:${saved.id}`);
    return { id: saved.id, createdAt: saved.createdAt };
  }

  @Get(`${trackingPath}/tickets/:ticketId/senders/:senderId/:kind`)
  @Header('Cache-Control', 'private, no-store')
  async senderImage(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Param('senderId') senderId: string,
    @Param('kind') kind: string,
    @Res() response: ServerResponse,
  ) {
    await this.room(departmentId, ticketId);
    if (!uuid.test(senderId) || (kind !== 'avatar' && kind !== 'cover')) throw new NotFoundException();
    const sender = await this.db.itUser.findFirst({
      where: { id: senderId, isActive: true, guestMessages: { some: { ticketId } } },
      select: {
        avatar: { select: { data: true, mime: true } },
        cover: { select: { data: true, mime: true } },
      },
    });
    const image = sender?.[kind];
    if (!image || !['image/jpeg', 'image/png', 'image/webp'].includes(image.mime)) throw new NotFoundException();
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', image.mime);
    response.end(Buffer.from(image.data));
  }

  @Post(`${trackingPath}/tickets/:ticketId/chat-attachments`)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 } }))
  async uploadChatAttachment(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Req() request: IncomingMessage,
    @UploadedFile() file?: { buffer: Buffer; size: number; originalname: string; mimetype: string },
  ) {
    const ip = checkPublicRequest(request, 'multipart/form-data');
    await this.room(departmentId, ticketId);
    this.limiter.consume(`tracking-upload:${ip}`);
    if (!file?.size || file.size > 20 * 1024 * 1024) throw new BadRequestException('ไฟล์ต้องมีขนาดไม่เกิน 20 MB');
    const fileName = file.originalname.split(/[\\/]/).pop()?.replace(/[\p{Cc}]/gu, '').trim().slice(0, 255) || 'attachment';
    const mime = /^[\w.+-]+\/[\w.+-]+$/.test(file.mimetype) ? file.mimetype.slice(0, 40) : 'application/octet-stream';
    return this.db.ticketAttachment.create({
      data: { ticketId, fileName, mime, size: file.size, data: new Uint8Array(file.buffer) },
      select: { id: true, fileName: true, mime: true, size: true },
    });
  }

  @Get(`${trackingPath}/tickets/:ticketId/files/:id`)
  async file(
    @Param('departmentId') departmentId: string,
    @Param('ticketId') ticketId: string,
    @Param('id') id: string,
    @Query('kind') kind: string,
    @Res() response: ServerResponse,
  ) {
    await this.room(departmentId, ticketId);
    if (!uuid.test(id)) throw new NotFoundException();
    const file =
      kind === 'chat'
        ? await this.db.itImage.findFirst({
            where: { id, message: { ticketId } },
            select: { fileName: true, data: true, mime: true },
          })
        : await this.db.ticketAttachment.findFirst({
            where: { id, ticketId },
            select: { fileName: true, data: true, mime: true },
          });
    if (!file) throw new NotFoundException('ไม่พบไฟล์');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', file.mime);
    const inline = [
      'image/png',
      'image/jpeg',
      'image/gif',
      'image/webp',
    ].includes(file.mime);
    response.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.fileName ?? 'attachment')}`,
    );
    response.end(Buffer.from(file.data));
  }
}
