import { Module } from '@nestjs/common';
import { IntelligenceService } from './intelligence.service';
import { IntelligenceController } from './intelligence.controller';
import { RoomsModule } from '../rooms/rooms.module';
import { RatesModule } from '../rates/rates.module';
import { ConsumablesModule } from '../consumables/consumables.module';

@Module({
  imports: [RoomsModule, RatesModule, ConsumablesModule],
  providers: [IntelligenceService],
  controllers: [IntelligenceController],
})
export class IntelligenceModule {}
