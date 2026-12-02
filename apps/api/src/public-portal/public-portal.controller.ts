import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MealPlanCode } from '@prisma/client';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { PublicPortalService } from './public-portal.service';
import {
  AuthenticatedSession,
  CurrentSession,
  Public,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class PublicQuoteDto {
  @IsOptional()
  @IsString()
  propertyCode?: string;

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
}

class PublicBookingDto extends PublicQuoteDto {
  @IsOptional()
  @IsEnum(['CONFIRMED', 'ENQUIRY'])
  type?: 'CONFIRMED' | 'ENQUIRY';

  @IsString()
  roomCategoryId: string;

  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsEmail()
  email: string;

  @IsString()
  phone: string;

  @IsOptional()
  @IsString()
  specialRequests?: string;
}

@ApiTags('Public Booking & QR Guest Portal')
@Controller('public')
export class PublicPortalController {
  constructor(private readonly publicPortal: PublicPortalService) {}

  @Public()
  @Get('hotel')
  getShowcase(@Query('propertyCode') propertyCode?: string) {
    return this.publicPortal.getHotelShowcase(propertyCode || 'ML-FLAGSHIP');
  }

  @Public()
  @Post('availability')
  checkAvailability(@Body() dto: PublicQuoteDto) {
    return this.publicPortal.checkPublicAvailabilityAndQuote(dto);
  }

  @Public()
  @Post('bookings')
  createBooking(@Body() dto: PublicBookingDto) {
    return this.publicPortal.createPublicBooking(dto);
  }

  @Public()
  @Post('lookup')
  lookup(@Body() body: { reservationCode: string; email: string }) {
    return this.publicPortal.lookupReservation(body.reservationCode, body.email);
  }

  // Staff endpoint to generate a stay-specific QR portal link for a reservation
  @Get('stay-token/:reservationId')
  @RequirePermissions('reservations:view')
  generateStayToken(
    @CurrentSession() session: AuthenticatedSession,
    @Param('reservationId') reservationId: string,
  ) {
    return this.publicPortal.generateStaffStayToken(session, reservationId);
  }

  // Stay-Specific Guest QR Portal endpoints (authenticated via signed HMAC token)
  @Public()
  @Get('stay/:token')
  getStay(@Param('token') token: string) {
    return this.publicPortal.getStayPortalData(token);
  }

  @Public()
  @Post('stay/:token/check-in')
  preArrivalCheckIn(
    @Param('token') token: string,
    @Body()
    body: {
      idType?: string;
      idNumber: string;
      dietaryNotes?: string;
      preferences?: string;
      digitalSignature: string;
    },
  ) {
    return this.publicPortal.submitPreArrivalCheckIn(token, body);
  }

  @Public()
  @Post('stay/:token/requests')
  submitRequest(
    @Param('token') token: string,
    @Body() body: { category: string; description: string },
  ) {
    return this.publicPortal.submitStayServiceRequest(token, body);
  }

  @Public()
  @Post('stay/:token/orders')
  submitOrder(
    @Param('token') token: string,
    @Body() body: { items: Array<{ menuItemId: string; quantity: number }> },
  ) {
    return this.publicPortal.submitStayFoodOrder(token, body.items);
  }

  @Public()
  @Post('stay/:token/feedback')
  submitFeedback(
    @Param('token') token: string,
    @Body() body: { rating: number; comment: string },
  ) {
    return this.publicPortal.submitStayFeedback(token, body);
  }
}
