import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { uuidPattern } from '../public-tickets/ticket-input';
import { Actor, scope } from './it-accounts.service';

const statuses: TicketStatus[] = [
  'NEW_TASK',
  'IN_PROGRESS',
  'PENDING',
  'SUCCESS',
  'CLOSED',
];
const ticketInclude = {
  department: { include: { businessUnit: { include: { site: true } } } },
  category: true,
  assignee: {
    select: {
      id: true,
      fullName: true,
      username: true,
      role: true,
      avatarId: true,
      presence: true,
    },
  },
  closedBy: { select: { id: true, fullName: true } },
} as const;

@Injectable()
export class ItTicketsService {
  private chatAttempts = new Map<string, { count: number; until: number }>();
  constructor(private readonly prisma: PrismaService) {}

  dashboard(user: Actor) {
    return Promise.all([
      this.prisma.ticket.groupBy({
        where: scope(user),
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.ticket.findMany({
        where: scope(user),
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: ticketInclude,
      }),
    ]).then(([groups, recent]) => ({
      counts: Object.fromEntries(
        statuses.map((status) => [
          status,
          groups.find((group) => group.status === status)?._count._all ?? 0,
        ]),
      ),
      recent,
    }));
  }

  async breakdown(user: Actor) {
    const where = scope(user);
    const [total, departments, categoryGroups, categories] = await Promise.all([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.groupBy({ where, by: ['departmentId'], _count: { _all: true } }),
      this.prisma.ticket.groupBy({ where, by: ['categoryId'], _count: { _all: true } }),
      this.prisma.category.findMany({ select: { id: true, name: true, parentId: true } }),
    ]);
    const departmentIds = departments.map((item) => item.departmentId);
    const departmentRows = departmentIds.length ? await this.prisma.department.findMany({
      where: { id: { in: departmentIds } },
      include: { businessUnit: { include: { site: true } } },
    }) : [];
    const departmentData = departments.map((item) => {
      const department = departmentRows.find((row) => row.id === item.departmentId);
      return {
        name: department?.name ?? 'ไม่ระบุแผนก',
        count: item._count._all,
        percent: total ? Math.round(item._count._all * 1000 / total) / 10 : 0,
        unit: department ? `${department.businessUnit.site.name} · ${department.businessUnit.name}` : '',
      };
    }).sort((a, b) => b.count - a.count);
    const radar = departmentData.length > 8
      ? [...departmentData.slice(0, 7), {
          name: 'อื่น ๆ',
          count: departmentData.slice(7).reduce((sum, item) => sum + item.count, 0),
          percent: Math.round(departmentData.slice(7).reduce((sum, item) => sum + item.count, 0) * 1000 / (total || 1)) / 10,
          unit: 'แผนกอื่น',
        }]
      : departmentData;
    const categoryNames = new Map(categories.map((item) => [item.id, item]));
    const pathFor = (id: string) => {
      const names: string[] = [];
      let current = categoryNames.get(id);
      const seen = new Set<string>();
      while (current && !seen.has(current.id)) {
        seen.add(current.id);
        names.unshift(current.name);
        current = current.parentId ? categoryNames.get(current.parentId) : undefined;
      }
      return names.join(' / ') || 'ไม่ระบุหมวดหมู่';
    };
    const categoryData = categoryGroups.map((item) => ({
      name: pathFor(item.categoryId),
      count: item._count._all,
    })).sort((a, b) => b.count - a.count);
    const bars = categoryData.length > 9
      ? [...categoryData.slice(0, 8), { name: 'อื่น ๆ', count: categoryData.slice(8).reduce((sum, item) => sum + item.count, 0) }]
      : categoryData;
    return { total, departments: radar, categories: bars };
  }

  async trend(periodInput: unknown, user: Actor) {
    if (periodInput !== 'day' && periodInput !== 'week' && periodInput !== 'month')
      throw new BadRequestException('ช่วงเวลาไม่ถูกต้อง');
    const hourly = periodInput === 'day';
    const nowBangkok = Date.now() + 7 * 60 * 60_000;
    const bangkokDate = new Date(nowBangkok).toISOString().slice(0, 10);
    const dates = hourly
      ? Array.from({ length: 24 }, (_, index) =>
          `${bangkokDate}T${String(index).padStart(2, '0')}:00`,
        )
      : (() => {
          const days = periodInput === 'week' ? 7 : 30;
          const today = new Date(`${bangkokDate}T00:00:00Z`);
          return Array.from({ length: days }, (_, index) =>
            new Date(today.getTime() - (days - index - 1) * 86_400_000)
              .toISOString()
              .slice(0, 10),
          );
        })();
    const start = hourly
      ? new Date(`${bangkokDate}T00:00:00+07:00`)
      : new Date(`${dates[0]}T00:00:00+07:00`);
    const rows = await this.prisma.$queryRaw<
      { bucket: string; status: TicketStatus; total: number }[]
    >`
      SELECT CASE WHEN ${hourly}
                    THEN to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:00')
                    ELSE to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD')
             END AS bucket,
             CASE WHEN event_type = 'GUEST_SUBMITTED' THEN 'NEW_TASK' ELSE event_type END AS status,
             COUNT(*)::int AS total
      FROM ticket_events
      WHERE created_at >= ${start}
        AND (${user.role !== 'DEPARTMENT'} OR ticket_id IN (SELECT id FROM tickets WHERE department_id::text = ${user.departmentId ?? ''}))
        AND event_type IN ('GUEST_SUBMITTED', 'IN_PROGRESS', 'PENDING', 'SUCCESS', 'CLOSED')
      GROUP BY 1, 2
      ORDER BY 1
    `;
    const points = dates.map((date) => ({
      date,
      ...Object.fromEntries(statuses.map((status) => [status, 0])),
    })) as Array<{ date: string } & Record<TicketStatus, number>>;
    const byDate = new Map(points.map((point) => [point.date, point]));
    for (const row of rows) {
      const point = byDate.get(row.bucket);
      if (point && statuses.includes(row.status)) point[row.status] = row.total;
    }
    return { period: periodInput, points };
  }

  async list(
    statusInput: unknown,
    searchInput: unknown,
    pageInput: unknown,
    user: Actor,
    filters: { sort?: unknown; departmentId?: unknown; assigneeId?: unknown; priority?: unknown } = {},
  ) {
    const status =
      statusInput === undefined || statusInput === '' ? undefined : statusInput;
    if (
      status !== undefined &&
      (typeof status !== 'string' || !statuses.includes(status as TicketStatus))
    )
      throw new BadRequestException('สถานะไม่ถูกต้อง');
    const search = searchInput === undefined ? '' : searchInput;
    if (typeof search !== 'string' || search.length > 120)
      throw new BadRequestException('คำค้นหาไม่ถูกต้อง');
    const page = pageInput === undefined ? 1 : Number(pageInput);
    if (!Number.isInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('หน้าไม่ถูกต้อง');
    const sort = filters.sort === undefined || filters.sort === '' ? 'newest' : filters.sort;
    if (sort !== 'newest' && sort !== 'oldest') throw new BadRequestException('รูปแบบการเรียงไม่ถูกต้อง');
    const departmentId = filters.departmentId === '' ? undefined : filters.departmentId;
    if (departmentId !== undefined && (typeof departmentId !== 'string' || !uuidPattern.test(departmentId))) throw new BadRequestException('แผนกไม่ถูกต้อง');
    const assigneeId = filters.assigneeId === '' ? undefined : filters.assigneeId;
    if (assigneeId !== undefined && (typeof assigneeId !== 'string' || (assigneeId !== 'unassigned' && !uuidPattern.test(assigneeId)))) throw new BadRequestException('ผู้รับผิดชอบไม่ถูกต้อง');
    const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
    const priority = filters.priority === '' ? undefined : filters.priority;
    if (priority !== undefined && (typeof priority !== 'string' || !priorities.includes(priority as typeof priorities[number]))) throw new BadRequestException('ระดับความสำคัญไม่ถูกต้อง');
    const where: Prisma.TicketWhereInput = {
      ...scope(user),
      ...(status ? { status: status as TicketStatus } : {}),
      ...(departmentId ? { AND: [{ departmentId: departmentId as string }] } : {}),
      ...(assigneeId ? { assigneeId: assigneeId === 'unassigned' ? null : assigneeId as string } : {}),
      ...(priority ? { priority: priority as typeof priorities[number] } : {}),
      ...(search.trim()
        ? {
            OR: [
              {
                ticketNumber: { contains: search.trim(), mode: 'insensitive' },
              },
              { title: { contains: search.trim(), mode: 'insensitive' } },
              {
                requesterName: { contains: search.trim(), mode: 'insensitive' },
              },
              { employeeId: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        take: 20,
        skip: (page - 1) * 20,
        orderBy: { createdAt: sort === 'oldest' ? 'asc' : 'desc' },
        include: ticketInclude,
      }),
      this.prisma.ticket.count({ where }),
    ]);
    const ids = items.map((item) => item.id);
    const unread = new Map<string, number>();
    if (user.id && ids.length) {
      const [guests, accounts] = await Promise.all([
        user.role !== 'DEPARTMENT'
          ? this.prisma.ticketGuestMessage.groupBy({
              by: ['ticketId'],
              where: { ticketId: { in: ids }, reads: { none: { userId: user.id } } },
              _count: { _all: true },
            })
          : Promise.resolve([]),
        this.prisma.itChatMessage.groupBy({
          by: ['ticketId'],
          where: {
            ticketId: { in: ids },
            userId: { not: user.id },
            reads: { none: { userId: user.id } },
          },
          _count: { _all: true },
        }),
      ]);
      for (const entry of [...guests, ...accounts]) {
        if (entry.ticketId) unread.set(entry.ticketId, (unread.get(entry.ticketId) ?? 0) + entry._count._all);
      }
    }
    return { items: items.map((item) => ({ ...item, unreadMessageCount: unread.get(item.id) ?? 0 })), total, page, pageSize: 20 };
  }

  async detail(id: string) {
    this.requireId(id);
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: {
        ...ticketInclude,
        events: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { fullName: true } } },
        },
        attachments: {
          select: { id: true, fileName: true, mime: true, size: true },
        },
      },
    });
    if (!ticket) throw new NotFoundException('ไม่พบงานนี้');
    const categories = await this.prisma.category.findMany({
      select: { id: true, name: true, parentId: true },
    });
    const byId = new Map(categories.map((category) => [category.id, category]));
    const path: string[] = [];
    const seen = new Set<string>();
    let categoryId: string | null = ticket.categoryId;
    while (categoryId && byId.has(categoryId) && !seen.has(categoryId)) {
      seen.add(categoryId);
      const category: { id: string; name: string; parentId: string | null } =
        byId.get(categoryId)!;
      path.unshift(category.name);
      categoryId = category.parentId;
    }
    return { ...ticket, categoryPath: path.join(' / ') };
  }

  async attachment(id: string, user: Actor) {
    this.requireId(id);
    const item = await this.prisma.ticketAttachment.findUnique({
      where: { id },
      include: { ticket: { select: { departmentId: true } } },
    });
    if (
      !item ||
      (user.role === 'DEPARTMENT' &&
        item.ticket.departmentId !== user.departmentId)
    )
      throw new NotFoundException('ไม่พบไฟล์แนบ');
    return item;
  }

  staff() {
    return this.prisma.itUser.findMany({
      where: { isActive: true, role: { in: ['ADMIN', 'SUPPORT'] } },
      select: { id: true, fullName: true, username: true },
      orderBy: { fullName: 'asc' },
    });
  }

  async chat() {
    const messages = await this.prisma.itChatMessage.findMany({
      take: 100,
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
      },
    });
    return { messages };
  }

  async postChat(actorId: string, body: unknown) {
    const input =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (Object.keys(input).some((key) => key !== 'message'))
      throw new BadRequestException('ข้อมูลไม่ถูกต้อง');
    const message =
      typeof input.message === 'string' ? input.message.trim() : '';
    if (message.length < 1 || message.length > 1000)
      throw new BadRequestException('ข้อความต้องมีความยาว 1–1,000 ตัวอักษร');
    const now = Date.now();
    const attempt = this.chatAttempts.get(actorId);
    if (attempt && attempt.until > now && attempt.count >= 60)
      throw new ConflictException('ส่งข้อความถี่เกินไป กรุณารอสักครู่');
    this.chatAttempts.set(actorId, {
      count: attempt && attempt.until > now ? attempt.count + 1 : 1,
      until: now + 60_000,
    });
    if (this.chatAttempts.size > 10_000)
      this.chatAttempts.delete(this.chatAttempts.keys().next().value!);
    return this.prisma.itChatMessage.create({
      data: { userId: actorId, message },
      include: {
        user: { select: { id: true, fullName: true, username: true } },
      },
    });
  }

  async remove(id: string) {
    this.requireId(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.itChatMessage.deleteMany({ where: { ticketId: id } });
      await tx.ticketEvent.deleteMany({ where: { ticketId: id } });
      await tx.ticket.delete({ where: { id } });
    });
    return { ok: true };
  }

  private requireId(id: string) {
    if (!uuidPattern.test(id))
      throw new BadRequestException('รหัสงานไม่ถูกต้อง');
  }

  async claim(id: string, actorId: string, body: unknown) {
    this.requireId(id);
    const input =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (Object.keys(input).some((key) => key !== 'assigneeId'))
      throw new BadRequestException('ข้อมูลไม่ถูกต้อง');
    const assigneeId = input.assigneeId ?? actorId;
    if (typeof assigneeId !== 'string' || !uuidPattern.test(assigneeId))
      throw new BadRequestException('ผู้รับผิดชอบไม่ถูกต้อง');
    const assignee = await this.prisma.itUser.findFirst({
      where: { id: assigneeId, isActive: true, role: { in: ['ADMIN', 'SUPPORT'] } },
    });
    if (!assignee) throw new BadRequestException('ไม่พบผู้รับผิดชอบ');
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.ticket.updateMany({
        where: { id, status: 'NEW_TASK', approvalStatus: { in: ['NOT_REQUIRED', 'APPROVED'] } },
        data: { status: 'IN_PROGRESS', assigneeId },
      });
      if (!changed.count)
        throw new ConflictException(
          'งานนี้มีการรับหรือเปลี่ยนสถานะแล้ว กรุณาโหลดใหม่',
        );
      await tx.ticketEvent.create({
        data: {
          ticketId: id,
          actorUserId: actorId,
          eventType: 'IN_PROGRESS',
          details: `ผู้รับผิดชอบ: ${assignee.fullName}`,
        },
      });
    });
    return this.detail(id);
  }

  async transition(id: string, actorId: string, body: unknown) {
    this.requireId(id);
    const input =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    if (
      Object.keys(input).some(
        (key) => !['status', 'reason', 'resolution', 'assigneeId'].includes(key),
      )
    )
      throw new BadRequestException('ข้อมูลไม่ถูกต้อง');
    const status = input.status;
    if (
      status !== 'IN_PROGRESS' &&
      status !== 'PENDING' &&
      status !== 'SUCCESS' &&
      status !== 'CLOSED'
    )
      throw new BadRequestException('สถานะไม่ถูกต้อง');
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    const resolution =
      typeof input.resolution === 'string' ? input.resolution.trim() : '';
    const assigneeId = input.assigneeId;
    if (assigneeId !== undefined) {
      if (typeof assigneeId !== 'string' || !uuidPattern.test(assigneeId) ||
          !await this.prisma.itUser.findFirst({ where: { id: assigneeId, isActive: true, role: { in: ['ADMIN', 'SUPPORT'] } } }))
        throw new BadRequestException('ผู้รับผิดชอบไม่ถูกต้อง');
    }
    if (status === 'PENDING' && (reason.length < 3 || reason.length > 1000))
      throw new BadRequestException(
        'กรุณาระบุสิ่งที่กำลังรอ (3–1,000 ตัวอักษร)',
      );
    if (
      status === 'SUCCESS' &&
      (resolution.length < 3 || resolution.length > 5000)
    )
      throw new BadRequestException('กรุณาระบุวิธีแก้ไข (3–5,000 ตัวอักษร)');
    await this.prisma.$transaction(async (tx) => {
      const ticket = await tx.ticket.findUnique({ where: { id } });
      if (!ticket) throw new NotFoundException('ไม่พบงานนี้');
      if (!['NOT_REQUIRED', 'APPROVED'].includes(ticket.approvalStatus)) throw new ConflictException('ต้องได้รับการอนุมัติก่อนดำเนินงาน');
      const allowed = {
        IN_PROGRESS: ['NEW_TASK', 'PENDING', 'SUCCESS'],
        PENDING: ['NEW_TASK', 'IN_PROGRESS', 'SUCCESS'],
        SUCCESS: ['NEW_TASK', 'IN_PROGRESS', 'PENDING'],
        CLOSED: ['NEW_TASK', 'IN_PROGRESS', 'PENDING', 'SUCCESS'],
      } as const;
      if (!(allowed[status] as readonly string[]).includes(ticket.status))
        throw new ConflictException('สถานะงานเปลี่ยนไปแล้ว กรุณาโหลดใหม่');
      if (!assigneeId && !ticket.assigneeId)
        throw new ConflictException('กรุณากำหนดผู้รับผิดชอบก่อนเปลี่ยนสถานะ');
      const finalResolution = resolution || ticket.resolution || '';
      if (status === 'CLOSED' && (finalResolution.length < 3 || finalResolution.length > 5000))
        throw new ConflictException('กรุณาบันทึกผลการแก้ไขก่อนปิดเคส');
      const changed = await tx.ticket.updateMany({
        where: { id, status: ticket.status, updatedAt: ticket.updatedAt },
        data: {
          status,
          ...(typeof assigneeId === 'string' ? { assigneeId } : {}),
          pendingReason: status === 'PENDING' ? reason : null,
          ...(status === 'SUCCESS'
            ? { resolution, resolvedAt: new Date() }
            : {}),
          ...(status === 'CLOSED'
            ? { closedAt: new Date(), closedById: actorId, resolution: finalResolution, resolvedAt: ticket.resolvedAt ?? new Date() }
            : {}),
          ...((status === 'IN_PROGRESS' || status === 'PENDING') && ticket.status === 'SUCCESS'
            ? { resolvedAt: null, resolution: null } : {}),
        },
      });
      if (!changed.count)
        throw new ConflictException('สถานะงานเปลี่ยนไปแล้ว กรุณาโหลดใหม่');
      if (typeof assigneeId === 'string' && assigneeId !== ticket.assigneeId) {
        const owner = await tx.itUser.findUnique({ where: { id: assigneeId }, select: { fullName: true } });
        await tx.ticketEvent.create({ data: { ticketId: id, actorUserId: actorId, eventType: 'ASSIGNED', details: `ผู้รับผิดชอบ: ${owner?.fullName ?? assigneeId}` } });
      }
      await tx.ticketEvent.create({
        data: {
          ticketId: id,
          actorUserId: actorId,
          eventType: status,
          details:
            status === 'PENDING'
              ? reason
              : status === 'CLOSED'
                ? finalResolution
              : status === 'SUCCESS'
                ? resolution
                : null,
        },
      });
    });
    return this.detail(id);
  }

  async assign(id: string, actorId: string, body: unknown) {
    this.requireId(id);
    const value = body as { assigneeId?: unknown } | null;
    const assigneeId = value?.assigneeId;
    if (typeof assigneeId !== 'string' || !uuidPattern.test(assigneeId))
      throw new BadRequestException('กรุณาเลือกผู้รับผิดชอบ');
    const user = await this.prisma.itUser.findFirst({ where: { id: assigneeId, isActive: true, role: { in: ['ADMIN', 'SUPPORT'] } } });
    if (!user) throw new BadRequestException('ไม่พบผู้รับผิดชอบ');
    await this.prisma.$transaction(async (tx) => {
      const item = await tx.ticket.findUnique({ where: { id } });
      if (!item) throw new NotFoundException('ไม่พบงานนี้');
      if (item.status === 'CLOSED') throw new ConflictException('เคสนี้ปิดแล้ว');
      if (item.assigneeId === assigneeId) return;
      const updated = await tx.ticket.updateMany({ where: { id, updatedAt: item.updatedAt }, data: { assigneeId } });
      if (!updated.count) throw new ConflictException('ข้อมูลเปลี่ยนแปลง กรุณาโหลดใหม่');
      await tx.ticketEvent.create({ data: { ticketId: id, actorUserId: actorId, eventType: 'ASSIGNED', details: `ผู้รับผิดชอบ: ${user.fullName}` } });
    });
    return this.detail(id);
  }
}
