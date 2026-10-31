import { ChatNotificationsService } from './chat-notifications.service';
import { ApprovalsController } from './approvals.controller';
import { Module } from '@nestjs/common';
import { ItAuthController } from './it-auth.controller';
import { ItAuthService } from './it-auth.service';
import { ItTicketsController } from './it-tickets.controller';
import { ItTicketsService } from './it-tickets.service';
import { ItAccountsService } from './it-accounts.service';
import { ItAccountsController } from './it-accounts.controller';
import { ItUploadGuard } from './it-upload.guard';
import { ItCategoriesController } from './it-categories.controller';
import { ItCategoriesService } from './it-categories.service';
import { ItLiveService } from './it-live.service';
import { TrackingController } from './tracking.controller';
import { SubmissionLimiter } from '../public-tickets/submission-limiter';

@Module({
  controllers: [
    ApprovalsController,
    TrackingController,
    ItAuthController,
    ItTicketsController,
    ItAccountsController,
    ItCategoriesController,
  ],
  providers: [
    ChatNotificationsService,
    SubmissionLimiter,
    ItAuthService,
    ItTicketsService,
    ItAccountsService,
    ItCategoriesService,
    ItUploadGuard,
    ItLiveService,
  ],
})
export class ItModule {}
