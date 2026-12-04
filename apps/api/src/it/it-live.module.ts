import { Module } from '@nestjs/common';
import { ItLiveService } from './it-live.service';

@Module({
  providers: [ItLiveService],
  exports: [ItLiveService],
})
export class ItLiveModule {}
