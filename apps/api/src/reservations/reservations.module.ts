import { Module } from '@nestjs/common';
import { ReservationsService } from './reservations.service';
import { ReservationsController } from './reservations.controller';
import { RoomsModule } from '../rooms/rooms.module';
import { RatesModule } from '../rates/rates.module';

@Module({
  imports: [RoomsModule, RatesModule],
  providers: [ReservationsService],
  controllers: [ReservationsController],
  exports: [ReservationsService],
})
export class ReservationsModule {}
