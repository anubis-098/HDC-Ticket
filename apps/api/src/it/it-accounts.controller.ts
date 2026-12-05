import { ChatNotificationsService } from './chat-notifications.service';
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ItAuthService } from './it-auth.service';
import { ItAccountsService } from './it-accounts.service';
import { checkItWrite } from './it-request';
import { ItUploadGuard } from './it-upload.guard';

@Controller('it')
export class ItAccountsController {
  constructor(
    private readonly auth: ItAuthService,
    private readonly accounts: ItAccountsService,
    private readonly notifications: ChatNotificationsService,
  ) {}
  @Get('chat/notifications') @Header('Cache-Control', 'no-store') async notificationsSummary(@Req() req: IncomingMessage) {
    return this.notifications.summary((await this.auth.requireUser(req)).user);
  }
  @Get('accounts') @Header('Cache-Control', 'no-store') async list(
    @Req() req: IncomingMessage,
  ) {
    return this.accounts.list((await this.auth.requireUser(req)).user);
  }
  @Get('departments') @Header('Cache-Control', 'no-store') async departments(
    @Req() req: IncomingMessage,
  ) {
    await this.auth.requireUser(req);
    return this.accounts.departments();
  }
  @Get('directory') @Header('Cache-Control', 'no-store') async directory(
    @Req() req: IncomingMessage,
  ) {
    await this.auth.requireUser(req);
    return this.accounts.directory();
  }
  @Post('accounts') async create(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.create((await this.auth.requireUser(req)).user, body);
  }
  @Post('accounts/:id') async update(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.update(
      (await this.auth.requireUser(req)).user,
      id,
      body,
    );
  }
  @Post('accounts/:id/email-notifications') async emailNotifications(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.setEmailNotifications((await this.auth.requireUser(req)).user, id, body);
  }
  @Post('accounts/:id/department') async department(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.setDepartment((await this.auth.requireUser(req)).user, id, body);
  }
  @Post('accounts/:id/password') async password(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.resetPassword(
      (await this.auth.requireUser(req)).user,
      id,
      body,
    );
  }
  @Post('profile') async profile(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.profile((await this.auth.requireUser(req)).user, body);
  }
  @Post('presence/heartbeat') async heartbeat(@Req() req: IncomingMessage) {
    checkItWrite(req);
    return this.accounts.heartbeat((await this.auth.requireUser(req)).user);
  }
  @Post('chat/read') async read(
    @Req() req: IncomingMessage,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.accounts.read((await this.auth.requireUser(req)).user, body);
  }
  @Post('images')
  @UseGuards(ItUploadGuard)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(
    @Req() req: IncomingMessage,
    @UploadedFile() file: { buffer: Buffer; size: number },
  ) {
    checkItWrite(req, 'multipart/form-data');
    return this.accounts.upload((await this.auth.requireUser(req)).user, file);
  }
  @Post('chat/attachments')
  @UseGuards(ItUploadGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async uploadChatAttachment(
    @Req() req: IncomingMessage,
    @UploadedFile()
    file: { buffer: Buffer; size: number; originalname: string },
  ) {
    checkItWrite(req, 'multipart/form-data');
    return this.accounts.uploadChatAttachment(
      (await this.auth.requireUser(req)).user,
      file,
    );
  }
  @Get('images/:id')
  @Header('Cache-Control', 'private, no-store')
  async image(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res() res: ServerResponse,
  ) {
    const image = await this.accounts.image(
      (await this.auth.requireUser(req)).user,
      id,
    );
    res.setHeader('Content-Type', image.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!image.mime.startsWith('image/')) {
      const safeName = (image.fileName ?? 'attachment').replace(
        /["\\\r\n]/g,
        '_',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      );
    }
    res.end(Buffer.from(image.data));
  }
}
