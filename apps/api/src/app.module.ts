import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { PublicTicketsModule } from './public-tickets/public-tickets.module';
import { ItModule } from './it/it.module';

@Module({ imports: [PrismaModule, HealthModule, PublicTicketsModule, ItModule] })
export class AppModule {}
