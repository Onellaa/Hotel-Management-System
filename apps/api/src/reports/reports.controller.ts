import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

@ApiTags('Financial Reporting (M02)')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('financial-suite')
  @RequirePermissions('finance:reports:view')
  getFinancialSuite(
    @CurrentSession() session: AuthenticatedSession,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.reportsService.getFinancialReportSuite(
      session.propertyId,
      fromDate,
      toDate,
    );
  }
}
