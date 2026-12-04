import { Module } from '@nestjs/common';
import { PublicTicketsController } from './public-tickets.controller';
import { PublicTicketsService } from './public-tickets.service';
import { SubmissionLimiter } from './submission-limiter';
import { M365MailService } from '../mail/m365-mail.service';
import { ItLiveModule } from '../it/it-live.module';

@Module({
  imports: [ItLiveModule],
  controllers: [PublicTicketsController],
  providers: [PublicTicketsService, SubmissionLimiter, M365MailService],
})
export class PublicTicketsModule {}
