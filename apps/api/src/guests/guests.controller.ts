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
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { GuestsService } from './guests.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateGuestDto {
  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  nationality?: string;

  @IsOptional()
  @IsString()
  idType?: string;

  @IsOptional()
  @IsString()
  idNumber?: string;

  @IsOptional()
  @IsString()
  dietaryNotes?: string;

  @IsOptional()
  @IsString()
  preferences?: string;

  @IsOptional()
  @IsBoolean()
  isVip?: boolean;

  @IsOptional()
  @IsBoolean()
  marketingConsent?: boolean;
}

class AddFeedbackDto {
  @IsOptional()
  @IsString()
  reservationId?: string;

  @IsEnum(['FEEDBACK', 'COMPLAINT', 'COMPLIMENT'])
  type: 'FEEDBACK' | 'COMPLAINT' | 'COMPLIMENT';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsString()
  comment: string;
}

@ApiTags('Guest CRM (G01)')
@Controller('guests')
export class GuestsController {
  constructor(private readonly guestsService: GuestsService) {}

  @Get()
  @RequirePermissions('guests:view')
  list(
    @CurrentSession() session: AuthenticatedSession,
    @Query('search') search?: string,
    @Query('vipOnly') vipOnly?: string,
  ) {
    return this.guestsService.listGuests(session.propertyId, {
      search,
      vipOnly: vipOnly === 'true',
    });
  }

  @Get(':id')
  @RequirePermissions('guests:view')
  getOne(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.guestsService.getGuestDetail(session.propertyId, id);
  }

  @Post()
  @RequirePermissions('guests:manage')
  create(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateGuestDto,
  ) {
    return this.guestsService.createGuest(session, dto);
  }

  @Patch(':id')
  @RequirePermissions('guests:manage')
  update(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.guestsService.updateGuest(session, id, body);
  }

  @Post(':id/feedback')
  @RequirePermissions('guests:manage')
  addFeedback(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: AddFeedbackDto,
  ) {
    return this.guestsService.addFeedback(session, id, dto);
  }

  @Patch('feedback/:feedbackId/resolve')
  @RequirePermissions('guests:manage')
  resolveFeedback(
    @CurrentSession() session: AuthenticatedSession,
    @Param('feedbackId') feedbackId: string,
  ) {
    return this.guestsService.resolveFeedback(session, feedbackId);
  }
}
