import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  UnsupportedMediaTypeException,
  UploadedFiles,
  UseInterceptors,
  UseGuards,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { IncomingMessage } from 'node:http';
import { PublicTicketsService } from './public-tickets.service';

@Injectable()
class PublicUploadGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    checkPublicRequest(
      context.switchToHttp().getRequest(),
      'multipart/form-data',
    );
    return true;
  }
}

export function checkPublicRequest(request: IncomingMessage, contentType: string) {
  if (!request.headers['content-type']?.toLowerCase().startsWith(contentType))
    throw new UnsupportedMediaTypeException('ชนิดข้อมูลไม่ถูกต้อง');
  const origin = request.headers.origin;
  const origins = (
    process.env.APP_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((value) => value.trim());
  if (typeof origin !== 'string' || !origins.includes(origin))
    throw new ForbiddenException('ไม่อนุญาตคำขอจากเว็บไซต์นี้');
  return typeof request.headers['x-real-ip'] === 'string'
    ? request.headers['x-real-ip']
    : (request.socket.remoteAddress ?? 'unknown');
}

@Controller('public')
export class PublicTicketsController {
  constructor(private readonly tickets: PublicTicketsService) {}
  @Get('sites') sites() {
    return this.tickets.sites();
  }
  @Get('business-units') businessUnits(@Query('siteId') siteId: string) {
    return this.tickets.businessUnits(siteId);
  }
  @Get('departments') departments(
    @Query('businessUnitId') businessUnitId: string,
  ) {
    return this.tickets.departments(businessUnitId);
  }
  @Get('categories') categories() {
    return this.tickets.categories();
  }
  @Get('approvers') approvers(@Query('search') search: string) {
    return this.tickets.approvers(search);
  }
  @Post('tickets')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  submit(
    @Body() body: unknown,
    @Headers('idempotency-key') key: string,
    @Req() request: IncomingMessage,
  ) {
    const client = this.checkRequest(request);
    return this.tickets.submit(body, key, client);
  }
  @Post('tickets-with-files')
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  @UseGuards(PublicUploadGuard)
  @UseInterceptors(
    FilesInterceptor('files', 6, {
      limits: { fileSize: 20 * 1024 * 1024, files: 6, fields: 1 },
    }),
  )
  submitWithFiles(
    @Body() body: { draft?: string },
    @UploadedFiles()
    files: { buffer: Buffer; size: number; originalname: string }[],
    @Headers('idempotency-key') key: string,
    @Req() request: IncomingMessage,
  ) {
    const client = this.checkRequest(request, 'multipart/form-data');
    let draft: unknown;
    try {
      draft = JSON.parse(body.draft ?? '');
    } catch {
      throw new UnsupportedMediaTypeException('ข้อมูลแจ้งปัญหาไม่ถูกต้อง');
    }
    return this.tickets.submit(draft, key, client, files);
  }
  @Post('contacts/lookup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  lookup(@Body() body: unknown, @Req() request: IncomingMessage) {
    return this.tickets.contact(body, this.checkRequest(request));
  }
  private checkRequest(
    request: IncomingMessage,
    contentType = 'application/json',
  ) {
    return checkPublicRequest(request, contentType);
  }
}
