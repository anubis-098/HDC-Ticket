import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { ItAuthService } from './it-auth.service';
import { ItCategoriesService } from './it-categories.service';
import { checkItWrite } from './it-request';

@Controller('it/categories')
export class ItCategoriesController {
  constructor(
    private readonly auth: ItAuthService,
    private readonly categories: ItCategoriesService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: IncomingMessage) {
    return this.categories.list((await this.auth.requireUser(req)).user);
  }

  @Post()
  async create(@Req() req: IncomingMessage, @Body() body: unknown) {
    checkItWrite(req);
    return this.categories.create(
      (await this.auth.requireUser(req)).user,
      body,
    );
  }

  @Post(':id')
  async update(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: unknown,
  ) {
    checkItWrite(req);
    return this.categories.update(
      (await this.auth.requireUser(req)).user,
      id,
      body,
    );
  }

  @Post(':id/archive')
  async archive(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    checkItWrite(req);
    return this.categories.archive((await this.auth.requireUser(req)).user, id);
  }

  @Post(':id/restore')
  async restore(
    @Req() req: IncomingMessage,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    checkItWrite(req);
    return this.categories.restore((await this.auth.requireUser(req)).user, id);
  }
}
