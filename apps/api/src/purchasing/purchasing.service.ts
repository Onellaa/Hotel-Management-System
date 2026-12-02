import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

const HIGH_VALUE_EXPENSE_THRESHOLD_LKR = 50000;

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class PurchasingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listSuppliers(propertyId: string) {
    const suppliers = await this.prisma.supplier.findMany({
      where: { propertyId },
      include: {
        invoices: { select: { amount: true, paidAmount: true, status: true } },
        purchaseOrders: { select: { id: true, status: true, totalAmount: true } },
      },
      orderBy: { name: 'asc' },
    });

    return suppliers.map((s) => {
      const totalBilled = round2(s.invoices.reduce((sum, i) => sum + Number(i.amount), 0));
      const totalPaid = round2(s.invoices.reduce((sum, i) => sum + Number(i.paidAmount), 0));
      return {
        ...s,
        totalBilled,
        totalPaid,
        outstandingBalance: round2(totalBilled - totalPaid),
      };
    });
  }

  async createSupplier(
    session: AuthenticatedSession,
    data: { name: string; contactName?: string; email?: string; phone?: string; category?: string },
  ) {
    const sup = await this.prisma.supplier.create({
      data: {
        propertyId: session.propertyId,
        name: data.name.trim(),
        contactName: data.contactName?.trim(),
        email: data.email?.trim().toLowerCase(),
        phone: data.phone?.trim(),
        category: data.category?.trim(),
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: sup.id,
      summary: `Registered supplier ${sup.name}.`,
    });

    return sup;
  }

  async listPurchaseOrders(propertyId: string) {
    return this.prisma.purchaseOrder.findMany({
      where: { propertyId },
      include: { supplier: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createPurchaseOrder(
    session: AuthenticatedSession,
    data: {
      supplierId: string;
      items: Array<{ name: string; quantity: number; unitPrice: number }>;
    },
  ) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: data.supplierId, propertyId: session.propertyId },
    });
    if (!supplier) throw new NotFoundException('Supplier not found.');
    if (!data.items?.length) throw new BadRequestException('At least one line item is required.');

    const totalAmount = round2(
      data.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0),
    );
    const count = await this.prisma.purchaseOrder.count({ where: { propertyId: session.propertyId } });
    const poNumber = `ML-PO-${new Date().getUTCFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const po = await this.prisma.purchaseOrder.create({
      data: {
        propertyId: session.propertyId,
        supplierId: supplier.id,
        poNumber,
        items: data.items as any,
        totalAmount,
        status: 'ORDERED',
      },
      include: { supplier: true },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'PO_CREATED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      summary: `Issued ${poNumber} to ${supplier.name} for LKR ${totalAmount}.`,
    });

    return po;
  }

  async updatePurchaseOrderStatus(session: AuthenticatedSession, id: string, status: string) {
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, propertyId: session.propertyId },
    });
    if (!po) throw new NotFoundException('Purchase order not found.');
    return this.prisma.purchaseOrder.update({ where: { id }, data: { status } });
  }

  async listSupplierInvoices(propertyId: string) {
    return this.prisma.supplierInvoice.findMany({
      where: { propertyId },
      include: { supplier: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createSupplierInvoice(
    session: AuthenticatedSession,
    data: {
      supplierId: string;
      invoiceNumber: string;
      amount: number;
      dueDate?: string;
    },
  ) {
    if (data.amount <= 0) throw new BadRequestException('Invoice amount must be greater than zero.');

    const existing = await this.prisma.supplierInvoice.findFirst({
      where: {
        propertyId: session.propertyId,
        supplierId: data.supplierId,
        invoiceNumber: data.invoiceNumber.trim(),
      },
    });
    if (existing) {
      throw new ConflictException(
        `Duplicate supplier invoice detected: ${data.invoiceNumber} already exists for this supplier.`,
      );
    }

    const inv = await this.prisma.supplierInvoice.create({
      data: {
        propertyId: session.propertyId,
        supplierId: data.supplierId,
        invoiceNumber: data.invoiceNumber.trim(),
        amount: round2(data.amount),
        dueDate: data.dueDate ? new Date(`${data.dueDate}T00:00:00.000Z`) : null,
        status: 'UNPAID',
      },
      include: { supplier: true },
    });

    return inv;
  }

  async paySupplierInvoice(
    session: AuthenticatedSession,
    invoiceId: string,
    paymentAmount: number,
  ) {
    if (paymentAmount <= 0) throw new BadRequestException('Payment amount must be positive.');
    const inv = await this.prisma.supplierInvoice.findFirst({
      where: { id: invoiceId, propertyId: session.propertyId },
      include: { supplier: true },
    });
    if (!inv) throw new NotFoundException('Supplier invoice not found.');

    const remaining = round2(Number(inv.amount) - Number(inv.paidAmount));
    if (paymentAmount > remaining) {
      throw new BadRequestException(`Payment exceeds remaining balance of LKR ${remaining}.`);
    }

    const newPaid = round2(Number(inv.paidAmount) + paymentAmount);
    const newStatus = newPaid >= Number(inv.amount) ? 'PAID' : 'PARTIAL';

    const updated = await this.prisma.supplierInvoice.update({
      where: { id: inv.id },
      data: { paidAmount: newPaid, status: newStatus },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'SUPPLIER_PAYMENT_RECORDED',
      entityType: 'SupplierInvoice',
      entityId: inv.id,
      summary: `Paid LKR ${paymentAmount} towards ${inv.supplier.name} invoice ${inv.invoiceNumber}.`,
    });

    return updated;
  }

  async listExpenses(propertyId: string) {
    const expenses = await this.prisma.expense.findMany({
      where: { propertyId },
      orderBy: { expenseDate: 'desc' },
      take: 150,
    });

    // Simple explainable anomaly flag: > 2x average expense amount
    const avg =
      expenses.length > 0
        ? expenses.reduce((s, e) => s + Number(e.amount), 0) / expenses.length
        : 0;

    return expenses.map((e) => ({
      ...e,
      isUnusual: avg > 0 && Number(e.amount) > avg * 2,
    }));
  }

  async createExpense(
    session: AuthenticatedSession,
    data: { category: string; description: string; amount: number; expenseDate: string },
  ) {
    if (data.amount <= 0) throw new BadRequestException('Expense amount must be positive.');
    const requiresApproval = data.amount >= HIGH_VALUE_EXPENSE_THRESHOLD_LKR;

    const expense = await this.prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          propertyId: session.propertyId,
          category: data.category.trim(),
          description: data.description.trim(),
          amount: round2(data.amount),
          expenseDate: new Date(`${data.expenseDate}T00:00:00.000Z`),
          status: requiresApproval ? 'PENDING_APPROVAL' : 'APPROVED',
        },
      });

      if (requiresApproval) {
        await tx.approval.create({
          data: {
            propertyId: session.propertyId,
            type: 'EXPENSE',
            entityType: 'Expense',
            entityId: created.id,
            requiredRole: 'MANAGEMENT',
            reason: `High-value expense (${data.category}): LKR ${data.amount} — ${data.description}`,
            requestedById: session.userId,
          },
        });
      }

      return created;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'EXPENSE_RECORDED',
      entityType: 'Expense',
      entityId: expense.id,
      summary: `Recorded expense (${data.category}) for LKR ${data.amount}.`,
    });

    return expense;
  }
}
