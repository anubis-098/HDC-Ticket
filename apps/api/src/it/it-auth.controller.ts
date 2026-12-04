import { centrallyManaged } from './data-center-accounts';
import { Body, Controller, Get, Header, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ItAuthService } from './it-auth.service';
import { checkItWrite } from './it-request';

@Controller('it/auth')
export class ItAuthController {
  constructor(private readonly auth: ItAuthService) {}

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Body() body: unknown, @Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    checkItWrite(request);
    const client = typeof request.headers['x-real-ip'] === 'string' ? request.headers['x-real-ip'] : request.socket.remoteAddress ?? 'unknown';
    const { token, user } = await this.auth.login(body, client);
    response.setHeader('Set-Cookie', this.auth.cookie(token));
    return { user, centrallyManaged: centrallyManaged() };
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(@Req() request: IncomingMessage) {
    const { user } = await this.auth.requireUser(request);
    return { user, centrallyManaged: centrallyManaged() };
  }

  @Post('logout')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async logout(@Req() request: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    checkItWrite(request);
    await this.auth.logout(request);
    response.setHeader('Set-Cookie', this.auth.clearCookie());
    return { ok: true };
  }
}
