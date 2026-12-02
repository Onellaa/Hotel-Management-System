import { Module } from '@nestjs/common';
import { GuestServicesService } from './guest-services.service';
import { GuestServicesController } from './guest-services.controller';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [BillingModule],
  providers: [GuestServicesService],
  controllers: [GuestServicesController],
  exports: [GuestServicesService],
})
export class GuestServicesModule {}
