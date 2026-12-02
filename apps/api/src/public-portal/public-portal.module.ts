import { Module } from '@nestjs/common';
import { PublicPortalService } from './public-portal.service';
import { PublicPortalController } from './public-portal.controller';
import { RoomsModule } from '../rooms/rooms.module';
import { RatesModule } from '../rates/rates.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { BillingModule } from '../billing/billing.module';

@Module({
  imports: [RoomsModule, RatesModule, ReservationsModule, BillingModule],
  providers: [PublicPortalService],
  controllers: [PublicPortalController],
  exports: [PublicPortalService],
})
export class PublicPortalModule {}
