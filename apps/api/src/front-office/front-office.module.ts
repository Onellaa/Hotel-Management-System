import { Module } from '@nestjs/common';
import { FrontOfficeService } from './front-office.service';
import { FrontOfficeController } from './front-office.controller';
import { ReservationsModule } from '../reservations/reservations.module';

@Module({
  imports: [ReservationsModule],
  providers: [FrontOfficeService],
  controllers: [FrontOfficeController],
  exports: [FrontOfficeService],
})
export class FrontOfficeModule {}
