import { HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { centralAccountFields, centralAccounts, centrallyManaged, type CentralAccount } from './data-center-accounts';
import type { IncomingMessage } from 'node:http';
import { PrismaService } from '../prisma/prisma.service';

const cookieName = 'cjl_it_session';
const sessionMs = 24 * 60 * 60 * 1000;
const userSessionMs = 7 * sessionMs;
const userCookieName = 'cjl_user_session';
const jwtAlgorithm = 'HS256';
export const safeUser = { id: true, username: true, fullName: true, role: true, employeeId: true, email: true, departmentId: true, avatarId: true, coverId: true, presence: true, lastSeenAt: true, profileBio: true } as const;

function canAccessUserPortal(role: CentralAccount['role']) {
  return role === 'DEPARTMENT' || role === 'ADMIN';
}

@Injectable()
export class ItAuthService {
  private readonly logger = new Logger(ItAuthService.name);
  private accountTimer?: ReturnType<typeof setInterval>;
  private syncing?: Promise<void>;
  private attempts = new Map<string, { count: number; until: number }>();
  constructor(private readonly prisma: PrismaService) {}

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private secret() {
    return process.env.IT_JWT_SECRET || 'cjl-ticket-local-development-jwt-secret-change-me';
  }

  private signJwt(userId: string, sessionId: string, expiresAt: Date, revision?: number, userMode = false) {
    const header = Buffer.from(JSON.stringify({ alg: jwtAlgorithm, typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: userId, sid: sessionId, revision, aud: userMode ? 'user' : undefined, iat: Math.floor(Date.now() / 1000), exp: Math.floor(expiresAt.getTime() / 1000) })).toString('base64url');
    const input = `${header}.${payload}`;
    const signature = createHmac('sha256', this.secret()).update(input).digest('base64url');
    return `${input}.${signature}`;
  }

  private verifyJwt(token: string) {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return null;
    const [header, payload, signature] = parts;
    try {
      const parsedHeader = JSON.parse(Buffer.from(header, 'base64url').toString('utf8')) as { alg?: string; typ?: string };
      const parsedPayload = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown; sid?: unknown; exp?: unknown; revision?: unknown; aud?: unknown };
      if (parsedHeader.alg !== jwtAlgorithm || parsedHeader.typ !== 'JWT' || typeof parsedPayload.sub !== 'string' || typeof parsedPayload.sid !== 'string' || typeof parsedPayload.exp !== 'number' || parsedPayload.exp <= Math.floor(Date.now() / 1000)) return null;
      const expected = Buffer.from(createHmac('sha256', this.secret()).update(`${header}.${payload}`).digest('base64url'));
      const actual = Buffer.from(signature);
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
      return parsedPayload;
    } catch { return null; }
  }

  private limit(client: string) {
    const now = Date.now();
    const current = this.attempts.get(client);
    if (current && current.until > now && current.count >= 10)
      throw new HttpException('ลองเข้าสู่ระบบอีกครั้งในภายหลัง', HttpStatus.TOO_MANY_REQUESTS);
    this.attempts.set(client, { count: current && current.until > now ? current.count + 1 : 1, until: now + 15 * 60_000 });
    if (this.attempts.size > 10000) this.attempts.delete(this.attempts.keys().next().value!);
  }

  async login(body: unknown, client: string, userMode = false) {
    this.limit(client);
    const input = body && typeof body === 'object' ? body as Record<string, unknown> : {};
    const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
    const password = input.password;
    if (!/^[a-z0-9._-]{3,50}$/.test(username) || typeof password !== 'string' || password.length < 1 || password.length > 256)
      throw new UnauthorizedException('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    const central = centrallyManaged() ? await centralAccounts<CentralAccount>('/login', { username, password }) : null;
    const user = central
      ? await this.syncCentralAccount(central)
      : await this.prisma.itUser.findUnique({ where: { username } });
    if (!user || !user.isActive || (!central && !(await argon2.verify(user.passwordHash, password))))
      throw new UnauthorizedException('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    if (userMode && !canAccessUserPortal(user.role))
      throw new UnauthorizedException('บัญชีนี้ไม่มีสิทธิ์เข้าสู่ระบบผู้ใช้งาน');
    const expiresAt = new Date(Date.now() + (userMode ? userSessionMs : sessionMs));
    const session = await this.prisma.itSession.create({ data: { userId: user.id, tokenHash: this.hash(randomBytes(32).toString('base64url')), expiresAt } });
    const token = this.signJwt(user.id, session.id, expiresAt, central?.revision, userMode);
    await this.prisma.itSession.update({ where: { id: session.id }, data: { tokenHash: this.hash(token) } });
    this.attempts.delete(client);
    await this.prisma.itUser.update({ where: { id: user.id }, data: { lastSeenAt: new Date(), presence: 'ONLINE' } });
    return { token, user: { id: user.id, username: user.username, fullName: user.fullName, role: user.role } };
  }

  async requireUser(request: IncomingMessage, userMode = false) {
    const name = userMode ? userCookieName : cookieName;
    const cookie = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
    const token = cookie?.slice(name.length + 1);
    const rawToken = token;
    const claims = rawToken ? this.verifyJwt(rawToken) : null;
    if (!rawToken || !claims || claims.aud !== (userMode ? 'user' : undefined)) throw new UnauthorizedException('กรุณาเข้าสู่ระบบ');
    const session = await this.prisma.itSession.findUnique({ where: { tokenHash: this.hash(rawToken) }, include: { user: { select: { ...safeUser, isActive: true } } } });
    if (!session || session.id !== claims.sid || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= new Date())
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบ');
    if (centrallyManaged()) {
      if (!Number.isInteger(claims.revision)) throw new UnauthorizedException('กรุณาเข้าสู่ระบบใหม่');
      const central = await centralAccounts<CentralAccount>('/' + session.userId);
      if (!central.isActive || central.revision !== claims.revision || (userMode && !canAccessUserPortal(central.role))) throw new UnauthorizedException('กรุณาเข้าสู่ระบบใหม่');
      return { user: { ...session.user, ...centralAccountFields(central) }, sessionId: session.id };
    }
    if (!session.user.isActive || claims.revision !== undefined || (userMode && !canAccessUserPortal(session.user.role))) throw new UnauthorizedException('กรุณาเข้าสู่ระบบใหม่');
    return { user: session.user, sessionId: session.id };
  }

  onModuleInit() {
    if (!centrallyManaged()) return;
    const refresh = () => {
      if (this.syncing) return;
      this.syncing = this.syncCentralAccounts()
        .catch(() => this.logger.warn('Unable to refresh the Data Center account directory'))
        .finally(() => { this.syncing = undefined; });
    };
    refresh();
    this.accountTimer = setInterval(refresh, 15_000);
    this.accountTimer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.accountTimer);
    await this.syncing;
  }

  private async syncCentralAccounts() {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(338801)`;
      const accounts = await centralAccounts<CentralAccount[]>();
      const existing = await tx.itUser.findMany({
        select: { ...safeUser, isActive: true },
      });
      const byId = new Map(existing.map(row => [row.id, row]));
      const centralIds = new Set(accounts.map(row => row.id));
      const names = new Map(accounts.map(row => [row.username, row.id]));
      const employees = new Map(accounts.filter(row => row.employeeId).map(row => [row.employeeId, row.id]));
      for (const row of existing) {
        const rename = names.has(row.username) && names.get(row.username) !== row.id;
        const releaseEmployee = employees.has(row.employeeId) && employees.get(row.employeeId) !== row.id;
        const deactivate = row.isActive && !centralIds.has(row.id);
        if (rename || releaseEmployee || deactivate) {
          await tx.itUser.update({ where: { id: row.id }, data: {
            ...(rename && { username: 'central~' + row.id }),
            ...(releaseEmployee && { employeeId: null }),
            ...(deactivate && { isActive: false }),
          } });
        }
      }
      for (const central of accounts) {
        const { id } = central;
        const account = centralAccountFields(central);
        const local = byId.get(id);
        if (local && Object.entries(account).every(([key, value]) => local[key as keyof typeof local] === value)) continue;
        await tx.itUser.upsert({
          where: { id },
          create: { id, ...account, passwordHash: 'managed-by-data-center', presence: 'OFFLINE' },
          update: account,
        });
      }
    }, { timeout: 12_000 });
  }

  async syncCentralAccount(central: CentralAccount) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(338801)`;
      const current = await centralAccounts<CentralAccount>('/' + central.id);
      if (!current.isActive || current.revision !== central.revision) throw new UnauthorizedException('กรุณาเข้าสู่ระบบใหม่');
      const { id } = current;
      const account = centralAccountFields(current);
      const conflicts = await tx.itUser.findMany({
        where: { id: { not: id }, OR: [
          { username: account.username },
          ...(account.employeeId ? [{ employeeId: account.employeeId }] : []),
        ] },
        select: { id: true, username: true },
      });
      for (const conflict of conflicts) {
        await tx.itUser.update({ where: { id: conflict.id }, data: {
          ...(conflict.username === account.username && { username: 'central~' + conflict.id }),
        } });
      }
      if (account.employeeId) {
        await tx.itUser.updateMany({ where: { id: { not: id }, employeeId: account.employeeId }, data: { employeeId: null } });
      }
      return tx.itUser.upsert({
        where: { id },
        create: { id, ...account, passwordHash: 'managed-by-data-center', presence: 'OFFLINE' },
        update: account,
      });
    }, { timeout: 12_000 });
  }

  async logout(request: IncomingMessage, userMode = false) {
    const { sessionId, user } = await this.requireUser(request, userMode);
    await this.prisma.itSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    await this.prisma.itUser.update({ where: { id: user.id }, data: { presence: 'OFFLINE' } });
  }

  cookie(token: string, userMode = false) {
    const secure = process.env.SESSION_COOKIE_SECURE === 'false' ? '' : '; Secure';
    return `${userMode ? userCookieName : cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/api/v1/${userMode ? 'user' : 'it'}; Max-Age=${(userMode ? userSessionMs : sessionMs) / 1000}${secure}`;
  }

  clearCookie(userMode = false) {
    const secure = process.env.SESSION_COOKIE_SECURE === 'false' ? '' : '; Secure';
    return `${userMode ? userCookieName : cookieName}=; HttpOnly; SameSite=Strict; Path=/api/v1/${userMode ? 'user' : 'it'}; Max-Age=0${secure}`;
  }
}
