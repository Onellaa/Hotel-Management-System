import { describe, it, expect, vi } from 'vitest';
import { RoleCode } from '@prisma/client';
import { PurchasingService } from '../src/purchasing/purchasing.service';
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
  permissions: new Set(['finance:reports:view']),
};

describe('PurchasingService — Duplicate Invoices & Expense Controls (Section 15)', () => {
  it('detects and rejects duplicate supplier invoice numbers for the same supplier', async () => {
    const mockPrisma = {
      supplierInvoice: {
        findFirst: vi.fn().mockResolvedValue({ id: 'inv-1', invoiceNumber: 'SUP-001' }),
      },
    } as any;

    const service = new PurchasingService(mockPrisma, { log: vi.fn() } as any);

    await expect(
      service.createSupplierInvoice(mockSession, {
        supplierId: 'sup-1',
        invoiceNumber: 'SUP-001',
        amount: 15000,
      }),
    ).rejects.toThrow(/Duplicate supplier invoice/i);
  });

  it('prevents over-paying a supplier invoice beyond its remaining balance', async () => {
    const mockPrisma = {
      supplierInvoice: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'inv-1',
          invoiceNumber: 'SUP-002',
          amount: 30000,
          paidAmount: 25000,
          supplier: { name: 'Demo Supplier' },
        }),
      },
    } as any;

    const service = new PurchasingService(mockPrisma, { log: vi.fn() } as any);

    await expect(
      service.paySupplierInvoice(mockSession, 'inv-1', 6000),
    ).rejects.toThrow(/exceeds remaining balance/i);
  });
});
