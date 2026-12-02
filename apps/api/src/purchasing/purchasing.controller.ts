import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { PurchasingService } from './purchasing.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateSupplierDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  category?: string;
}

class CreatePoDto {
  @IsString()
  supplierId: string;

  @IsArray()
  items: Array<{ name: string; quantity: number; unitPrice: number }>;
}

class CreateSupplierInvoiceDto {
  @IsString()
  supplierId: string;

  @IsString()
  invoiceNumber: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  dueDate?: string;
}

class PaySupplierInvoiceDto {
  @IsNumber()
  @Min(0.01)
  paymentAmount: number;
}

class CreateExpenseDto {
  @IsString()
  category: string;

  @IsString()
  description: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  expenseDate: string;
}

@ApiTags('Purchasing & Expenses (A01)')
@Controller('purchasing')
export class PurchasingController {
  constructor(private readonly purchasingService: PurchasingService) {}

  @Get('suppliers')
  @RequirePermissions('finance:reports:view')
  listSuppliers(@CurrentSession() session: AuthenticatedSession) {
    return this.purchasingService.listSuppliers(session.propertyId);
  }

  @Post('suppliers')
  @RequirePermissions('finance:reports:view')
  createSupplier(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateSupplierDto,
  ) {
    return this.purchasingService.createSupplier(session, dto);
  }

  @Get('purchase-orders')
  @RequirePermissions('finance:reports:view')
  listPos(@CurrentSession() session: AuthenticatedSession) {
    return this.purchasingService.listPurchaseOrders(session.propertyId);
  }

  @Post('purchase-orders')
  @RequirePermissions('finance:reports:view')
  createPo(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreatePoDto,
  ) {
    return this.purchasingService.createPurchaseOrder(session, dto);
  }

  @Patch('purchase-orders/:id/status')
  @RequirePermissions('finance:reports:view')
  updatePoStatus(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    return this.purchasingService.updatePurchaseOrderStatus(session, id, body.status);
  }

  @Get('supplier-invoices')
  @RequirePermissions('finance:reports:view')
  listInvoices(@CurrentSession() session: AuthenticatedSession) {
    return this.purchasingService.listSupplierInvoices(session.propertyId);
  }

  @Post('supplier-invoices')
  @RequirePermissions('finance:reports:view')
  createInvoice(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateSupplierInvoiceDto,
  ) {
    return this.purchasingService.createSupplierInvoice(session, dto);
  }

  @Post('supplier-invoices/:id/pay')
  @RequirePermissions('finance:reports:view')
  payInvoice(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: PaySupplierInvoiceDto,
  ) {
    return this.purchasingService.paySupplierInvoice(session, id, dto.paymentAmount);
  }

  @Get('expenses')
  @RequirePermissions('finance:reports:view')
  listExpenses(@CurrentSession() session: AuthenticatedSession) {
    return this.purchasingService.listExpenses(session.propertyId);
  }

  @Post('expenses')
  @RequirePermissions('finance:reports:view')
  createExpense(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.purchasingService.createExpense(session, dto);
  }
}
