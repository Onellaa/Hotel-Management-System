import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { HoldStatus } from '@prisma/client';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { RoomsService } from './rooms.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateCategoryDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  baseOccupancyAdults?: number;

  @IsInt()
  @Min(1)
  maxAdults: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxChildren?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxAdultsWithChildren?: number;

  @IsOptional()
  @IsBoolean()
  allowExtraAdult?: boolean;
}

class CreatePhysicalRoomDto {
  @IsString()
  roomCategoryId: string;

  @IsString()
  roomNumber: string;

  @IsOptional()
  @IsString()
  floor?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class CreateHoldDto {
  @IsString()
  roomCategoryId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;

  @IsString()
  checkInDate: string;

  @IsString()
  checkOutDate: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24)
  durationHours?: number;

  @IsOptional()
  @IsString()
  guestName?: string;

  @IsOptional()
  @IsString()
  guestPhone?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class CreateOosDto {
  @IsString()
  physicalRoomId: string;

  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  @IsString()
  reason: string;
}

@ApiTags('Rooms & Inventory (R02)')
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Get('categories')
  @RequirePermissions('rooms:view')
  listCategories(@CurrentSession() session: AuthenticatedSession) {
    return this.roomsService.listCategories(session.propertyId);
  }

  @Post('categories')
  @RequirePermissions('rooms:manage')
  createCategory(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.roomsService.createCategory(session, dto);
  }

  @Get('physical')
  @RequirePermissions('rooms:view')
  listPhysical(@CurrentSession() session: AuthenticatedSession) {
    return this.roomsService.listPhysicalRooms(session.propertyId);
  }

  @Post('physical')
  @RequirePermissions('rooms:manage')
  createPhysical(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreatePhysicalRoomDto,
  ) {
    return this.roomsService.createPhysicalRoom(session, dto);
  }

  @Get('availability')
  @RequirePermissions('inventory:view')
  getAvailability(
    @CurrentSession() session: AuthenticatedSession,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.roomsService.getAvailabilityMatrix(
      session.propertyId,
      startDate,
      endDate,
    );
  }

  @Get('holds')
  @RequirePermissions('inventory:view')
  listHolds(
    @CurrentSession() session: AuthenticatedSession,
    @Query('status') status?: HoldStatus,
  ) {
    return this.roomsService.listHolds(session.propertyId, status);
  }

  @Post('holds')
  @RequirePermissions('inventory:hold')
  createHold(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateHoldDto,
  ) {
    return this.roomsService.createHold(session, dto);
  }

  @Post('holds/:id/release')
  @RequirePermissions('inventory:hold')
  releaseHold(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.roomsService.releaseHold(session, id);
  }

  @Get('out-of-service')
  @RequirePermissions('inventory:view')
  listOos(@CurrentSession() session: AuthenticatedSession) {
    return this.roomsService.listOutOfServiceBlocks(session.propertyId);
  }

  @Post('out-of-service')
  @RequirePermissions('inventory:oos:manage')
  createOos(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateOosDto,
  ) {
    return this.roomsService.createOutOfServiceBlock(session, dto);
  }

  @Post('out-of-service/:id/request-restore')
  @RequirePermissions('inventory:oos:manage')
  requestRestore(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() body: { notes?: string },
  ) {
    return this.roomsService.requestOutOfServiceRestoration(session, id, body?.notes);
  }
}
