import { Body, Controller, ForbiddenException, Get, Header, Post, Put, Req } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { M365MailService } from '../mail/m365-mail.service';
import { ItTicketMailService } from '../mail/it-ticket-mail.service';
import { ItAuthService } from './it-auth.service';
import { checkItWrite } from './it-request';

@Controller('it/settings')
export class ItSettingsController {
  constructor(private readonly auth: ItAuthService, private readonly mail: M365MailService, private readonly ticketMail: ItTicketMailService) {}

  private async requireAdmin(req: IncomingMessage) {
    const { user } = await this.auth.requireUser(req);
    if (user.role !== 'ADMIN') throw new ForbiddenException('ต้องใช้บัญชี Administrator');
  }

  @Get('smtp')
  @Header('Cache-Control', 'no-store')
  async status(@Req() req: IncomingMessage) {
    await this.requireAdmin(req);
    return this.mail.smtpStatus();
  }

  @Put('smtp')
  @Header('Cache-Control', 'no-store')
  async save(@Req() req: IncomingMessage, @Body() body: unknown) {
    checkItWrite(req);
    await this.requireAdmin(req);
    return this.mail.saveSmtp(body);
  }

  @Post('smtp/verify')
  @Header('Cache-Control', 'no-store')
  async verify(@Req() req: IncomingMessage) {
    checkItWrite(req);
    await this.requireAdmin(req);
    return this.mail.verifySmtp();
  }

  @Post('smtp/test-email')
  @Header('Cache-Control', 'no-store')
  async testEmail(@Req() req: IncomingMessage, @Body() body: unknown) {
    checkItWrite(req);
    await this.requireAdmin(req);
    return this.mail.sendSmtpTest(body);
  }

  @Get('ticket-mail')
  @Header('Cache-Control', 'no-store')
  async ticketMailSettings(@Req() req: IncomingMessage) {
    await this.requireAdmin(req);
    return this.ticketMail.settings();
  }

  @Put('ticket-mail')
  @Header('Cache-Control', 'no-store')
  async saveTicketMailSettings(@Req() req: IncomingMessage, @Body() body: unknown) {
    checkItWrite(req);
    await this.requireAdmin(req);
    return this.ticketMail.saveSettings(body);
  }
}
