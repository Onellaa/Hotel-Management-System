import { Module } from '@nestjs/common';
import { RatesService } from './rates.service';
import { PricingEngineService } from './pricing-engine.service';
import { RatesController } from './rates.controller';

@Module({
  providers: [RatesService, PricingEngineService],
  controllers: [RatesController],
  exports: [RatesService, PricingEngineService],
})
export class RatesModule {}
