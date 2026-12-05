import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { ItAuthService } from './it-auth.service';
import { ItTicketsService } from './it-tickets.service';
import { checkItWrite } from './it-request';
import { ItAccountsService, operator, admin } from './it-accounts.service';
import { ItLiveService } from './it-live.service';

@Controller('it')
export class ItTicketsController {
  constructor(
    private readonly auth: ItAuthService,
    private readonly tickets: ItTicketsService,
    private readonly accounts: ItAccountsService,
    private readonly live: ItLiveService,
  ) {}

  @Get('dashboard')
  @Header('Cache-Control', 'no-store')
  async dashboard(@Req() request: IncomingMessage) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.dashboard(user);
  }

  @Get('dashboard/trend')
  @Header('Cache-Control', 'no-store')
  async trend(
    @Req() request: IncomingMessage,
    @Query('period') period: string,
  ) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.trend(period, user);
  }

  @Get('dashboard/breakdown')
  @Header('Cache-Control', 'no-store')
  async breakdown(@Req() request: IncomingMessage) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.breakdown(user);
  }

  @Get('state')
  @Header('Cache-Control', 'no-store')
  async state(@Req() request: IncomingMessage) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.state(user);
  }

  @Get('dashboard/sla')
  @Header('Cache-Control', 'no-store')
  async slaSummary(@Req() request: IncomingMessage) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.slaSummary(user);
  }

  @Get('dashboard/ticket-heatmap')
  @Header('Cache-Control', 'no-store')
  async ticketHeatmap(@Req() request: IncomingMessage, @Query('month') month: string) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.ticketHeatmap(month, user);
  }

  @Get('tickets')
  @Header('Cache-Control', 'no-store')
  async list(
    @Req() request: IncomingMessage,
    @Query('status') status: string,
    @Query('search') search: string,
    @Query('page') page: string,
    @Query('sort') sort: string,
    @Query('departmentId') departmentId: string,
    @Query('assigneeId') assigneeId: string,
    @Query('priority') priority: string,
  ) {
    const { user } = await this.auth.requireUser(request);
    return this.tickets.list(status, search, page, user, { sort, departmentId, assigneeId, priority });
  }

  @Get('tickets/export.csv')
  @Header('Cache-Control', 'no-store')
  async exportCsv(
    @Req() request: IncomingMessage,
    @Query('status') status: string,
    @Query('search') search: string,
    @Query('sort') sort: string,
    @Query('departmentId') departmentId: string,
    @Query('assigneeId') assigneeId: string,
  ) {
    const { user } = await this.auth.requireUser(request);
    const rows = await this.tickets.exportCsv(status, search, user, { sort, departmentId, assigneeId });
    const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
    return new StreamableFile(Readable.from(rows), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="hdc-tickets-${date}.csv"`,
    });
  }

  @Get('tickets/:id')
  @Header('Cache-Control', 'no-store')
  async detail(@Req() request: IncomingMessage, @Param('id') id: string) {
    const { user } = await this.auth.requireUser(request);
    await this.accounts.room(user, id);
    return this.tickets.detail(id);
  }

  @Put('tickets/:id/reaction')
  async react(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    checkItWrite(request);
    const { user } = await this.auth.requireUser(request);
    operator(user);
    await this.accounts.room(user, id);
    return this.tickets.react(id, user, body);
  }

  @Get('ticket-attachments/:id')
  async attachment(
    @Req() request: IncomingMessage,
    @Param('id') id: string,
    @Res() response: ServerResponse,
  ) {
    const { user } = await this.auth.requireUser(request);
    const file = await this.tickets.attachment(id, user);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Type', file.mime);
    const safeName = file.fileName.replace(/["\\\r\n]/g, '_');
    const disposition = file.mime.startsWith('image/')
      ? 'inline'
      : 'attachment';
    response.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${safeName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    );
    response.end(Buffer.from(file.data));
  }

  @Get('staff')
  @Header('Cache-Control', 'no-store')
  async staff(@Req() request: IncomingMessage) {
    await this.auth.requireUser(request);
    return this.tickets.staff();
  }

  @Get('chat/messages')
  @Header('Cache-Control', 'no-store')
  async chat(
    @Req() request: IncomingMessage,
    @Query('ticketId') ticketId?: string,
  ) {
    const { user } = await this.auth.requireUser(request);
    return this.accounts.chat(user, ticketId);
  }

  @Get('chat/events')
  async chatEvents(
    @Req() request: IncomingMessage,
    @Res() response: ServerResponse,
    @Query('ticketId') ticketId?: string,
    @Query('notifications') notifications?: string,
  ) {
    const { user } = await this.auth.requireUser(request);
    if (notifications !== '1') await this.accounts.room(user, ticketId);
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    this.live.subscribe(user.id, notifications === '1' ? '@notifications' : ticketId ?? 'team', response);
  }

  @Post('chat/messages')
  @Header('Cache-Control', 'no-store')
  @HttpCode(201)
  async postChat(@Req() request: IncomingMessage, @Body() body: unknown) {
    checkItWrite(request);
    const { user } = await this.auth.requireUser(request);
    return this.accounts.send(user, body);
  }

  @Post('tickets/:id/claim')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async claim(
    @Req() request: IncomingMessage,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(request);
    const { user } = await this.auth.requireUser(request);
    operator(user);
    return this.tickets.claim(id, user.id, body);
  }

  @Post('tickets/:id/transition')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async transition(
    @Req() request: IncomingMessage,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(request);
    const { user } = await this.auth.requireUser(request);
    operator(user);
    if ((body as { status?: string })?.status === 'CLOSED') admin(user);
    return this.tickets.transition(id, user.id, body);
  }

  @Post('tickets/:id/assign')
  @Header('Cache-Control', 'no-store')
  @HttpCode(200)
  async assign(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: unknown) {
    checkItWrite(request);
    const { user } = await this.auth.requireUser(request);
    operator(user);
    return this.tickets.assign(id, user.id, body);
  }

  @Post('tickets/:id/delete')
  async remove(@Req() request: IncomingMessage, @Param('id') id: string) {
    checkItWrite(request);
    admin((await this.auth.requireUser(request)).user);
    return this.tickets.remove(id);
  }
}
