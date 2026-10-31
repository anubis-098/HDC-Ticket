import { Module } from '@nestjs/common';
import { PublicTicketsController } from './public-tickets.controller';
import { PublicTicketsService } from './public-tickets.service';
import { SubmissionLimiter } from './submission-limiter';

@Module({
  controllers: [PublicTicketsController],
  providers: [PublicTicketsService, SubmissionLimiter],
})
export class PublicTicketsModule {}
