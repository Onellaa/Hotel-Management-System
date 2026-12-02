import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ConsumablesService } from './consumables.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateItemDto {
  @IsString()
  name: string;

  @IsString()
  category: string;

  @IsString()
  unit: string;

  @IsNumber()
  @Min(0)
  currentStock: number;

  @IsNumber()
  @Min(0)
  minThreshold: number;

  @IsNumber()
  @Min(0)
  unitCost: number;

  @IsOptional()
  @IsString()
  expiryDate?: string;
}

class StockMovementDto {
  @IsEnum(['RECEIVE', 'CONSUME', 'ADJUST', 'WASTE'])
  type: 'RECEIVE' | 'CONSUME' | 'ADJUST' | 'WASTE';

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('Food & Consumable Inventory')
@Controller('consumables')
export class ConsumablesController {
  constructor(private readonly consumablesService: ConsumablesService) {}

  @Get()
  @RequirePermissions('inventory:view')
  getOverview(@CurrentSession() session: AuthenticatedSession) {
    return this.consumablesService.getInventoryOverview(session.propertyId);
  }

  @Post()
  @RequirePermissions('inventory:view')
  createItem(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateItemDto,
  ) {
    return this.consumablesService.createItem(session, dto);
  }

  @Post(':id/movements')
  @RequirePermissions('inventory:view')
  recordMovement(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: StockMovementDto,
  ) {
    return this.consumablesService.recordStockMovement(session, id, dto);
  }

  @Get('meal-forecast')
  @RequirePermissions('inventory:view')
  mealForecast(
    @CurrentSession() session: AuthenticatedSession,
    @Query('days') days?: string,
  ) {
    return this.consumablesService.getMealDemandForecast(
      session.propertyId,
      days ? Math.min(30, Math.max(1, Number(days))) : 7,
    );
  }
}
