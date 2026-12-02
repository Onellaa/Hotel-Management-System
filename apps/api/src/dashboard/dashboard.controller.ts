import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BookingChannel } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

@ApiTags('Management Dashboard (M01)')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @RequirePermissions('dashboard:view')
  getSummary(
    @CurrentSession() session: AuthenticatedSession,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('roomCategoryId') roomCategoryId?: string,
    @Query('channel') channel?: BookingChannel,
  ) {
    return this.dashboardService.getSummary(session, {
      fromDate,
      toDate,
      roomCategoryId,
      channel,
    });
  }
}
