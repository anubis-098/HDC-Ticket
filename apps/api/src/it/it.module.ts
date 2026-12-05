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
import { ItLiveModule } from './it-live.module';
import { TrackingController } from './tracking.controller';
import { SubmissionLimiter } from '../public-tickets/submission-limiter';
import { M365MailService } from '../mail/m365-mail.service';
import { ItTicketMailService } from '../mail/it-ticket-mail.service';
import { ItSettingsController } from './it-settings.controller';
import { UserController, UserImageGuard } from './user.controller';

@Module({
  imports: [ItLiveModule],
  controllers: [
    ApprovalsController,
    TrackingController,
    ItAuthController,
    ItTicketsController,
    ItAccountsController,
    ItCategoriesController,
    ItSettingsController,
    UserController,
  ],
  providers: [
    ChatNotificationsService,
    SubmissionLimiter,
    M365MailService,
    ItTicketMailService,
    ItAuthService,
    ItTicketsService,
    ItAccountsService,
    ItCategoriesService,
    ItUploadGuard,
    UserImageGuard,
  ],
})
export class ItModule {}
