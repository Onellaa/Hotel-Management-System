import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { RoomsModule } from './rooms/rooms.module';
import { RatesModule } from './rates/rates.module';
import { ReservationsModule } from './reservations/reservations.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { NotificationsModule } from './notifications/notifications.module';
import { GuestsModule } from './guests/guests.module';
import { FrontOfficeModule } from './front-office/front-office.module';
import { BillingModule } from './billing/billing.module';
import { HousekeepingModule } from './housekeeping/housekeeping.module';
import { GuestServicesModule } from './services/guest-services.module';
import { PurchasingModule } from './purchasing/purchasing.module';
import { ConsumablesModule } from './consumables/consumables.module';
import { ReportsModule } from './reports/reports.module';
import { PublicPortalModule } from './public-portal/public-portal.module';
import { IntelligenceModule } from './intelligence/intelligence.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { SessionAuthGuard } from './common/guards/session-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.THROTTLE_TTL_MS || 60000),
        limit: Number(process.env.THROTTLE_LIMIT || 120),
      },
    ]),
    PrismaModule,
    AuthModule,
    AdminModule,
    RoomsModule,
    RatesModule,
    ReservationsModule,
    DashboardModule,
    NotificationsModule,
    GuestsModule,
    FrontOfficeModule,
    BillingModule,
    HousekeepingModule,
    GuestServicesModule,
    PurchasingModule,
    ConsumablesModule,
    ReportsModule,
    PublicPortalModule,
    IntelligenceModule,
    IntegrationsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: SessionAuthGuard,
    },
  ],
})
export class AppModule {}
