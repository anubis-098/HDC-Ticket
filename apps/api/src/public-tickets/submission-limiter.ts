import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

@Injectable()
export class SubmissionLimiter {
  private readonly windows = new Map<
    string,
    { count: number; expiresAt: number }
  >();

  consume(client: string, now = Date.now()) {
    for (const [key, value] of this.windows)
      if (value.expiresAt <= now) this.windows.delete(key);
    const window = this.windows.get(client) ?? {
      count: 0,
      expiresAt: now + 600_000,
    };
    if (
      window.count >= 120 ||
      (!this.windows.has(client) && this.windows.size >= 10_000)
    ) {
      throw new HttpException(
        'มีการส่งเรื่องจำนวนมาก กรุณารอสักครู่แล้วลองใหม่',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    window.count += 1;
    this.windows.set(client, window);
  }
}
