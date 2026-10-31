import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ItAuthService } from './it-auth.service';
import { checkItWrite } from './it-request';

// Guards run before Multer buffers the uploaded file.
@Injectable()
export class ItUploadGuard implements CanActivate {
  constructor(private readonly auth: ItAuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    checkItWrite(request, 'multipart/form-data');
    await this.auth.requireUser(request);
    return true;
  }
}
