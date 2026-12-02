import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMethod, PaymentType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listFolios(propertyId: string, status?: string) {
    return this.prisma.guestFolio.findMany({
      where: {
        propertyId,
        ...(status ? { status } : {}),
      },
      include: {
        reservation: {
          include: {
            guest: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
            rooms: { include: { roomCategory: { select: { name: true } }, physicalRoom: { select: { roomNumber: true } } } },
          },
        },
        invoices: { include: { lines: true }, orderBy: { createdAt: 'desc' } },
        payments: { include: { refunds: true }, orderBy: { receivedAt: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }

  async getFolio(propertyId: string, folioId: string) {
    const folio = await this.prisma.guestFolio.findFirst({
      where: { id: folioId, propertyId },
      include: {
        reservation: {
          include: {
            guest: true,
            rooms: {
              include: {
                roomCategory: true,
                physicalRoom: true,
                nightlyRates: { orderBy: { stayDate: 'asc' } },
              },
            },
          },
        },
        invoices: { include: { lines: { orderBy: { postedAt: 'asc' } } }, orderBy: { createdAt: 'desc' } },
        payments: { include: { refunds: true }, orderBy: { receivedAt: 'desc' } },
      },
    });
    if (!folio) throw new NotFoundException('Guest folio not found.');
    return folio;
  }

  /**
   * Post a charge or controlled reversal/adjustment onto a guest folio.
   * Finalized invoices are never mutated; new charges or reversals attach to an open draft invoice.
   */
  async postCharge(
    session: AuthenticatedSession,
    folioId: string,
    data: {
      category: string;
      description: string;
      quantity?: number;
      unitPrice: number;
    },
  ) {
    const folio = await this.prisma.guestFolio.findFirst({
      where: { id: folioId, propertyId: session.propertyId },
      include: { reservation: true, invoices: { where: { isFinalized: false }, take: 1 } },
    });
    if (!folio) throw new NotFoundException('Guest folio not found.');

    const qty = data.quantity ?? 1;
    const isReversal = data.category === 'REVERSAL' || data.category === 'ADJUSTMENT';
    if (!isReversal && data.unitPrice < 0) {
      throw new BadRequestException(
        'Negative amounts are only permitted via controlled REVERSAL or ADJUSTMENT entries.',
      );
    }

    const lineTotal = round2(qty * data.unitPrice);

    const policy = await this.prisma.propertyPolicy.findUnique({
      where: { propertyId: session.propertyId },
    });
    const taxRate = Number(policy?.taxRatePercent ?? 0);
    const serviceRate = Number(policy?.serviceChargePercent ?? 0);
    const prefix = policy?.invoicePrefix || 'ML-INV';

    const result = await this.prisma.$transaction(async (tx) => {
      let invoiceId = folio.invoices[0]?.id;
      if (!invoiceId) {
        const invCount = await tx.invoice.count({ where: { propertyId: session.propertyId } });
        const invNum = `${prefix}-${new Date().getUTCFullYear()}-${String(invCount + 1).padStart(5, '0')}`;
        const inv = await tx.invoice.create({
          data: {
            propertyId: session.propertyId,
            folioId: folio.id,
            invoiceNumber: invNum,
            subtotal: 0,
            taxTotal: 0,
            grandTotal: 0,
            status: 'DRAFT',
            isFinalized: false,
          },
        });
        invoiceId = inv.id;
      }

      const line = await tx.invoiceLine.create({
        data: {
          invoiceId,
          category: data.category,
          description: data.description.trim(),
          quantity: qty,
          unitPrice: data.unitPrice,
          lineTotal,
        },
      });

      // Recompute invoice totals
      const allLines = await tx.invoiceLine.findMany({ where: { invoiceId } });
      const subtotal = round2(allLines.reduce((s, l) => s + Number(l.lineTotal), 0));
      const taxTotal = round2(subtotal * ((taxRate + serviceRate) / 100));
      const grandTotal = round2(subtotal + taxTotal);

      await tx.invoice.update({
        where: { id: invoiceId },
        data: { subtotal, taxTotal, grandTotal },
      });

      const newTotalCharges = round2(Number(folio.totalCharges) + lineTotal);
      const newBalanceDue = round2(
        newTotalCharges - Number(folio.totalPaid) + Number(folio.totalRefunded),
      );

      const updatedFolio = await tx.guestFolio.update({
        where: { id: folio.id },
        data: {
          totalCharges: newTotalCharges,
          balanceDue: newBalanceDue,
          status: newBalanceDue <= 0 ? 'SETTLED' : 'OPEN',
        },
      });

      return { line, folio: updatedFolio };
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: isReversal ? 'BILLING_REVERSAL_POSTED' : 'BILLING_CHARGE_POSTED',
      entityType: 'GuestFolio',
      entityId: folio.id,
      summary: `Posted ${data.category} (${data.description}) for LKR ${lineTotal} on ${folio.folioNumber}.`,
    });

    return result;
  }

  async finalizeInvoice(session: AuthenticatedSession, folioId: string) {
    const folio = await this.prisma.guestFolio.findFirst({
      where: { id: folioId, propertyId: session.propertyId },
      include: {
        reservation: true,
        invoices: { where: { isFinalized: false }, include: { lines: true }, take: 1 },
      },
    });
    if (!folio) throw new NotFoundException('Guest folio not found.');

    const policy = await this.prisma.propertyPolicy.findUnique({
      where: { propertyId: session.propertyId },
    });
    const taxRate = Number(policy?.taxRatePercent ?? 0);
    const serviceRate = Number(policy?.serviceChargePercent ?? 0);
    const prefix = policy?.invoicePrefix || 'ML-INV';

    const invoice = await this.prisma.$transaction(async (tx) => {
      if (folio.invoices[0]) {
        return tx.invoice.update({
          where: { id: folio.invoices[0].id },
          data: { status: 'ISSUED', isFinalized: true, issuedAt: new Date() },
          include: { lines: true },
        });
      }

      // Generate a finalized invoice from the reservation room total if no draft exists
      const invCount = await tx.invoice.count({ where: { propertyId: session.propertyId } });
      const invNum = `${prefix}-${new Date().getUTCFullYear()}-${String(invCount + 1).padStart(5, '0')}`;
      const subtotal = Number(folio.reservation.totalAmount);
      const taxTotal = round2(subtotal * ((taxRate + serviceRate) / 100));
      const grandTotal = round2(subtotal + taxTotal);

      return tx.invoice.create({
        data: {
          propertyId: session.propertyId,
          folioId: folio.id,
          invoiceNumber: invNum,
          subtotal,
          discountTotal: Number(folio.reservation.discountAmount),
          taxTotal,
          grandTotal,
          status: 'ISSUED',
          isFinalized: true,
          lines: {
            create: {
              category: 'ROOM',
              description: `Accommodation & Meal Plan (${folio.reservation.reservationCode}, ${folio.reservation.nights} nights)`,
              quantity: 1,
              unitPrice: subtotal,
              lineTotal: subtotal,
            },
          },
        },
        include: { lines: true },
      });
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'INVOICE_FINALIZED',
      entityType: 'Invoice',
      entityId: invoice.id,
      summary: `Finalized invoice ${invoice.invoiceNumber} (LKR ${invoice.grandTotal}) on ${folio.folioNumber}.`,
    });

    return invoice;
  }

  /**
   * Idempotent Payment Recording (Section 12 & 27).
   * Duplicate idempotencyKey returns existing transaction without double-posting.
   * Never accepts or stores raw payment card numbers.
   */
  async recordPayment(
    session: AuthenticatedSession,
    folioId: string,
    data: {
      paymentType: PaymentType;
      method: PaymentMethod;
      amount: number;
      referenceNumber?: string;
      idempotencyKey?: string;
      notes?: string;
    },
  ) {
    if (data.amount <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero.');
    }

    // Idempotency guard against duplicate webhook/UI submissions
    if (data.idempotencyKey?.trim()) {
      const existing = await this.prisma.paymentTransaction.findUnique({
        where: { idempotencyKey: data.idempotencyKey.trim() },
      });
      if (existing) {
        return { transaction: existing, duplicatePrevented: true };
      }
    }

    const folio = await this.prisma.guestFolio.findFirst({
      where: { id: folioId, propertyId: session.propertyId },
    });
    if (!folio) throw new NotFoundException('Guest folio not found.');

    const result = await this.prisma.$transaction(async (tx) => {
      const count = await tx.paymentTransaction.count({
        where: { propertyId: session.propertyId },
      });
      const receiptNumber = `ML-RCP-${new Date().getUTCFullYear()}-${String(count + 1).padStart(5, '0')}-${Math.floor(10 + Math.random() * 89)}`;

      const txn = await tx.paymentTransaction.create({
        data: {
          propertyId: session.propertyId,
          folioId: folio.id,
          receiptNumber,
          idempotencyKey: data.idempotencyKey?.trim() || null,
          paymentType: data.paymentType,
          method: data.method,
          amount: round2(data.amount),
          referenceNumber: data.referenceNumber?.trim(),
          recordedById: session.userId,
          notes: data.notes?.trim(),
        },
      });

      const newTotalPaid = round2(Number(folio.totalPaid) + data.amount);
      const newBalanceDue = round2(
        Number(folio.totalCharges) - newTotalPaid + Number(folio.totalRefunded),
      );

      const updatedFolio = await tx.guestFolio.update({
        where: { id: folio.id },
        data: {
          totalPaid: newTotalPaid,
          balanceDue: newBalanceDue,
          status: newBalanceDue <= 0 ? 'SETTLED' : 'OPEN',
        },
      });

      return { transaction: txn, folio: updatedFolio, duplicatePrevented: false };
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'PAYMENT_RECORDED',
      entityType: 'PaymentTransaction',
      entityId: result.transaction.id,
      summary: `Recorded ${data.method} ${data.paymentType} payment of LKR ${data.amount} (${result.transaction.receiptNumber}).`,
    });

    return result;
  }

  async requestRefund(
    session: AuthenticatedSession,
    paymentId: string,
    data: { amount: number; reason: string },
  ) {
    const payment = await this.prisma.paymentTransaction.findFirst({
      where: { id: paymentId, propertyId: session.propertyId },
      include: { refunds: true },
    });
    if (!payment) throw new NotFoundException('Payment transaction not found.');

    const alreadyRefunded = payment.refunds
      .filter((r) => r.status !== 'REJECTED')
      .reduce((s, r) => s + Number(r.amount), 0);

    if (data.amount <= 0 || data.amount > Number(payment.amount) - alreadyRefunded) {
      throw new BadRequestException('Invalid refund amount: exceeds remaining refundable payment balance.');
    }

    const [refund, approval] = await this.prisma.$transaction(async (tx) => {
      const rf = await tx.refund.create({
        data: {
          propertyId: session.propertyId,
          paymentTransactionId: payment.id,
          amount: round2(data.amount),
          reason: data.reason.trim(),
          status: 'PENDING',
        },
      });
      const ap = await tx.approval.create({
        data: {
          propertyId: session.propertyId,
          type: 'REFUND',
          entityType: 'Refund',
          entityId: rf.id,
          requiredRole: 'MANAGEMENT',
          reason: `Refund LKR ${data.amount} on receipt ${payment.receiptNumber}: ${data.reason.trim()}`,
          requestedById: session.userId,
        },
      });
      return [rf, ap];
    });

    return { refund, approval };
  }

  async getReconciliationSummary(propertyId: string) {
    const [payments, folios, refunds] = await Promise.all([
      this.prisma.paymentTransaction.findMany({
        where: { propertyId },
        orderBy: { receivedAt: 'desc' },
        take: 200,
      }),
      this.prisma.guestFolio.findMany({
        where: { propertyId, balanceDue: { gt: 0 } },
        include: {
          reservation: {
            select: {
              reservationCode: true,
              checkOutDate: true,
              guest: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.prisma.refund.findMany({ where: { propertyId } }),
    ]);

    const byMethod: Record<string, number> = {};
    for (const p of payments) {
      byMethod[p.method] = round2((byMethod[p.method] ?? 0) + Number(p.amount));
    }

    const totalCollected = round2(payments.reduce((s, p) => s + Number(p.amount), 0));
    const totalOutstanding = round2(folios.reduce((s, f) => s + Number(f.balanceDue), 0));
    const totalRefundsPending = round2(
      refunds.filter((r) => r.status === 'PENDING').reduce((s, r) => s + Number(r.amount), 0),
    );

    return {
      totalCollected,
      totalOutstanding,
      totalRefundsPending,
      byMethod,
      outstandingFolios: folios.map((f) => ({
        folioId: f.id,
        folioNumber: f.folioNumber,
        reservationCode: f.reservation.reservationCode,
        guestName: `${f.reservation.guest.firstName} ${f.reservation.guest.lastName}`,
        checkOutDate: f.reservation.checkOutDate,
        balanceDue: Number(f.balanceDue),
      })),
    };
  }
}
