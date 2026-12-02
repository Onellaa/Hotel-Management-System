import { describe, it, expect, vi } from 'vitest';
import { PaymentMethod, PaymentType, RoleCode } from '@prisma/client';
import { BillingService } from '../src/billing/billing.service';
import { AuthenticatedSession } from '../src/common/decorators/auth.decorators';

const mockSession: AuthenticatedSession = {
  sessionId: 'sess-1',
  userId: 'user-1',
  email: 'accountant@mudandleaf.lk',
  fullName: 'Accountant',
  isSuperAdmin: false,
  propertyId: 'prop-1',
  roleCode: RoleCode.ACCOUNTANT,
  roleName: 'Accountant',
  permissions: new Set(['billing:manage', 'payments:manage']),
};

describe('BillingService — Idempotency & Controlled Reversals (Section 11, 12 & 27)', () => {
  it('prevents duplicate payment transactions when the same idempotencyKey is submitted twice', async () => {
    const existingTxn = {
      id: 'txn-1',
      receiptNumber: 'ML-RCP-2026-00001-12',
      idempotencyKey: 'webhook-evt-999',
      amount: 25000,
    };

    const mockPrisma = {
      paymentTransaction: {
        findUnique: vi.fn().mockResolvedValue(existingTxn),
      },
      $transaction: vi.fn(),
    } as any;

    const mockAudit = { log: vi.fn() } as any;
    const service = new BillingService(mockPrisma, mockAudit);

    const res = await service.recordPayment(mockSession, 'folio-1', {
      paymentType: PaymentType.ADVANCE,
      method: PaymentMethod.ONLINE_GATEWAY,
      amount: 25000,
      idempotencyKey: 'webhook-evt-999',
    });

    expect(res.duplicatePrevented).toBe(true);
    expect(res.transaction).toEqual(existingTxn);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects negative unit prices unless posted as a controlled REVERSAL or ADJUSTMENT', async () => {
    const mockPrisma = {
      guestFolio: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'folio-1',
          folioNumber: 'ML-FOL-00001',
          totalCharges: 50000,
          totalPaid: 0,
          totalRefunded: 0,
          invoices: [],
        }),
      },
    } as any;

    const service = new BillingService(mockPrisma, { log: vi.fn() } as any);

    await expect(
      service.postCharge(mockSession, 'folio-1', {
        category: 'FNB',
        description: 'Invalid negative FNB charge',
        quantity: 1,
        unitPrice: -1500,
      }),
    ).rejects.toThrow(/REVERSAL or ADJUSTMENT/i);
  });

  it('rejects refund requests exceeding the remaining refundable payment amount', async () => {
    const mockPrisma = {
      paymentTransaction: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'txn-1',
          receiptNumber: 'ML-RCP-00001',
          amount: 20000,
          refunds: [{ amount: 15000, status: 'PROCESSED' }],
        }),
      },
    } as any;

    const service = new BillingService(mockPrisma, { log: vi.fn() } as any);

    await expect(
      service.requestRefund(mockSession, 'txn-1', {
        amount: 6000,
        reason: 'Over-refund attempt',
      }),
    ).rejects.toThrow(/exceeds remaining refundable/i);
  });
});
