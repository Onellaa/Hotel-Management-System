import {
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BookingChannel, MealPlanCode } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { RatesService } from './rates.service';
import { PricingEngineService } from './pricing-engine.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class QuoteRequestDto {
  @IsString()
  roomCategoryId: string;

  @IsString()
  checkInDate: string;

  @IsString()
  checkOutDate: string;

  @IsInt()
  @Min(1)
  adults: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  childrenUnder6?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  children6To11?: number;

  @IsEnum(MealPlanCode)
  mealPlanCode: MealPlanCode;

  @IsEnum(BookingChannel)
  channel: BookingChannel;
}

class CreateRateVersionDto {
  @IsString()
  ratePlanId: string;

  @IsInt()
  @Min(2024)
  @Max(2100)
  year: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number | null;

  @IsOptional()
  @IsString()
  seasonName?: string;

  @IsNumber()
  @Min(1)
  baseBbRate: number;

  @IsOptional()
  @IsNumber()
  weekendBbRate?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  extraAdultBbRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  adultBreakfastRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  adultLunchRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  adultDinnerRate?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  submitForApproval?: boolean;

  @IsOptional()
  @IsArray()
  channelRates?: Array<{
    channel: BookingChannel;
    adjustmentType: 'PERCENT' | 'FLAT';
    adjustmentValue: number;
    agentName?: string;
  }>;
}

@ApiTags('Rates & Pricing Engine (R03)')
@Controller('rates')
export class RatesController {
  constructor(
    private readonly ratesService: RatesService,
    private readonly pricingEngine: PricingEngineService,
  ) {}

  @Get('plans')
  @RequirePermissions('rates:view')
  listPlans(@CurrentSession() session: AuthenticatedSession) {
    return this.ratesService.listRatePlans(session.propertyId);
  }

  @Post('versions')
  @RequirePermissions('rates:manage')
  createVersion(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateRateVersionDto,
  ) {
    return this.ratesService.createRateVersion(session, dto);
  }

  @Post('versions/:id/submit')
  @RequirePermissions('rates:manage')
  submitVersion(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.ratesService.submitVersionForApproval(session, id);
  }

  @Post('quote')
  @RequirePermissions('rates:view')
  calculateQuote(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: QuoteRequestDto,
  ) {
    return this.pricingEngine.quoteRoomStay({
      propertyId: session.propertyId,
      roomCategoryId: dto.roomCategoryId,
      checkInIso: dto.checkInDate,
      checkOutIso: dto.checkOutDate,
      adults: dto.adults,
      childrenUnder6: dto.childrenUnder6 ?? 0,
      children6To11: dto.children6To11 ?? 0,
      mealPlanCode: dto.mealPlanCode,
      channel: dto.channel,
    });
  }

  @Get('ai-recommendations')
  @RequirePermissions('rates:view')
  getAiRecommendations(@CurrentSession() session: AuthenticatedSession) {
    return this.ratesService.getAiRateRecommendations(session.propertyId);
  }
}
