import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PaymentMethod, PaymentType } from '@prisma/client';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { BillingService } from './billing.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class PostChargeDto {
  @IsString()
  category: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  quantity?: number;

  @IsNumber()
  unitPrice: number;
}

class RecordPaymentDto {
  @IsEnum(PaymentType)
  paymentType: PaymentType;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  idempotencyKey?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class RequestRefundDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  reason: string;
}

@ApiTags('Billing & Payments (F02 & F03)')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('folios')
  @RequirePermissions('billing:view')
  listFolios(
    @CurrentSession() session: AuthenticatedSession,
    @Query('status') status?: string,
  ) {
    return this.billingService.listFolios(session.propertyId, status);
  }

  @Get('reconciliation')
  @RequirePermissions('payments:view')
  reconciliation(@CurrentSession() session: AuthenticatedSession) {
    return this.billingService.getReconciliationSummary(session.propertyId);
  }

  @Get('folios/:id')
  @RequirePermissions('billing:view')
  getFolio(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.billingService.getFolio(session.propertyId, id);
  }

  @Post('folios/:id/charges')
  @RequirePermissions('billing:manage')
  postCharge(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: PostChargeDto,
  ) {
    return this.billingService.postCharge(session, id, dto);
  }

  @Post('folios/:id/invoices/issue')
  @RequirePermissions('billing:manage')
  finalizeInvoice(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    return this.billingService.finalizeInvoice(session, id);
  }

  @Post('folios/:id/payments')
  @RequirePermissions('payments:manage')
  recordPayment(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.billingService.recordPayment(session, id, dto);
  }

  @Post('payments/:paymentId/refund')
  @RequirePermissions('payments:manage')
  requestRefund(
    @CurrentSession() session: AuthenticatedSession,
    @Param('paymentId') paymentId: string,
    @Body() dto: RequestRefundDto,
  ) {
    return this.billingService.requestRefund(session, paymentId, dto);
  }
}
