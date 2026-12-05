import { accountManagementMessage, centralAccountFields, centralAccounts, centrallyManaged, type CentralAccount } from './data-center-accounts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { ItAuthService, safeUser } from './it-auth.service';
import { ItLiveService } from './it-live.service';

export type Actor = { id: string; role: string; departmentId: string | null };
export function admin(user: Actor) {
  if (user.role !== 'ADMIN')
    throw new ForbiddenException('Administrator เท่านั้น');
}
export function operator(user: Actor) {
  if (!['ADMIN', 'SUPPORT'].includes(user.role))
    throw new ForbiddenException(
      'บัญชี Department ดูและสนทนาได้เฉพาะงานของแผนก',
    );
}
export function scope(user: Actor) {
  return user.role === 'DEPARTMENT'
    ? {
        departmentId:
          user.departmentId ?? '00000000-0000-0000-0000-000000000000',
      }
    : {};
}
export function input(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new BadRequestException('ข้อมูลไม่ถูกต้อง');
  return body as Record<string, unknown>;
}
export const chatProfileFields = {
  id: true, fullName: true, role: true, avatarId: true, coverId: true,
  profileBio: true, isActive: true, presence: true, lastSeenAt: true,
} as const;

export function effective<
  T extends { presence: string; lastSeenAt: Date | null },
>(user: T) {
  return {
    ...user,
    presence:
      !user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > 90_000
        ? 'OFFLINE'
        : user.presence,
  };
}
function password(value: unknown) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128)
    throw new BadRequestException('รหัสผ่านต้องมี 10–128 ตัวอักษร');
  return value;
}

@Injectable()
export class ItAccountsService {
  constructor(
    private readonly db: PrismaService,
    private readonly live: ItLiveService,
    private readonly auth: ItAuthService,
  ) {}
  async departments() {
    return this.db.department.findMany({
      where: {
        isActive: true,
        businessUnit: { isActive: true, site: { isActive: true } },
      },
      include: { businessUnit: { include: { site: true } } },
      orderBy: { name: 'asc' },
    });
  }
  async list(user: Actor) {
    if (user.role !== 'MANAGER') admin(user);
    if (centrallyManaged()) {
      const accounts = await centralAccounts<CentralAccount[]>();
      const local = await this.db.itUser.findMany({
        where: { id: { in: accounts.map(({ id }) => id) } },
        select: { ...safeUser, emailNotifications: true },
      });
      const byId = new Map(local.map(row => [row.id, row]));
      return accounts.map((account) => {
        const row = byId.get(account.id);
        return effective({
          avatarId: null, coverId: null, presence: 'OFFLINE', lastSeenAt: null, emailNotifications: false,
          ...row, ...centralAccountFields(account), id: account.id,
        });
      });
    }
    return (
      await this.db.itUser.findMany({
        select: { ...safeUser, isActive: true, emailNotifications: true },
        orderBy: { fullName: 'asc' },
      })
    ).map(effective);
  }
  async directory() {
    return (
      await this.db.itUser.findMany({
        where: { isActive: true },
        select: safeUser,
        orderBy: { fullName: 'asc' },
      })
    ).map(effective);
  }
  async setEmailNotifications(user: Actor, id: string, body: unknown) {
    admin(user);
    const { enabled } = input(body);
    if (typeof enabled !== 'boolean')
      throw new BadRequestException('กรุณาระบุการตั้งค่าแจ้งเตือนทางอีเมล');
    if (centrallyManaged()) {
      const central = (await centralAccounts<CentralAccount[]>()).find((account) => account.id === id);
      if (!central) throw new NotFoundException();
      if (enabled && (!central.isActive || !central.email?.trim() || !['ADMIN', 'SUPPORT'].includes(central.role)))
        throw new BadRequestException('เปิดแจ้งเตือนได้เฉพาะบัญชี IT ที่เปิดใช้งานและมีอีเมล');
      if (enabled) await this.auth.syncCentralAccount(central);
      await this.db.itUser.updateMany({ where: { id }, data: { emailNotifications: enabled } });
      return { emailNotifications: enabled };
    }
    const updated = await this.db.itUser.updateMany({
      where: {
        id,
        ...(enabled ? {
          isActive: true,
          role: { in: ['ADMIN', 'SUPPORT'] },
          email: { not: null },
        } : {}),
      },
      data: { emailNotifications: enabled },
    });
    if (!updated.count) {
      if (!(await this.db.itUser.count({ where: { id } }))) throw new NotFoundException();
      throw new BadRequestException('เปิดแจ้งเตือนได้เฉพาะบัญชี IT ที่เปิดใช้งานและมีอีเมล');
    }
    return { emailNotifications: enabled };
  }
  async create(user: Actor, body: unknown) {
    const b = input(body);
    if (user.role !== 'SUPPORT' || b.role !== 'DEPARTMENT') admin(user);
    const employeeId =
      typeof b.employeeId === 'string' ? b.employeeId.trim().toUpperCase() : '';
    const central = centrallyManaged();
    if ((!central || employeeId) && !/^[A-Z]{2}[0-9]{6}$/.test(employeeId))
      throw new BadRequestException('รหัสพนักงานรูปแบบ TH000000');
    const fields = await this.fields(b, central);
    const username = this.username(b.username, employeeId);
    if (central) {
      const account = await centralAccounts<CentralAccount>('', {
        ...fields, username, employeeId, password: b.password, isActive: true, actorId: user.id,
      });
      return { id: account.id, ...centralAccountFields(account) };
    }
    try {
      return await this.db.itUser.create({
        data: {
          ...fields,
          employeeId,
          username,
          passwordHash: await argon2.hash(password(b.password)),
        },
        select: safeUser,
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException('รหัสพนักงานนี้มีบัญชีแล้ว');
      throw e;
    }
  }
  private async fields(b: Record<string, unknown>, central = false) {
    if (
      typeof b.fullName !== 'string' ||
      !b.fullName.trim() ||
      b.fullName.trim().length > 120
    )
      throw new BadRequestException('กรุณาระบุชื่อไม่เกิน 120 ตัวอักษร');
    if (!['ADMIN', 'SUPPORT', 'DEPARTMENT', 'MANAGER'].includes(String(b.role)))
      throw new BadRequestException('Role ไม่ถูกต้อง');
    const departmentId = typeof b.departmentId === 'string' ? b.departmentId : '';
    if (!central || departmentId || b.role === 'DEPARTMENT') await this.requireDepartment(departmentId);
    const email = typeof b.email === 'string' ? b.email.trim() : '';
    if (b.role === 'MANAGER' && !email) throw new BadRequestException('บัญชี Manager ต้องระบุอีเมล');
    if (!central && b.role === 'MANAGER' && await this.db.itUser.count({ where: { email: { equals: email, mode: 'insensitive' }, role: 'MANAGER', isActive: true, ...(typeof b.id === 'string' ? { id: { not: b.id } } : {}) } }))
      throw new BadRequestException('มีบัญชี Manager ที่ใช้อีเมลนี้แล้ว');
    if (
      (central || email) &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    )
      throw new BadRequestException('อีเมลไม่ถูกต้อง');
    return {
      fullName: b.fullName.trim(),
      email: email || null,
      departmentId: departmentId || null,
      role: b.role as 'ADMIN' | 'SUPPORT' | 'DEPARTMENT' | 'MANAGER',
    };
  }
  private username(value: unknown, employeeId: string) {
    const username =
      typeof value === 'string' && value.trim()
        ? value.trim().toLowerCase()
        : employeeId.toLowerCase();
    if (!/^[a-z0-9._-]{3,50}$/.test(username))
      throw new BadRequestException(
        'Username ต้องมี 3–50 ตัวอักษร (a-z, 0-9, ., _, -)',
      );
    return username;
  }
  private async requireDepartment(id: unknown) {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id) ||
      !(await this.db.department.findFirst({
        where: { id, isActive: true, businessUnit: { isActive: true, site: { isActive: true } } },
        select: { id: true },
      }))) throw new BadRequestException('กรุณาเลือกแผนกที่เปิดใช้งาน');
    return id;
  }

  async setDepartment(user: Actor, id: string, body: unknown) {
    admin(user);
    const departmentId = await this.requireDepartment(input(body).departmentId);
    if (centrallyManaged()) {
      const account = await centralAccounts<CentralAccount>(`/${id}/department`, { departmentId, actorId: user.id });
      return { departmentId: account.departmentId };
    }
    const target = await this.db.itUser.findUnique({ where: { id }, select: { id: true } });
    if (!target) throw new NotFoundException();
    return this.db.itUser.update({
      where: { id },
      data: { departmentId },
      select: { departmentId: true },
    });
  }

  async update(user: Actor, id: string, body: unknown) {
    if (centrallyManaged()) throw new ForbiddenException(accountManagementMessage);
    admin(user);
    const b = input(body);
    const target = await this.db.itUser.findUnique({ where: { id } });
    if (!target) throw new NotFoundException();
    const fields = await this.fields({ ...b, id });
    const username = this.username(
      b.username ?? target.username,
      typeof b.employeeId === 'string'
        ? b.employeeId
        : (target.employeeId ?? 'legacy'),
    );
    if (id === user.id && (fields.role !== 'ADMIN' || b.isActive === false))
      throw new BadRequestException('ไม่สามารถลดสิทธิ์หรือปิดบัญชีตนเอง');
    return this.db.$transaction(async (tx) => {
      const result = await tx.itUser.update({
        where: { id },
        data: {
          ...fields,
          username,
          ...(typeof b.isActive === 'boolean' ? { isActive: b.isActive } : {}),
          ...(!fields.email || b.isActive === false || !['ADMIN', 'SUPPORT'].includes(fields.role)
            ? { emailNotifications: false } : {}),
        },
        select: safeUser,
      });
      await tx.itSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return result;
    });
  }
  async resetPassword(user: Actor, id: string, body: unknown) {
    if (centrallyManaged()) throw new ForbiddenException(accountManagementMessage);
    const b = input(body);
    if (id !== user.id) admin(user);
    const target = await this.db.itUser.findUnique({ where: { id } });
    if (!target) throw new NotFoundException();
    if (
      id === user.id &&
      (typeof b.currentPassword !== 'string' ||
        b.currentPassword.length > 128 ||
        !(await argon2.verify(target.passwordHash, b.currentPassword)))
    )
      throw new BadRequestException('รหัสผ่านปัจจุบันไม่ถูกต้อง');
    const hash = await argon2.hash(password(b.password));
    await this.db.$transaction([
      this.db.itUser.update({ where: { id }, data: { passwordHash: hash } }),
      this.db.itSession.updateMany({
        where: { userId: id },
        data: { revokedAt: new Date() },
      }),
    ]);
    return { ok: true };
  }
  async profile(user: Actor, body: unknown) {
    if (user.role === 'MANAGER') throw new ForbiddenException('Manager มีสิทธิ์อ่านและอนุมัติเท่านั้น');
    const b = input(body);
    const data: {
      fullName?: string;
      presence?: string;
      avatarId?: string | null;
      coverId?: string | null;
      profileBio?: string | null;
      lastSeenAt: Date;
    } = { lastSeenAt: new Date() };
    if (b.profileBio !== undefined) {
      if (typeof b.profileBio !== 'string' || b.profileBio.length > 180)
        throw new BadRequestException('ข้อความแนะนำตัวต้องไม่เกิน 180 ตัวอักษร');
      data.profileBio = b.profileBio.trim() || null;
    }
    if (b.fullName !== undefined) {
      if (centrallyManaged()) throw new ForbiddenException(accountManagementMessage);
      if (
        typeof b.fullName !== 'string' ||
        !b.fullName.trim() ||
        b.fullName.length > 120
      )
        throw new BadRequestException('ชื่อไม่ถูกต้อง');
      data.fullName = b.fullName.trim();
    }
    if (b.presence !== undefined) {
      if (!['ONLINE', 'AWAY', 'OFFLINE'].includes(String(b.presence)))
        throw new BadRequestException('สถานะไม่ถูกต้อง');
      data.presence = String(b.presence);
    }
    for (const [field, label] of [
      ['avatarId', 'รูปโปรไฟล์'],
      ['coverId', 'รูปหน้าปก'],
    ] as const) {
      if (b[field] === undefined) continue;
      if (
        b[field] !== null &&
        (typeof b[field] !== 'string' ||
          !/^[0-9a-f-]{36}$/i.test(b[field]) ||
          !(await this.db.itImage.findFirst({
            where: {
              id: b[field],
              ownerId: user.id,
              mime: { in: ['image/png', 'image/jpeg', 'image/webp'] },
            },
          })))
      )
        throw new BadRequestException(`${label}ไม่ถูกต้อง`);
      data[field] = b[field] as string | null;
    }
    const result = {
      user: await this.db.itUser.update({
        where: { id: user.id },
        data,
        select: safeUser,
      }),
    };
    this.live.presence();
    return result;
  }
  async heartbeat(user: Actor) {
    await this.db.itUser.update({
      where: { id: user.id },
      data: { lastSeenAt: new Date() },
    });
    this.live.presence();
    return { ok: true };
  }
  async room(user: Actor, ticketId?: string) {
    if (!ticketId) {
      if (user.role === 'MANAGER') return;
      operator(user);
      return;
    }
    if (!/^[0-9a-f-]{36}$/i.test(ticketId))
      throw new BadRequestException('รหัสงานไม่ถูกต้อง');
    if (
      !(await this.db.ticket.findFirst({
        where: { id: ticketId, ...scope(user) },
      }))
    )
      throw new NotFoundException('ไม่พบงานนี้');
  }
  async chat(user: Actor, ticketId?: string) {
    await this.room(user, ticketId);
    const messages = await this.db.itChatMessage.findMany({
      where: { ticketId: ticketId || null },
      take: 100,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        user: { select: safeUser },
        reads: true,
        image: { select: { id: true, mime: true, fileName: true } },
      },
    });
    const readers = await this.db.itUser.findMany({
      where: {
        id: {
          in: [
            ...new Set(messages.flatMap((m) => m.reads.map((r) => r.userId))),
          ],
        },
      },
      select: { id: true, fullName: true },
    });
    const guests = ticketId
      ? await this.db.ticketGuestMessage.findMany({
          where: { ticketId },
          take: 100,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          include: {
            attachment: { select: { id: true, mime: true, fileName: true } },
            sender: { select: chatProfileFields },
          },
        })
      : [];
    return {
      guestsOnline: ticketId ? this.live.guestCount(ticketId) : 0,
      messages: [
        ...messages.map((m) => ({
          ...m,
          user: effective(m.user),
          reads: m.reads.map((r) => ({
            ...r,
            fullName:
              readers.find((u) => u.id === r.userId)?.fullName ?? 'Account',
          })),
        })),
        ...guests.map((m) => ({
          id: m.id,
          message: m.message,
          createdAt: m.createdAt,
          imageId: m.attachment?.id ?? null,
          image: m.attachment,
          reads: [],
          isGuest: true,
          hasProfile: Boolean(m.sender?.isActive),
          user: m.sender?.isActive ? { ...effective(m.sender), username: '', fullName: m.senderName } : {
            id: `guest:${m.id}`,
            username: '',
            fullName: m.senderName,
            role: 'DEPARTMENT',
            presence: 'OFFLINE',
          },
        })),
      ]
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        )
        .slice(-100),
    };
  }
  async send(user: Actor, body: unknown) {
    if (user.role === 'MANAGER') throw new ForbiddenException('Manager มีสิทธิ์อ่านและอนุมัติเท่านั้น');
    const b = input(body);
    if (
      b.imageId !== undefined &&
      (typeof b.imageId !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.imageId))
    )
      throw new BadRequestException('ไฟล์แนบไม่ถูกต้อง');
    if (b.ticketId !== undefined && typeof b.ticketId !== 'string')
      throw new BadRequestException('รหัสงานไม่ถูกต้อง');
    const ticketId = typeof b.ticketId === 'string' ? b.ticketId : undefined;
    await this.room(user, ticketId);
    const message = typeof b.message === 'string' ? b.message.trim() : '';
    if (message.length > 1000 || (!message && !b.imageId))
      throw new BadRequestException('กรุณาระบุข้อความหรือรูปภาพ');
    const imageId = typeof b.imageId === 'string' ? b.imageId : null;
    if (
      imageId &&
      !(await this.db.itImage.findFirst({
        where: { id: imageId, ownerId: user.id },
      }))
    )
      throw new BadRequestException('รูปไม่ถูกต้อง');
    if (
      (await this.db.itChatMessage.count({
        where: {
          userId: user.id,
          createdAt: { gte: new Date(Date.now() - 60_000) },
        },
      })) >= 60
    )
      throw new BadRequestException('ส่งข้อความถี่เกินไป');
    try {
      const created = await this.db.itChatMessage.create({
        data: { userId: user.id, message, ticketId, imageId },
        include: {
          user: { select: safeUser },
          reads: true,
          image: { select: { id: true, mime: true, fileName: true } },
        },
      });
      const mentions = [...message.matchAll(/@([a-z0-9._-]{3,50})/gi)].map(
        (match) => match[1].toLowerCase(),
      );
      this.live.chat(ticketId ?? 'team', user.id, mentions);
      return created;
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException('รูปนี้ถูกส่งแล้ว');
      throw e;
    }
  }
  async read(user: Actor, body: unknown) {
    const b = input(body);
    const ticketId = typeof b.ticketId === 'string' ? b.ticketId : undefined;
    await this.room(user, ticketId);
    if (
      !Array.isArray(b.ids) ||
      b.ids.length > 100 ||
      b.ids.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))
    )
      throw new BadRequestException();
    const messages = await this.db.itChatMessage.findMany({
      where: {
        id: { in: b.ids as string[] },
        ticketId: ticketId || null,
        userId: { not: user.id },
      },
      select: { id: true },
    });
    await this.db.itChatRead.createMany({
      data: messages.map((m) => ({ messageId: m.id, userId: user.id })),
      skipDuplicates: true,
    });
    const guests = ticketId && user.role !== 'DEPARTMENT'
      ? await this.db.ticketGuestMessage.findMany({
          where: { ticketId, id: { in: b.ids as string[] } },
          select: { id: true },
        })
      : [];
    if (guests.length) {
      await this.db.ticketGuestRead.createMany({
        data: guests.map((m) => ({ messageId: m.id, userId: user.id })),
        skipDuplicates: true,
      });
    }
    if (messages.length || guests.length)
      this.live.chat(ticketId ?? 'team', user.id, [], 'read');
    return { ok: true };
  }
  async uploadChatAttachment(
    user: Actor,
    file?: { buffer: Buffer; size: number; originalname: string },
  ) {
    if (user.role === 'MANAGER') throw new ForbiddenException('Manager มีสิทธิ์อ่านและอนุมัติเท่านั้น');
    if (!file || !file.size || file.size > 20 * 1024 * 1024)
      throw new BadRequestException('ไฟล์ต้องมีขนาดไม่เกิน 20 MB');
    const name =
      file.originalname
        .split(/[\\/]/)
        .pop()
        ?.replace(/[\p{Cc}]/gu, '')
        .trim()
        .slice(0, 255) || 'attachment';
    const b = file.buffer;
    const mime = b
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? 'image/png'
      : b[0] === 255 && b[1] === 216 && b[2] === 255
        ? 'image/jpeg'
        : b.toString('ascii', 0, 4) === 'RIFF' &&
            b.toString('ascii', 8, 12) === 'WEBP'
          ? 'image/webp'
          : 'application/octet-stream';
    if (
      (await this.db.itImage.count({
        where: {
          ownerId: user.id,
          createdAt: { gte: new Date(Date.now() - 3600_000) },
        },
      })) >= 30
    )
      throw new BadRequestException('อัปโหลดได้สูงสุด 30 ไฟล์ต่อชั่วโมง');
    return this.db.itImage.create({
      data: { ownerId: user.id, mime, fileName: name, data: new Uint8Array(b) },
      select: { id: true, mime: true, fileName: true },
    });
  }
  async upload(user: Actor, file?: { buffer: Buffer; size: number }) {
    if (user.role === 'MANAGER') throw new ForbiddenException('Manager มีสิทธิ์อ่านและอนุมัติเท่านั้น');
    if (!file || file.size > 8 * 1024 * 1024 || !file.size)
      throw new BadRequestException('รูปต้องมีขนาดไม่เกิน 8 MB');
    const b = file.buffer;
    const mime = b
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? 'image/png'
      : b[0] === 255 && b[1] === 216 && b[2] === 255
        ? 'image/jpeg'
        : b.toString('ascii', 0, 4) === 'RIFF' &&
            b.toString('ascii', 8, 12) === 'WEBP'
          ? 'image/webp'
          : null;
    if (!mime)
      throw new BadRequestException('รองรับ JPG, PNG และ WebP เท่านั้น');
    if (
      (await this.db.itImage.count({
        where: {
          ownerId: user.id,
          createdAt: { gte: new Date(Date.now() - 3600_000) },
        },
      })) >= 30
    )
      throw new BadRequestException('อัปโหลดได้สูงสุด 30 รูปต่อชั่วโมง');
    return this.db.itImage.create({
      data: { ownerId: user.id, mime, data: new Uint8Array(b) },
      select: { id: true },
    });
  }
  async image(user: Actor, id: string) {
    const item = await this.db.itImage.findUnique({ where: { id } });
    if (!item) throw new NotFoundException();
    if (
      item.ownerId !== user.id &&
      !(await this.db.itUser.findFirst({
        where: { OR: [{ avatarId: id }, { coverId: id }], isActive: true },
      }))
    ) {
      const message = await this.db.itChatMessage.findFirst({
        where: { imageId: id },
      });
      if (!message) throw new NotFoundException();
      await this.room(user, message.ticketId ?? undefined);
    }
    return item;
  }
}
