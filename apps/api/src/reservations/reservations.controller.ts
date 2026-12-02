import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  BookingChannel,
  MealPlanCode,
  OperationalStayStatus,
  ReservationStatus,
} from '@prisma/client';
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
import {
  CreateReservationInput,
  ReservationsService,
} from './reservations.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateReservationDto {
  @IsOptional()
  @IsEnum(['ENQUIRY', 'CONFIRMED'])
  status?: 'ENQUIRY' | 'CONFIRMED';

  @IsEnum(BookingChannel)
  channel: BookingChannel;

  @IsEnum(MealPlanCode)
  mealPlanCode: MealPlanCode;

  @IsString()
  checkInDate: string;

  @IsString()
  checkOutDate: string;

  @IsOptional()
  @IsString()
  guestId?: string;

  @IsOptional()
  guest?: {
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    nationality?: string;
    dietaryNotes?: string;
  };

  @IsArray()
  rooms: Array<{
    roomCategoryId: string;
    physicalRoomId?: string;
    adults: number;
    childrenUnder6?: number;
    children6To11?: number;
    mealPlanCode?: MealPlanCode;
  }>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsBoolean()
  isComplimentary?: boolean;

  @IsOptional()
  @IsBoolean()
  isGroupBooking?: boolean;

  @IsOptional()
  @IsString()
  groupName?: string;

  @IsOptional()
  @IsString()
  specialRequests?: string;

  @IsOptional()
  @IsString()
  sourceHoldId?: string;
}

class CancelReservationDto {
  @IsString()
  reason: string;
}

class UpdateOperationalStatusDto {
  @IsEnum(OperationalStayStatus)
  operationalStatus: OperationalStayStatus;

  @IsOptional()
  @IsString()
  physicalRoomId?: string;
}

class CreateWaitlistDto {
  @IsString()
  roomCategoryId: string;

  @IsString()
  guestName: string;

  @IsOptional()
  @IsString()
  guestEmail?: string;

  @IsOptional()
  @IsString()
  guestPhone?: string;

  @IsString()
  checkInDate: string;

  @IsString()
  checkOutDate: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  roomsNeeded?: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('Reservations (R01)')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get()
  @RequirePermissions('reservations:view')
  list(
    @CurrentSession() session: AuthenticatedSession,
    @Query('status') status?: ReservationStatus,
    @Query('channel') channel?: BookingChannel,
    @Query('search') search?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reservationsService.listReservations(session.propertyId, {
      status,
      channel,
      search,
      fromDate,
      toDate,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('waitlist')
  @RequirePermissions('reservations:view')
  listWaitlist(@CurrentSession() session: AuthenticatedSession) {
    return this.reservationsService.listWaitlist(session.propertyId);
  }

  @Post('waitlist')
  @RequirePermissions('reservations:create')
  addToWaitlist(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateWaitlistDto,
  ) {
    return this.reservationsService.addToWaitlist(session, dto);
  }

  @Get(':id')
  @RequirePermissions('reservations:view')
  getOne(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.reservationsService.getReservation(session.propertyId, id);
  }

  @Post()
  @RequirePermissions('reservations:create')
  create(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateReservationDto,
  ) {
    return this.reservationsService.createReservation(
      session,
      dto as CreateReservationInput,
    );
  }

  @Post(':id/confirm')
  @RequirePermissions('reservations:update')
  confirm(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.reservationsService.confirmEnquiry(session, id);
  }

  @Post(':id/cancel')
  @RequirePermissions('reservations:cancel')
  cancel(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: CancelReservationDto,
  ) {
    return this.reservationsService.cancelReservation(session, id, dto.reason);
  }

  @Patch(':id/operational-status')
  @RequirePermissions('reservations:update')
  updateOperational(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: UpdateOperationalStatusDto,
  ) {
    return this.reservationsService.updateOperationalStatus(
      session,
      id,
      dto.operationalStatus,
      dto.physicalRoomId,
    );
  }
}
