import { Module } from '@nestjs/common';
import { ConsumablesService } from './consumables.service';
import { ConsumablesController } from './consumables.controller';

@Module({
  providers: [ConsumablesService],
  controllers: [ConsumablesController],
  exports: [ConsumablesService],
})
export class ConsumablesModule {}
