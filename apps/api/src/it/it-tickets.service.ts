import { readReactionKind, saveTicketReaction } from './ticket-reactions';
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
      coverId: true,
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

  async state(user: Actor) {
    return Promise.all(['CDC', 'HDC'].map(async (site) => {
      const where: Prisma.TicketWhereInput = {
        ...scope(user),
        assigneeId: { not: null },
        department: { businessUnit: { site: { name: site } } },
      };
      const statusGroups = this.prisma.ticket.groupBy({
        where,
        by: ['status'],
        _count: { _all: true },
      });
      const assigneeGroups = this.prisma.ticket.groupBy({
        where: {
          ...where,
          assignee: { role: { in: ['ADMIN', 'SUPPORT'] } },
          OR: [
            { status: 'SUCCESS' },
            { status: 'CLOSED', events: { some: { eventType: 'SUCCESS' } } },
          ],
        },
        by: ['assigneeId'],
        _count: { _all: true },
      });
      const [byStatus, byAssignee] = await this.prisma.$transaction([statusGroups, assigneeGroups]);
      const staff = await this.prisma.itUser.findMany({
        where: { id: { in: byAssignee.flatMap(({ assigneeId }) => assigneeId ? [assigneeId] : []) } },
        select: { id: true, fullName: true },
      });
      const names = new Map(staff.map(({ id, fullName }) => [id, fullName]));
      const leaderboard = byAssignee.flatMap(({ assigneeId, _count }) => {
        const fullName = assigneeId ? names.get(assigneeId) : undefined;
        return assigneeId && fullName ? [{ id: assigneeId, fullName, successCount: _count._all }] : [];
      }).sort((a, b) => b.successCount - a.successCount || a.fullName.localeCompare(b.fullName, 'th'));
      let rank = 0;
      const ranking = leaderboard.map((person, index) => {
        if (leaderboard[index - 1]?.successCount !== person.successCount) rank = index + 1;
        return { ...person, rank };
      });
      return {
        site,
        counts: Object.fromEntries(statuses.map((status) => [
          status, byStatus.find((group) => group.status === status)?._count._all ?? 0,
        ])),
        assignedTotal: byStatus.reduce((total, row) => total + row._count._all, 0),
        ranking,
      };
    }));
  }

  async slaSummary(user: Actor, now = new Date()) {
    const configured = Number(process.env.SLA_TARGET_MINUTES ?? 1440);
    const targetMinutes = Number.isSafeInteger(configured) && configured > 0 && configured <= 525_600 ? configured : 1440;
    const from = new Date(now.getTime() - 30 * 86_400_000);
    const departmentId = scope(user).departmentId ?? null;
    const metricsQuery = this.prisma.$queryRaw<{
      kind: 'site' | 'staff'; username: string | null; fullName: string | null;
      site: string; total: number; completed: number; met: number; missed: number;
      open: number; openOverdue: number; excluded: number;
      medianMinutes: number | null;
    }[]>(Prisma.sql`
      WITH cohort AS (
        SELECT s.name AS site, t.assignee_id, t.status, t.approval_status, t.created_at,
          COALESCE(first_success.at, CASE WHEN t.status = 'SUCCESS' THEN t.resolved_at END) AS succeeded_at
        FROM tickets t
        JOIN departments d ON d.id = t.department_id
        JOIN business_units bu ON bu.id = d.business_unit_id
        JOIN sites s ON s.id = bu.site_id
        LEFT JOIN LATERAL (
          SELECT MIN(te.created_at) AS at FROM ticket_events te
          WHERE te.ticket_id = t.id AND te.event_type = 'SUCCESS' AND te.created_at <= ${now}
        ) first_success ON true
        WHERE t.created_at >= ${from} AND t.created_at <= ${now}
          AND (${departmentId}::uuid IS NULL OR t.department_id = ${departmentId}::uuid)
      ), timed AS (
        SELECT *, EXTRACT(EPOCH FROM (succeeded_at - created_at)) / 60 AS minutes,
          EXTRACT(EPOCH FROM (${now} - created_at)) / 60 AS age
        FROM cohort
      )
      SELECT CASE WHEN GROUPING(site) = 0 THEN 'site' ELSE 'staff' END AS kind,
        site, u.username, u.full_name AS "fullName", COUNT(*)::int AS total,
        COUNT(minutes)::int AS completed,
        COUNT(*) FILTER (WHERE minutes <= ${targetMinutes})::int AS met,
        COUNT(*) FILTER (WHERE minutes > ${targetMinutes})::int AS missed,
        COUNT(*) FILTER (WHERE minutes IS NULL AND status <> 'CLOSED' AND approval_status <> 'REJECTED')::int AS open,
        COUNT(*) FILTER (WHERE minutes IS NULL AND status <> 'CLOSED' AND approval_status <> 'REJECTED' AND age > ${targetMinutes})::int AS "openOverdue",
        COUNT(*) FILTER (WHERE minutes IS NULL AND (status = 'CLOSED' OR approval_status = 'REJECTED'))::int AS excluded,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY minutes)::float8 AS "medianMinutes"
      FROM timed
      LEFT JOIN it_users u ON u.id = timed.assignee_id
      GROUP BY GROUPING SETS ((site), (timed.assignee_id, u.username, u.full_name))
      ORDER BY site, COUNT(minutes) DESC, COUNT(*) DESC, u.username
    `);
    const chartQuery = this.prisma.$queryRaw<{
      kind: 'day' | 'department' | 'category' | 'issue'; name: string; key: string | null; count: number;
      path: { name: string; key: string }[] | null;
    }[]>`
      WITH RECURSIVE category_roots AS (
        SELECT id, key AS root_key, name AS root_name,
          jsonb_build_array(jsonb_build_object('name', name, 'key', key)) AS path
        FROM categories WHERE parent_id IS NULL
        UNION ALL
        SELECT c.id, r.root_key, r.root_name,
          r.path || jsonb_build_array(jsonb_build_object('name', c.name, 'key', c.key))
        FROM categories c JOIN category_roots r ON r.id = c.parent_id
      ), opened AS (
        SELECT created_at, department_id, category_id FROM tickets
        WHERE created_at >= ${from} AND created_at <= ${now}
          AND (${departmentId}::uuid IS NULL OR department_id = ${departmentId}::uuid)
      )
      SELECT 'day' AS kind,
        to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS name,
        NULL::text AS key, COUNT(*)::int AS count, NULL::jsonb AS path
      FROM opened GROUP BY 2
      UNION ALL
      SELECT 'department', d.name, NULL::text, COUNT(*)::int, NULL::jsonb
      FROM opened o
      JOIN departments d ON d.id = o.department_id
      GROUP BY d.name
      UNION ALL
      SELECT 'category', COALESCE(r.root_name, 'Other categories'), r.root_key, COUNT(*)::int, NULL::jsonb
      FROM opened o LEFT JOIN category_roots r ON r.id = o.category_id
      GROUP BY 2, 3
      UNION ALL
      SELECT 'issue', COALESCE(c.name, 'Uncategorized'), c.key, COUNT(*)::int,
        COALESCE(r.path, jsonb_build_array(jsonb_build_object('name', COALESCE(c.name, 'Uncategorized'), 'key', c.key)))
      FROM opened o
      LEFT JOIN categories c ON c.id = o.category_id
      LEFT JOIN category_roots r ON r.id = o.category_id
      GROUP BY 2, 3, 5
    `;
    const [metrics, groups] = await this.prisma.$transaction([metricsQuery, chartQuery], {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
    const dayCounts = new Map(groups.filter((group) => group.kind === 'day').map(({ name, count }) => [name, count]));
    const firstDay = new Date(from.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const lastDay = new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
    const day = new Date(`${firstDay}T00:00:00Z`);
    const days = [];
    for (let date = firstDay; date <= lastDay; date = day.toISOString().slice(0, 10)) {
      days.push({ date, count: dayCounts.get(date) ?? 0 });
      day.setUTCDate(day.getUTCDate() + 1);
    }
    return {
      from: from.toISOString(), to: now.toISOString(), targetMinutes, days,
      sites: metrics.filter(({ kind }) => kind === 'site')
        .map(({ site, total, completed, met, missed, open, openOverdue, excluded, medianMinutes }) =>
          ({ site, total, completed, met, missed, open, openOverdue, excluded, medianMinutes })),
      staff: user.role === 'DEPARTMENT' ? null : metrics.filter(({ kind }) => kind === 'staff')
        .map(({ username, fullName, total, completed, met, missed, open, openOverdue, excluded, medianMinutes }) =>
          ({ username, fullName, total, completed, met, missed, open, openOverdue, excluded, medianMinutes })),
      departments: groups.filter((group) => group.kind === 'department')
        .map(({ name, count }) => ({ name, count })),
      categories: groups.filter((group) => group.kind === 'category').map(({ name, key, count }) => ({ name, key, count })),
      issues: groups.filter(({ kind }) => kind === 'issue')
        .map(({ path, count }) => ({ path: path ?? [], count })),
    };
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
      select: { id: true, name: true },
    }) : [];
    const namesById = new Map(departmentRows.map(({ id, name }) => [id, name]));
    const countsByName = new Map<string, number>();
    for (const { departmentId, _count } of departments) {
      const name = namesById.get(departmentId) ?? 'ไม่ระบุแผนก';
      countsByName.set(name, (countsByName.get(name) ?? 0) + _count._all);
    }
    const departmentData = [...countsByName].map(([name, count]) => ({ name, count }));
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
    return { total, departments: departmentData, categories: bars };
  }

  async ticketHeatmap(month: unknown, user: Actor) {
    if (typeof month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))
      throw new BadRequestException('เดือนต้องอยู่ในรูปแบบ YYYY-MM');
    const [year, monthNumber] = month.split('-').map(Number);
    const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const nextMonth = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
    const start = new Date(`${month}-01T00:00:00+07:00`);
    const end = new Date(`${nextMonth}T00:00:00+07:00`);
    const departmentId = scope(user).departmentId ?? null;
    const rows = await this.prisma.$queryRaw<{ date: string; count: number }[]>`
      SELECT to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
      FROM tickets
      WHERE created_at >= ${start} AND created_at < ${end}
        AND (${departmentId}::uuid IS NULL OR department_id = ${departmentId}::uuid)
      GROUP BY 1
    `;
    const byDate = new Map(rows.map(({ date, count }) => [date, count]));
    return {
      month,
      days: Array.from({ length: dayCount }, (_, index) => {
        const date = `${month}-${String(index + 1).padStart(2, '0')}`;
        return { date, count: byDate.get(date) ?? 0 };
      }),
    };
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

  private listFilter(
    statusInput: unknown,
    searchInput: unknown,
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
    return { where, direction: sort === 'oldest' ? 'asc' as const : 'desc' as const };
  }

  async exportCsv(
    status: unknown, search: unknown, user: Actor,
    filters: { sort?: unknown; departmentId?: unknown; assigneeId?: unknown; priority?: unknown },
  ) {
    const { where, direction } = this.listFilter(status, search, user, filters);
    const batchSize = 250;
    const load = (after?: { id: string; createdAt: Date }) => {
      const comparison = direction === 'asc' ? 'gt' : 'lt';
      return this.prisma.ticket.findMany({
        where: after ? { AND: [where, { OR: [
          { createdAt: { [comparison]: after.createdAt } },
          { createdAt: after.createdAt, id: { [comparison]: after.id } },
        ] }] } : where,
        orderBy: [{ createdAt: direction }, { id: direction }],
        take: batchSize,
        select: {
          id: true, ticketNumber: true, title: true, description: true, status: true,
          requesterName: true, approvalStatus: true, pendingReason: true, resolution: true,
          createdAt: true, resolvedAt: true, closedAt: true,
          category: { select: { name: true } },
          assignee: { select: { fullName: true } },
          department: { select: {
            name: true,
            businessUnit: { select: { name: true, site: { select: { name: true } } } },
          } },
        },
      });
    };
    const first = await load();
    const row = (values: (string | null | undefined)[]) => values.map((value) => {
      const text = value ?? '';
      const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(text) ? "'" + text : text;
      return '"' + safe.replace(/"/g, '""') + '"';
    }).join(',') + '\r\n';
    return (async function* () {
      yield '\uFEFF' + row([
        'Ticket', 'Subject', 'Description', 'Status', 'Approval status', 'Site', 'Business unit', 'Department',
        'Category', 'Requester', 'Assignee', 'Created at (UTC)', 'Resolved at (UTC)', 'Closed at (UTC)',
        'Pending reason', 'Resolution',
      ]);
      let batch = first;
      while (batch.length) {
        for (const ticket of batch) {
          const { department } = ticket;
          yield row([
            ticket.ticketNumber, ticket.title, ticket.description, ticket.status, ticket.approvalStatus,
            department.businessUnit.site.name, department.businessUnit.name, department.name,
            ticket.category.name, ticket.requesterName, ticket.assignee?.fullName,
            ticket.createdAt.toISOString(), ticket.resolvedAt?.toISOString(), ticket.closedAt?.toISOString(),
            ticket.pendingReason, ticket.resolution,
          ]);
        }
        const last = batch.at(-1);
        if (batch.length < batchSize || !last) break;
        batch = await load(last);
      }
    })();
  }

  async list(
    statusInput: unknown, searchInput: unknown, pageInput: unknown, user: Actor,
    filters: { sort?: unknown; departmentId?: unknown; assigneeId?: unknown; priority?: unknown } = {},
  ) {
    const { where, direction } = this.listFilter(statusInput, searchInput, user, filters);
    const page = pageInput === undefined ? 1 : Number(pageInput);
    if (!Number.isInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('หน้าไม่ถูกต้อง');
    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        take: 20,
        skip: (page - 1) * 20,
        orderBy: [{ createdAt: direction }, { id: direction }],
        include: {
          ...ticketInclude,
          events: {
            where: { eventType: 'SUCCESS' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true },
          },
        },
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
    return {
      items: items.map(({ events, ...item }) => ({
        ...item,
        succeededAt: item.status === 'SUCCESS' ? item.resolvedAt ?? events[0]?.createdAt ?? null
          : item.status === 'CLOSED' ? events[0]?.createdAt ?? null : null,
        unreadMessageCount: unread.get(item.id) ?? 0,
      })),
      total,
      page,
      pageSize: 20,
    };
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
        reactions: {
          where: { user: { isActive: true } },
          orderBy: { userId: 'asc' },
          select: { kind: true, user: { select: { id: true, fullName: true, avatarId: true } } },
        },
      },
    });
    if (!ticket) throw new NotFoundException('ไม่พบงานนี้');
    const categories = await this.prisma.category.findMany({
      select: { id: true, name: true, key: true, parentId: true },
    });
    const byId = new Map(categories.map((category) => [category.id, category]));
    const categorySegments: { name: string; key: string }[] = [];
    const seen = new Set<string>();
    let categoryId: string | null = ticket.categoryId;
    while (categoryId && byId.has(categoryId) && !seen.has(categoryId)) {
      seen.add(categoryId);
      const category: (typeof categories)[number] = byId.get(categoryId)!;
      categorySegments.unshift({ name: category.name, key: category.key });
      categoryId = category.parentId;
    }
    return { ...ticket, categorySegments, categoryPath: categorySegments.map(({ name }) => name).join(' / ') };
  }

  react(id: string, user: Actor, body: unknown) {
    return saveTicketReaction(this.prisma, id, user.id, readReactionKind(body));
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
        IN_PROGRESS: ['NEW_TASK', 'PENDING'],
        PENDING: ['NEW_TASK', 'IN_PROGRESS'],
        SUCCESS: ['NEW_TASK', 'IN_PROGRESS', 'PENDING'],
        CLOSED: ['SUCCESS'],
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
            ? { closedAt: new Date(), closedById: actorId, resolution: finalResolution }
            : {}),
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
