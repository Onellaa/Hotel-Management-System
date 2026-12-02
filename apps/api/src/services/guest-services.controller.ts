import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TaskStatus } from '@prisma/client';
import { IsArray, IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { GuestServicesService } from './guest-services.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateServiceRequestDto {
  @IsString()
  reservationId: string;

  @IsString()
  category: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  chargeAmount?: number;

  @IsOptional()
  @IsBoolean()
  postToFolio?: boolean;
}

class CreateMenuItemDto {
  @IsString()
  name: string;

  @IsString()
  category: string;

  @IsNumber()
  @Min(0)
  price: number;
}

class CreateFoodOrderDto {
  @IsString()
  reservationId: string;

  @IsArray()
  items: Array<{ menuItemId: string; quantity: number }>;

  @IsOptional()
  @IsBoolean()
  postToFolio?: boolean;
}

@ApiTags('Guest Services & Kitchen (O02)')
@Controller('services')
export class GuestServicesController {
  constructor(private readonly guestServices: GuestServicesService) {}

  @Get('requests')
  @RequirePermissions('reservations:view')
  listRequests(@CurrentSession() session: AuthenticatedSession) {
    return this.guestServices.listServiceRequests(session.propertyId);
  }

  @Post('requests')
  @RequirePermissions('reservations:view')
  createRequest(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateServiceRequestDto,
  ) {
    return this.guestServices.createServiceRequest(session, dto);
  }

  @Patch('requests/:id')
  @RequirePermissions('reservations:view')
  updateRequest(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() body: { status: TaskStatus },
  ) {
    return this.guestServices.updateServiceRequestStatus(session, id, body.status);
  }

  @Get('menu')
  @RequirePermissions('reservations:view')
  listMenu(@CurrentSession() session: AuthenticatedSession) {
    return this.guestServices.listMenuItems(session.propertyId);
  }

  @Post('menu')
  @RequirePermissions('rooms:manage')
  createMenuItem(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateMenuItemDto,
  ) {
    return this.guestServices.createMenuItem(session, dto);
  }

  @Get('food-orders')
  @RequirePermissions('reservations:view')
  listOrders(@CurrentSession() session: AuthenticatedSession) {
    return this.guestServices.listFoodOrders(session.propertyId);
  }

  @Post('food-orders')
  @RequirePermissions('reservations:view')
  createOrder(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateFoodOrderDto,
  ) {
    return this.guestServices.createFoodOrder(session, dto);
  }

  @Get('meal-counts')
  @RequirePermissions('reservations:view')
  mealCounts(
    @CurrentSession() session: AuthenticatedSession,
    @Query('date') date?: string,
  ) {
    return this.guestServices.getMealCountReport(session.propertyId, date);
  }
}
