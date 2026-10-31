import { ForbiddenException, UnsupportedMediaTypeException } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';

export function checkItWrite(request: IncomingMessage, contentType = 'application/json') {
  if (!request.headers['content-type']?.toLowerCase().startsWith(contentType))
    throw new UnsupportedMediaTypeException('รองรับข้อมูล JSON เท่านั้น');
  const origins = (process.env.APP_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((value) => value.trim());
  if (!request.headers.origin || !origins.includes(request.headers.origin))
    throw new ForbiddenException('ไม่อนุญาตคำขอจากเว็บไซต์นี้');
}
