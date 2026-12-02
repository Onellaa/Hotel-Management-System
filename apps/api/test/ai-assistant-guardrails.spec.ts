import { describe, it, expect, vi } from 'vitest';
import { RoleCode } from '@prisma/client';
import { IntelligenceService } from '../src/intelligence/intelligence.service';
import { AuthenticatedSession } from '../src/common/decorators/auth.decorators';

const housekeepingSession: AuthenticatedSession = {
  sessionId: 'sess-hk',
  userId: 'user-hk',
  email: 'housekeeping@mudandleaf.lk',
  fullName: 'Housekeeping Staff',
  isSuperAdmin: false,
  propertyId: 'prop-1',
  roleCode: RoleCode.HOUSEKEEPING_STAFF,
  roleName: 'Housekeeping Staff',
  permissions: new Set(['rooms:view', 'housekeeping:view']),
};

describe('IntelligenceService — AI Assistant Permission Guardrails (Section 20 & 27)', () => {
  it('blocks unauthorized users from querying guest outstanding payments via AI Assistant', async () => {
    const mockPrisma = { guestFolio: { findMany: vi.fn() } } as any;
    const service = new IntelligenceService(mockPrisma, {} as any, {} as any, {} as any);

    const res = await service.askAssistant(
      housekeepingSession,
      'Which guests have outstanding payments?',
    );

    expect(res.dataType).toBe('ACCESS_RESTRICTED');
    expect(mockPrisma.guestFolio.findMany).not.toHaveBeenCalled();
  });

  it('blocks unauthorized users from querying channel revenue & profit via AI Assistant', async () => {
    const mockPrisma = { reservation: { findMany: vi.fn() } } as any;
    const service = new IntelligenceService(mockPrisma, {} as any, {} as any, {} as any);

    const res = await service.askAssistant(
      housekeepingSession,
      'Which booking channel generates the highest profit?',
    );

    expect(res.dataType).toBe('ACCESS_RESTRICTED');
    expect(mockPrisma.reservation.findMany).not.toHaveBeenCalled();
  });
});
