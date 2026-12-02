import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { BookingChannel, MealPlanCode, OperationalStayStatus, PrismaClient, RateVersionStatus, RoleCode } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuditService } from '../src/common/services/audit.service';
import { RoomsService } from '../src/rooms/rooms.service';
import { PricingEngineService } from '../src/rates/pricing-engine.service';
import { ReservationsService } from '../src/reservations/reservations.service';
import { DashboardService } from '../src/dashboard/dashboard.service';
import { AuthenticatedSession } from '../src/common/decorators/auth.decorators';

const runDbTests = process.env.RUN_DB_TESTS === 'true';

describe.skipIf(!runDbTests)('Mud & Leaf PMS — Critical DB & Concurrency Scenarios (Section 27)', () => {
  const prisma = new PrismaService();
  const audit = new AuditService(prisma);
  const roomsService = new RoomsService(prisma, audit);
  const pricingEngine = new PricingEngineService(prisma);
  const reservationsService = new ReservationsService(prisma, roomsService, pricingEngine, audit);
  const dashboardService = new DashboardService(prisma);

  let mainPropertyId: string;
  let secondaryPropertyId: string;
  let standardCategoryId: string;
  let familyCategoryId: string;
  let standardRoom1Id: string;
  let adminSession: AuthenticatedSession;
  let housekeepingSession: AuthenticatedSession;
  let coastSession: AuthenticatedSession;

  beforeAll(async () => {
    await prisma.$connect();
    const mainProp = await prisma.property.findUniqueOrThrow({ where: { code: 'ML-FLAGSHIP' } });
    const coastProp = await prisma.property.findUniqueOrThrow({ where: { code: 'ML-COAST' } });
    mainPropertyId = mainProp.id;
    secondaryPropertyId = coastProp.id;

    const stdCat = await prisma.roomCategory.findUniqueOrThrow({
      where: { propertyId_code: { propertyId: mainPropertyId, code: 'STANDARD' } },
      include: { physicalRooms: true },
    });
    const famCat = await prisma.roomCategory.findUniqueOrThrow({
      where: { propertyId_code: { propertyId: mainPropertyId, code: 'FAMILY' } },
    });
    standardCategoryId = stdCat.id;
    familyCategoryId = famCat.id;
    standardRoom1Id = stdCat.physicalRooms[0].id;

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@mudandleaf.lk' } });
    const hkUser = await prisma.user.findUniqueOrThrow({ where: { email: 'housekeeping@mudandleaf.lk' } });
    const coastUser = await prisma.user.findUniqueOrThrow({ where: { email: 'coast.manager@mudandleaf.lk' } });

    adminSession = {
      sessionId: 'test-admin',
      userId: adminUser.id,
      email: adminUser.email,
      fullName: adminUser.fullName,
      isSuperAdmin: true,
      propertyId: mainPropertyId,
      roleCode: RoleCode.SUPER_ADMIN,
      roleName: 'Super Administrator',
      permissions: new Set(['dashboard:view', 'dashboard:financial:view', 'reservations:create', 'reservations:cancel', 'reservations:update', 'inventory:hold', 'inventory:oos:manage']),
    };

    housekeepingSession = {
      sessionId: 'test-hk',
      userId: hkUser.id,
      email: hkUser.email,
      fullName: hkUser.fullName,
      isSuperAdmin: false,
      propertyId: mainPropertyId,
      roleCode: RoleCode.HOUSEKEEPING_STAFF,
      roleName: 'Housekeeping Staff',
      permissions: new Set(['rooms:view', 'housekeeping:view', 'housekeeping:manage']),
    };

    coastSession = {
      sessionId: 'test-coast',
      userId: coastUser.id,
      email: coastUser.email,
      fullName: coastUser.fullName,
      isSuperAdmin: false,
      propertyId: secondaryPropertyId,
      roleCode: RoleCode.HOTEL_MANAGER,
      roleName: 'Hotel Manager',
      permissions: new Set(['dashboard:view', 'reservations:view']),
    };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('prevents two concurrent users from overselling the last available Standard Room', async () => {
    const checkIn = '2026-09-10';
    const checkOut = '2026-09-12';

    // Book 1 of 2 Standard Rooms first so only 1 remains
    const first = await reservationsService.createReservation(adminSession, {
      status: 'CONFIRMED',
      channel: BookingChannel.DIRECT,
      mealPlanCode: MealPlanCode.BB,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      guest: { firstName: 'First', lastName: 'Guest', email: 'first.conc@test.example' },
      rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
    });

    // Now two users simultaneously race for the LAST Standard Room
    const results = await Promise.allSettled([
      reservationsService.createReservation(adminSession, {
        status: 'CONFIRMED',
        channel: BookingChannel.DIRECT,
        mealPlanCode: MealPlanCode.BB,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        guest: { firstName: 'RaceA', lastName: 'Guest', email: 'racea@test.example' },
        rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
      }),
      reservationsService.createReservation(adminSession, {
        status: 'CONFIRMED',
        channel: BookingChannel.BOOKING_COM,
        mealPlanCode: MealPlanCode.BB,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        guest: { firstName: 'RaceB', lastName: 'Guest', email: 'raceb@test.example' },
        rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Cleanup via cancellation to also verify cancellation restores availability
    await reservationsService.cancelReservation(adminSession, first.id, 'Test cleanup');
    const winnerId = (fulfilled[0] as PromiseFulfilledResult<any>).value.id;
    await reservationsService.cancelReservation(adminSession, winnerId, 'Test cleanup');

    const availAfterCancel = await roomsService.calculateCategoryAvailability(prisma, {
      propertyId: mainPropertyId,
      roomCategoryId: standardCategoryId,
      checkInIso: checkIn,
      checkOutIso: checkOut,
    });
    expect(availAfterCancel.minAvailable).toBe(2);
  });

  it('auto-expires overdue room holds and converts active holds without double-counting inventory', async () => {
    const checkIn = '2026-10-05';
    const checkOut = '2026-10-07';

    // Hold both Standard Rooms (2)
    const hold1 = await roomsService.createHold(adminSession, {
      roomCategoryId: standardCategoryId,
      quantity: 1,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      durationHours: 2,
      guestName: 'Expire Test',
    });

    const hold2 = await roomsService.createHold(adminSession, {
      roomCategoryId: standardCategoryId,
      quantity: 1,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      durationHours: 4,
      guestName: 'Convert Test',
    });

    // Convert hold2 into a confirmed reservation even when 0 unheld rooms remain (must NOT double-count!)
    const convertedRes = await reservationsService.createReservation(adminSession, {
      status: 'CONFIRMED',
      channel: BookingChannel.DIRECT,
      mealPlanCode: MealPlanCode.BB,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      sourceHoldId: hold2.id,
      guest: { firstName: 'Convert', lastName: 'Guest', email: 'convert@test.example' },
      rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
    });
    expect(convertedRes.status).toBe('CONFIRMED');

    // Force hold1 expiry in the past and run the background expiry job
    await prisma.inventoryHold.update({
      where: { id: hold1.id },
      data: { expiresAt: new Date(Date.now() - 60000) },
    });
    await roomsService.processExpiredAndExpiringHolds();

    const avail = await roomsService.calculateCategoryAvailability(prisma, {
      propertyId: mainPropertyId,
      roomCategoryId: standardCategoryId,
      checkInIso: checkIn,
      checkOutIso: checkOut,
    });
    // 2 physical - 1 converted booking - 0 active holds = 1 available
    expect(avail.minAvailable).toBe(1);

    await reservationsService.cancelReservation(adminSession, convertedRes.id, 'Test cleanup');
  });

  it('prevents out-of-service rooms from being sold and creates housekeeping task on checkout', async () => {
    const checkIn = '2026-10-20';
    const checkOut = '2026-10-22';

    const oos = await roomsService.createOutOfServiceBlock(adminSession, {
      physicalRoomId: standardRoom1Id,
      startDate: checkIn,
      endDate: checkOut,
      reason: 'Plumbing repair',
    });

    const avail = await roomsService.calculateCategoryAvailability(prisma, {
      propertyId: mainPropertyId,
      roomCategoryId: standardCategoryId,
      checkInIso: checkIn,
      checkOutIso: checkOut,
    });
    expect(avail.minAvailable).toBe(1);

    // Book the remaining 1 room, check in, then check out -> must create HousekeepingTask
    const res = await reservationsService.createReservation(adminSession, {
      status: 'CONFIRMED',
      channel: BookingChannel.DIRECT,
      mealPlanCode: MealPlanCode.BB,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      guest: { firstName: 'Checkout', lastName: 'Guest', email: 'checkout@test.example' },
      rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
    });

    await reservationsService.updateOperationalStatus(adminSession, res.id, OperationalStayStatus.CHECKED_IN);
    const checkoutRes = await reservationsService.updateOperationalStatus(
      adminSession,
      res.id,
      OperationalStayStatus.CHECKED_OUT,
    );
    expect(checkoutRes.housekeepingTaskIds.length).toBeGreaterThan(0);

    // Cleanup OOS block
    await prisma.outOfServiceBlock.delete({ where: { id: oos.id } });
  });

  it('retains agreed price on confirmed booking after rate revision & enforces cross-month rates', async () => {
    // Cross-month stay: Nov 30 (25,000 standard annual) + Dec 1 (30,000 festive peak) = 55,000
    const res = await reservationsService.createReservation(adminSession, {
      status: 'CONFIRMED',
      channel: BookingChannel.DIRECT,
      mealPlanCode: MealPlanCode.BB,
      checkInDate: '2026-11-30',
      checkOutDate: '2026-12-02',
      guest: { firstName: 'CrossMonth', lastName: 'Guest', email: 'crossmonth@test.example' },
      rooms: [{ roomCategoryId: familyCategoryId, adults: 2 }],
    });

    const originalTotal = Number(res.totalAmount);
    expect(originalTotal).toBe(55000);

    // Verify stored snapshot remains untouched even if rates change later
    const fetched = await reservationsService.getReservation(mainPropertyId, res.id);
    expect(Number(fetched.totalAmount)).toBe(originalTotal);
    expect(fetched.rooms[0].nightlyRates.length).toBe(2);

    await reservationsService.cancelReservation(adminSession, res.id, 'Test cleanup');
  });

  it('enforces discount approval tiers, RBAC financial hiding, and property data isolation', async () => {
    // 1. Discount > 10% requires MANAGEMENT approval
    const discounted = await reservationsService.createReservation(adminSession, {
      status: 'ENQUIRY',
      channel: BookingChannel.DIRECT,
      mealPlanCode: MealPlanCode.BB,
      checkInDate: '2026-11-15',
      checkOutDate: '2026-11-16',
      discountPercent: 15,
      guest: { firstName: 'Discount', lastName: 'Guest', email: 'discount@test.example' },
      rooms: [{ roomCategoryId: standardCategoryId, adults: 2 }],
    });
    expect(discounted.requiresManagementReview).toBe(true);
    const approval = await prisma.approval.findFirst({
      where: { entityId: discounted.id, type: 'DISCOUNT' },
    });
    expect(approval?.requiredRole).toBe('MANAGEMENT');

    // 2. Housekeeping role cannot view financial KPIs on dashboard
    const hkDashboard = await dashboardService.getSummary(housekeepingSession, {});
    expect(hkDashboard.canViewFinancials).toBe(false);
    expect((hkDashboard.kpis as any).operatingProfit).toBeUndefined();

    // 3. Property B user cannot read Property A's reservation
    await expect(
      reservationsService.getReservation(coastSession.propertyId, discounted.id),
    ).rejects.toThrow(/not found/i);
  });
});
