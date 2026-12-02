import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { FrontOfficeService } from './front-office.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CheckInDto {
  @IsOptional()
  @IsString()
  physicalRoomId?: string;

  @IsOptional()
  @IsString()
  idType?: string;

  @IsOptional()
  @IsString()
  idNumber?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class TransferRoomDto {
  @IsString()
  newPhysicalRoomId: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

class CheckOutDto {
  @IsOptional()
  @IsBoolean()
  allowUnsettledBalance?: boolean;
}

@ApiTags('Front Office (F01)')
@Controller('front-office')
export class FrontOfficeController {
  constructor(private readonly frontOfficeService: FrontOfficeService) {}

  @Get('board')
  @RequirePermissions('reservations:view')
  getBoard(@CurrentSession() session: AuthenticatedSession) {
    return this.frontOfficeService.getOperationsBoard(session.propertyId);
  }

  @Post('reservations/:id/check-in')
  @RequirePermissions('front_office:manage')
  checkIn(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: CheckInDto,
  ) {
    return this.frontOfficeService.checkIn(session, id, dto);
  }

  @Post('reservations/:id/transfer-room')
  @RequirePermissions('front_office:manage')
  transferRoom(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: TransferRoomDto,
  ) {
    return this.frontOfficeService.transferRoom(
      session,
      id,
      dto.newPhysicalRoomId,
      dto.reason,
    );
  }

  @Post('reservations/:id/check-out')
  @RequirePermissions('front_office:manage')
  checkOut(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: CheckOutDto,
  ) {
    return this.frontOfficeService.checkOut(
      session,
      id,
      Boolean(dto?.allowUnsettledBalance),
    );
  }

  @Post('reservations/:id/no-show')
  @RequirePermissions('front_office:manage')
  markNoShow(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.frontOfficeService.markNoShow(session, id);
  }
}
