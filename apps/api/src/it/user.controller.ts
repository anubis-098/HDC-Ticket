import {
  BadRequestException, Body, Controller, Get, Header, HttpCode, NotFoundException,
  Param, ParseUUIDPipe, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors,
  CanActivate, ExecutionContext, Injectable, StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PrismaService } from '../prisma/prisma.service';
import { centrallyManaged } from './data-center-accounts';
import { ItAccountsService, input } from './it-accounts.service';
import { ItAuthService } from './it-auth.service';
import { checkItWrite } from './it-request';
import { uuidPattern } from '../public-tickets/ticket-input';

const reactions = ['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'THANKS'];

@Injectable()
export class UserImageGuard implements CanActivate {
  constructor(private readonly auth: ItAuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<IncomingMessage>();
    checkItWrite(request, 'multipart/form-data');
    await this.auth.requireUser(request, true);
    return true;
  }
}

@Controller('user')
export class UserController {
  constructor(
    private readonly auth: ItAuthService,
    private readonly accounts: ItAccountsService,
    private readonly db: PrismaService,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Req() req: IncomingMessage, @Res({ passthrough: true }) res: ServerResponse, @Body() body: unknown) {
    checkItWrite(req);
    const client = typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'] : req.socket.remoteAddress ?? 'unknown';
    const { token } = await this.auth.login(body, client, true);
    res.setHeader('Set-Cookie', this.auth.cookie(token, true));
    return { ok: true };
  }

  @Get('auth/me')
  @Header('Cache-Control', 'no-store')
  async me(@Req() req: IncomingMessage) {
    const { user } = await this.auth.requireUser(req, true);
    return { user, centrallyManaged: centrallyManaged() };
  }

  @Post('auth/logout')
  @HttpCode(200)
  async logout(@Req() req: IncomingMessage, @Res({ passthrough: true }) res: ServerResponse) {
    checkItWrite(req);
    await this.auth.logout(req, true);
    res.setHeader('Set-Cookie', this.auth.clearCookie(true));
    return { ok: true };
  }

  @Post('profile')
  async profile(@Req() req: IncomingMessage, @Body() body: unknown) {
    checkItWrite(req);
    const result = await this.accounts.profile((await this.auth.requireUser(req, true)).user, body);
    return { ...result, centrallyManaged: centrallyManaged() };
  }

  @Post('images')
  @UseGuards(UserImageGuard)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 0 } }))
  async upload(@Req() req: IncomingMessage, @UploadedFile() file: { buffer: Buffer; size: number }) {
    return this.accounts.upload((await this.auth.requireUser(req, true)).user, file);
  }

  @Get('images/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async image(@Req() req: IncomingMessage, @Param('id', new ParseUUIDPipe()) id: string) {
    const { user } = await this.auth.requireUser(req, true);
    const image = await this.db.itImage.findFirst({ where: {
      id, mime: { in: ['image/jpeg', 'image/png', 'image/webp'] },
      OR: [
        { ownerId: user.id },
        ...(user.departmentId ? [{ owner: { isActive: true, role: 'DEPARTMENT' as const, departmentId: user.departmentId,
          OR: [{ avatarId: id }, { coverId: id }] } }] : []),
      ],
    } });
    if (!image) throw new NotFoundException();
    return new StreamableFile(Buffer.from(image.data), { type: image.mime });
  }

  @Get('reactions')
  @Header('Cache-Control', 'no-store')
  async listReactions(@Req() req: IncomingMessage, @Query('tickets') tickets: unknown) {
    const { user } = await this.auth.requireUser(req, true);
    if (typeof tickets !== 'string' || tickets.length > 3700) throw new BadRequestException();
    const ids = [...new Set(tickets.split(','))];
    if (ids.length > 100 || ids.some((id) => !uuidPattern.test(id))) throw new BadRequestException();
    if (!user.departmentId) return [];
    const rows = await this.db.ticket.findMany({
      where: { id: { in: ids }, departmentId: user.departmentId },
      select: {
        id: true,
        reactions: {
          where: { OR: [{ userId: user.id }, { user: { isActive: true, role: 'DEPARTMENT', departmentId: user.departmentId } }] },
          orderBy: { userId: 'asc' },
          select: { kind: true, user: { select: { id: true, fullName: true, avatarId: true, coverId: true, presence: true, profileBio: true } } },
        },
      },
    });
    return rows;
  }

  @Put('tickets/:id/reaction')
  async react(@Req() req: IncomingMessage, @Param('id', new ParseUUIDPipe()) ticketId: string, @Body() body: unknown) {
    checkItWrite(req);
    const { user } = await this.auth.requireUser(req, true);
    const { kind } = input(body);
    if (kind !== null && (typeof kind !== 'string' || !reactions.includes(kind)))
      throw new BadRequestException('Reaction ไม่ถูกต้อง');
    if (!user.departmentId || !await this.db.ticket.findFirst({ where: { id: ticketId, departmentId: user.departmentId }, select: { id: true } }))
      throw new NotFoundException('ไม่พบ Ticket ในแผนกของคุณ');
    const key = { ticketId, userId: user.id };
    if (kind === null) await this.db.ticketReaction.deleteMany({ where: key });
    else await this.db.ticketReaction.upsert({ where: { ticketId_userId: key }, create: { ...key, kind }, update: { kind } });
    return { kind };
  }
}
