import { PrismaClient, RoleCode, BookingChannel, MealPlanCode, RateVersionStatus, ReservationStatus, OperationalStayStatus, RoomHousekeepingStatus, PaymentMethod, PaymentType } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

const ALL_PERMISSIONS: Array<{ code: string; module: string; description: string }> = [
  { code: 'dashboard:view', module: 'M01', description: 'View operational management dashboard' },
  { code: 'dashboard:financial:view', module: 'M01', description: 'View financial KPIs and revenue analytics' },
  { code: 'users:view', module: 'S01', description: 'View staff accounts' },
  { code: 'users:manage', module: 'S01', description: 'Create, update, and deactivate staff accounts' },
  { code: 'roles:manage', module: 'S01', description: 'Manage roles and permission overrides' },
  { code: 'property:manage', module: 'S01', description: 'Configure hotel properties' },
  { code: 'policies:manage', module: 'S01', description: 'Configure and approve hotel management policies' },
  { code: 'audit:view', module: 'S01', description: 'Inspect immutable audit trail' },
  { code: 'backup:manage', module: 'S01', description: 'Trigger and inspect database backups' },
  { code: 'approvals:view', module: 'S01', description: 'View pending approval requests' },
  { code: 'approvals:decide:manager', module: 'S01', description: 'Approve manager-tier requests (discounts <=10%)' },
  { code: 'approvals:decide:management', module: 'S01', description: 'Approve management-tier requests (rates, >10% discounts, comp stays, OOS restore)' },
  { code: 'rooms:view', module: 'R02', description: 'View room categories and physical rooms' },
  { code: 'rooms:manage', module: 'R02', description: 'Create and update room categories and physical rooms' },
  { code: 'inventory:view', module: 'R02', description: 'View room availability matrix and holds' },
  { code: 'inventory:hold', module: 'R02', description: 'Place and release temporary room holds' },
  { code: 'inventory:oos:manage', module: 'R02', description: 'Block rooms out-of-service and request restoration' },
  { code: 'rates:view', module: 'R03', description: 'View rate charts and calculate quotations' },
  { code: 'rates:manage', module: 'R03', description: 'Create and edit draft rate charts' },
  { code: 'rates:approve', module: 'R03', description: 'Approve and publish rate charts' },
  { code: 'reservations:view', module: 'R01', description: 'View reservations, calendar, and waitlist' },
  { code: 'reservations:create', module: 'R01', description: 'Create enquiries and reservations' },
  { code: 'reservations:update', module: 'R01', description: 'Modify and confirm reservations' },
  { code: 'reservations:cancel', module: 'R01', description: 'Cancel reservations' },
  { code: 'guests:view', module: 'G01', description: 'View guest profiles' },
  { code: 'guests:manage', module: 'G01', description: 'Create and update guest profiles' },
  { code: 'front_office:manage', module: 'F01', description: 'Check-in, check-out, and allocate physical rooms' },
  { code: 'billing:view', module: 'F02', description: 'View guest folios and invoices' },
  { code: 'billing:manage', module: 'F02', description: 'Post charges and issue invoices' },
  { code: 'payments:view', module: 'F03', description: 'View payment transactions and balances' },
  { code: 'payments:manage', module: 'F03', description: 'Record payments and initiate refunds' },
  { code: 'housekeeping:view', module: 'O01', description: 'View housekeeping tasks and room statuses' },
  { code: 'housekeeping:manage', module: 'O01', description: 'Update room cleaning and inspection status' },
  { code: 'finance:reports:view', module: 'M02', description: 'Access financial reports and P&L data' },
];

const ROLE_PERMISSION_MATRIX: Record<RoleCode, string[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS.map((p) => p.code),
  HOTEL_OWNER: ALL_PERMISSIONS.map((p) => p.code),
  HOTEL_MANAGER: [
    'dashboard:view', 'dashboard:financial:view', 'users:view', 'users:manage', 'policies:manage',
    'audit:view', 'approvals:view', 'approvals:decide:manager', 'approvals:decide:management',
    'rooms:view', 'rooms:manage', 'inventory:view', 'inventory:hold', 'inventory:oos:manage',
    'rates:view', 'rates:manage', 'rates:approve', 'reservations:view', 'reservations:create',
    'reservations:update', 'reservations:cancel', 'guests:view', 'guests:manage',
    'front_office:manage', 'billing:view', 'billing:manage', 'payments:view', 'payments:manage',
    'housekeeping:view', 'housekeeping:manage', 'finance:reports:view',
  ],
  RESERVATION_OFFICER: [
    'dashboard:view', 'rooms:view', 'inventory:view', 'inventory:hold', 'rates:view',
    'reservations:view', 'reservations:create', 'reservations:update', 'reservations:cancel',
    'guests:view', 'guests:manage', 'approvals:view',
  ],
  FRONT_OFFICE_OFFICER: [
    'dashboard:view', 'rooms:view', 'inventory:view', 'reservations:view', 'reservations:update',
    'guests:view', 'guests:manage', 'front_office:manage', 'billing:view', 'billing:manage',
    'payments:view', 'payments:manage', 'housekeeping:view',
  ],
  ACCOUNTANT: [
    'dashboard:view', 'dashboard:financial:view', 'rates:view', 'reservations:view',
    'billing:view', 'billing:manage', 'payments:view', 'payments:manage',
    'finance:reports:view', 'audit:view', 'approvals:view',
  ],
  HOUSEKEEPING_STAFF: ['rooms:view', 'housekeeping:view', 'housekeeping:manage'],
  KITCHEN_STAFF: ['reservations:view', 'rooms:view'],
  MAINTENANCE_STAFF: ['rooms:view', 'inventory:view', 'inventory:oos:manage', 'housekeeping:view'],
};

const ROLE_DESCRIPTIONS: Record<RoleCode, { name: string; description: string }> = {
  SUPER_ADMIN: { name: 'Super Administrator', description: 'Full platform & multi-property administrative access' },
  HOTEL_OWNER: { name: 'Hotel Owner', description: 'Executive ownership, financial oversight & management approvals' },
  HOTEL_MANAGER: { name: 'Hotel Manager', description: 'Full property operations, rate management & manager approvals' },
  RESERVATION_OFFICER: { name: 'Reservation Officer', description: 'Reservations, enquiries, waitlist & temporary room holds' },
  FRONT_OFFICE_OFFICER: { name: 'Front Office Officer', description: 'Arrivals, departures, check-in/out, folios & payments' },
  ACCOUNTANT: { name: 'Accountant', description: 'Billing, payments, reconciliation & financial reporting' },
  HOUSEKEEPING_STAFF: { name: 'Housekeeping Staff', description: 'Room cleaning schedules, status updates & inspections' },
  KITCHEN_STAFF: { name: 'Kitchen Staff', description: 'Meal counts, dietary preferences & kitchen orders' },
  MAINTENANCE_STAFF: { name: 'Maintenance Staff', description: 'Maintenance requests & out-of-service room blocks' },
};

async function main() {
  console.log('Seeding Mud & Leaf PMS database...');

  // 1. Seed Permissions
  for (const perm of ALL_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  // 2. Seed Roles & RolePermissions
  const roleMap = new Map<RoleCode, string>();
  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  for (const roleCode of Object.values(RoleCode)) {
    const meta = ROLE_DESCRIPTIONS[roleCode];
    const role = await prisma.role.upsert({
      where: { code: roleCode },
      update: { name: meta.name, description: meta.description },
      create: { code: roleCode, name: meta.name, description: meta.description },
    });
    roleMap.set(roleCode, role.id);

    const grantedCodes = ROLE_PERMISSION_MATRIX[roleCode] || [];
    for (const code of grantedCodes) {
      const permissionId = permByCode.get(code);
      if (permissionId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }

  // 3. Seed Primary Property (Mud & Leaf Flagship) + Secondary Demo Property (for isolation testing)
  const mainProperty = await prisma.property.upsert({
    where: { code: 'ML-FLAGSHIP' },
    update: {},
    create: {
      code: 'ML-FLAGSHIP',
      name: 'Mud & Leaf Sanctuary',
      tagline: 'Boutique Eco-Luxury Retreat — Demonstration Property',
      address: '42 Tea Estate Road, Ella, Sri Lanka',
      phone: '+94 57 222 8900',
      email: 'reservations@mudandleaf.example',
      currency: 'LKR',
      timezone: 'Asia/Colombo',
      isDemoData: true,
    },
  });

  await prisma.propertyPolicy.upsert({
    where: { propertyId: mainProperty.id },
    update: {},
    create: {
      propertyId: mainProperty.id,
      roomNumberingScheme: 'PROVISIONAL: F101-F104 (Family), S201-S202 (Standard)',
      taxRatePercent: 0,
      serviceChargePercent: 10,
      invoicePrefix: 'ML-INV',
      depositPercentRequired: 30,
      depositDeadlineHours: 48,
      cancellationPolicyText: 'PROVISIONAL — Pending management approval: Free cancellation 7 days prior to arrival.',
      refundPolicyText: 'PROVISIONAL — Pending management approval: Refunds processed within 7 business days.',
      checkInTime: '14:00',
      checkOutTime: '11:00',
      policiesApproved: false,
    },
  });

  const secondaryProperty = await prisma.property.upsert({
    where: { code: 'ML-COAST' },
    update: {},
    create: {
      code: 'ML-COAST',
      name: 'Mud & Leaf Coastal Villa (Demo Property B)',
      tagline: 'Multi-Property Isolation Demonstration',
      address: '18 Palm Grove Lane, Weligama, Sri Lanka',
      phone: '+94 41 225 4100',
      email: 'coast@mudandleaf.example',
      currency: 'LKR',
      timezone: 'Asia/Colombo',
      isDemoData: true,
    },
  });

  await prisma.propertyPolicy.upsert({
    where: { propertyId: secondaryProperty.id },
    update: {},
    create: {
      propertyId: secondaryProperty.id,
      invoicePrefix: 'MLC-INV',
      policiesApproved: false,
    },
  });

  // 4. Seed Demo Users (password for all demo accounts: MudLeaf@2026)
  const defaultPasswordHash = hashPassword('MudLeaf@2026');
  const demoUsers: Array<{
    email: string;
    fullName: string;
    role: RoleCode;
    isSuperAdmin?: boolean;
    propertyId: string;
  }> = [
    { email: 'admin@mudandleaf.lk', fullName: 'Nimali Perera (Super Admin)', role: RoleCode.SUPER_ADMIN, isSuperAdmin: true, propertyId: mainProperty.id },
    { email: 'owner@mudandleaf.lk', fullName: 'Rohan Wijesekera (Owner)', role: RoleCode.HOTEL_OWNER, propertyId: mainProperty.id },
    { email: 'manager@mudandleaf.lk', fullName: 'Dilshan Fernando (Manager)', role: RoleCode.HOTEL_MANAGER, propertyId: mainProperty.id },
    { email: 'reservations@mudandleaf.lk', fullName: 'Kavindi Silva (Reservations)', role: RoleCode.RESERVATION_OFFICER, propertyId: mainProperty.id },
    { email: 'frontoffice@mudandleaf.lk', fullName: 'Tharindu Jayawardena (Front Office)', role: RoleCode.FRONT_OFFICE_OFFICER, propertyId: mainProperty.id },
    { email: 'accountant@mudandleaf.lk', fullName: 'Anushka De Mel (Accountant)', role: RoleCode.ACCOUNTANT, propertyId: mainProperty.id },
    { email: 'housekeeping@mudandleaf.lk', fullName: 'Kumari Bandara (Housekeeping)', role: RoleCode.HOUSEKEEPING_STAFF, propertyId: mainProperty.id },
    { email: 'coast.manager@mudandleaf.lk', fullName: 'Suresh Nair (Coastal Manager)', role: RoleCode.HOTEL_MANAGER, propertyId: secondaryProperty.id },
  ];

  const userMap = new Map<string, string>();
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { fullName: u.fullName, isSuperAdmin: Boolean(u.isSuperAdmin) },
      create: {
        email: u.email,
        fullName: u.fullName,
        passwordHash: defaultPasswordHash,
        isSuperAdmin: Boolean(u.isSuperAdmin),
      },
    });
    userMap.set(u.email, user.id);

    const roleId = roleMap.get(u.role)!;
    await prisma.userPropertyAccess.upsert({
      where: { userId_propertyId: { userId: user.id, propertyId: u.propertyId } },
      update: { roleId },
      create: { userId: user.id, propertyId: u.propertyId, roleId, isDefault: true },
    });

    // Super Admin also has access to Coastal Villa
    if (u.isSuperAdmin) {
      await prisma.userPropertyAccess.upsert({
        where: { userId_propertyId: { userId: user.id, propertyId: secondaryProperty.id } },
        update: { roleId },
        create: { userId: user.id, propertyId: secondaryProperty.id, roleId, isDefault: false },
      });
    }
  }

  // 5. Seed Room Categories (4 Family Rooms + 2 Standard Rooms for Mud & Leaf)
  const familyCategory = await prisma.roomCategory.upsert({
    where: { propertyId_code: { propertyId: mainProperty.id, code: 'FAMILY' } },
    update: {},
    create: {
      propertyId: mainProperty.id,
      code: 'FAMILY',
      name: 'Family Room',
      description: 'Spacious forest-view suite accommodating up to 4 adults OR 3 adults and 2 children.',
      baseOccupancyAdults: 2,
      maxAdults: 4,
      maxChildren: 2,
      maxAdultsWithChildren: 3,
      maxChildrenWithMaxAdults: 0,
      allowExtraAdult: true,
      sortOrder: 1,
    },
  });

  const standardCategory = await prisma.roomCategory.upsert({
    where: { propertyId_code: { propertyId: mainProperty.id, code: 'STANDARD' } },
    update: {},
    create: {
      propertyId: mainProperty.id,
      code: 'STANDARD',
      name: 'Standard Room',
      description: 'Intimate garden-view boutique room accommodating up to 2 adults.',
      baseOccupancyAdults: 2,
      maxAdults: 2,
      maxChildren: 0,
      maxAdultsWithChildren: 2,
      maxChildrenWithMaxAdults: 0,
      allowExtraAdult: false,
      sortOrder: 2,
    },
  });

  // Secondary property room category
  const coastCategory = await prisma.roomCategory.upsert({
    where: { propertyId_code: { propertyId: secondaryProperty.id, code: 'VILLA' } },
    update: {},
    create: {
      propertyId: secondaryProperty.id,
      code: 'VILLA',
      name: 'Ocean Villa',
      description: 'Private coastal villa (Demo Property B).',
      baseOccupancyAdults: 2,
      maxAdults: 2,
      maxChildren: 1,
      allowExtraAdult: false,
      sortOrder: 1,
    },
  });

  // 6. Seed Physical Rooms (4 Family + 2 Standard)
  const familyRooms = ['F101', 'F102', 'F103', 'F104'];
  const standardRooms = ['S201', 'S202'];

  const physicalRoomMap = new Map<string, string>();
  for (const num of familyRooms) {
    const r = await prisma.physicalRoom.upsert({
      where: { propertyId_roomNumber: { propertyId: mainProperty.id, roomNumber: num } },
      update: {},
      create: {
        propertyId: mainProperty.id,
        roomCategoryId: familyCategory.id,
        roomNumber: num,
        floor: 'Ground & Terrace',
        housekeepingStatus: RoomHousekeepingStatus.READY_FOR_CHECKIN,
      },
    });
    physicalRoomMap.set(num, r.id);
  }

  for (const num of standardRooms) {
    const r = await prisma.physicalRoom.upsert({
      where: { propertyId_roomNumber: { propertyId: mainProperty.id, roomNumber: num } },
      update: {},
      create: {
        propertyId: mainProperty.id,
        roomCategoryId: standardCategory.id,
        roomNumber: num,
        floor: 'Upper Garden',
        housekeepingStatus: RoomHousekeepingStatus.READY_FOR_CHECKIN,
      },
    });
    physicalRoomMap.set(num, r.id);
  }

  await prisma.physicalRoom.upsert({
    where: { propertyId_roomNumber: { propertyId: secondaryProperty.id, roomNumber: 'V01' } },
    update: {},
    create: {
      propertyId: secondaryProperty.id,
      roomCategoryId: coastCategory.id,
      roomNumber: 'V01',
      floor: 'Beachfront',
      housekeepingStatus: RoomHousekeepingStatus.READY_FOR_CHECKIN,
    },
  });

  // 7. Seed Meal Plans
  const mealPlans = [
    { code: MealPlanCode.BB, name: 'Bed & Breakfast', includesBreakfast: true, includesLunch: false, includesDinner: false },
    { code: MealPlanCode.HB, name: 'Half Board (Breakfast + Dinner)', includesBreakfast: true, includesLunch: false, includesDinner: true },
    { code: MealPlanCode.FB, name: 'Full Board (All Meals)', includesBreakfast: true, includesLunch: true, includesDinner: true },
    { code: MealPlanCode.RO, name: 'Room Only', includesBreakfast: false, includesLunch: false, includesDinner: false },
  ];
  for (const mp of mealPlans) {
    await prisma.mealPlan.upsert({
      where: { propertyId_code: { propertyId: mainProperty.id, code: mp.code } },
      update: {},
      create: {
        propertyId: mainProperty.id,
        ...mp,
        adultBreakfastRate: 1500,
        adultLunchRate: 2500,
        adultDinnerRate: 3000,
        isProvisional: true,
      },
    });
  }

  // 8. Seed Rate Plans & Initial Provisional Rate Charts (2026 & 2027)
  const familyRatePlan = await prisma.ratePlan.upsert({
    where: { propertyId_code: { propertyId: mainProperty.id, code: 'FAMILY-STD-BB' } },
    update: {},
    create: {
      propertyId: mainProperty.id,
      roomCategoryId: familyCategory.id,
      code: 'FAMILY-STD-BB',
      name: 'Family Room — Standard Annual Rate Chart',
      description: 'Initial provisional Bed & Breakfast rate chart (LKR 25,000 base, +LKR 5,000 extra adult BB).',
      isDefault: true,
    },
  });

  const standardRatePlan = await prisma.ratePlan.upsert({
    where: { propertyId_code: { propertyId: mainProperty.id, code: 'STANDARD-STD-BB' } },
    update: {},
    create: {
      propertyId: mainProperty.id,
      roomCategoryId: standardCategory.id,
      code: 'STANDARD-STD-BB',
      name: 'Standard Room — Standard Annual Rate Chart',
      description: 'Initial provisional Bed & Breakfast rate chart (LKR 20,000 base).',
      isDefault: true,
    },
  });

  const existingVersions = await prisma.rateVersion.count({ where: { ratePlanId: familyRatePlan.id } });
  if (existingVersions === 0) {
    // Published annual base for 2026 & 2027 + Peak December monthly override
    for (const yr of [2026, 2027]) {
      const fv = await prisma.rateVersion.create({
        data: {
          ratePlanId: familyRatePlan.id,
          versionNumber: 1,
          year: yr,
          month: null,
          seasonName: 'Standard Annual (Provisional)',
          baseBbRate: 25000,
          weekendBbRate: 27500,
          extraAdultBbRate: 5000,
          adultBreakfastRate: 1500,
          adultLunchRate: 2500,
          adultDinnerRate: 3000,
          status: RateVersionStatus.PUBLISHED,
          isProvisional: true,
          publishedAt: new Date(),
          notes: 'Initial provisional Mud & Leaf Family Room rate chart.',
        },
      });
      await prisma.channelRate.createMany({
        data: [
          { rateVersionId: fv.id, channel: BookingChannel.BOOKING_COM, adjustmentType: 'PERCENT', adjustmentValue: 12 },
          { rateVersionId: fv.id, channel: BookingChannel.TRAVEL_AGENT, adjustmentType: 'PERCENT', adjustmentValue: -10, agentName: 'Ceylon Trails Tours' },
        ],
      });

      const sv = await prisma.rateVersion.create({
        data: {
          ratePlanId: standardRatePlan.id,
          versionNumber: 1,
          year: yr,
          month: null,
          seasonName: 'Standard Annual (Provisional)',
          baseBbRate: 20000,
          weekendBbRate: 22000,
          extraAdultBbRate: 0,
          adultBreakfastRate: 1500,
          adultLunchRate: 2500,
          adultDinnerRate: 3000,
          status: RateVersionStatus.PUBLISHED,
          isProvisional: true,
          publishedAt: new Date(),
          notes: 'Initial provisional Mud & Leaf Standard Room rate chart.',
        },
      });
      await prisma.channelRate.createMany({
        data: [
          { rateVersionId: sv.id, channel: BookingChannel.BOOKING_COM, adjustmentType: 'PERCENT', adjustmentValue: 12 },
          { rateVersionId: sv.id, channel: BookingChannel.TRAVEL_AGENT, adjustmentType: 'PERCENT', adjustmentValue: -10, agentName: 'Ceylon Trails Tours' },
        ],
      });
    }

    // December Peak Season Monthly Override (2026)
    await prisma.rateVersion.create({
      data: {
        ratePlanId: familyRatePlan.id,
        versionNumber: 2,
        year: 2026,
        month: 12,
        seasonName: 'December Festive Peak',
        baseBbRate: 30000,
        weekendBbRate: 32500,
        extraAdultBbRate: 5000,
        adultBreakfastRate: 1500,
        adultLunchRate: 2500,
        adultDinnerRate: 3000,
        status: RateVersionStatus.PUBLISHED,
        isProvisional: true,
        publishedAt: new Date(),
        notes: 'Festive season monthly rate override for December.',
      },
    });

    // Pending approval draft rate version for Jan 2027
    const draftVersion = await prisma.rateVersion.create({
      data: {
        ratePlanId: standardRatePlan.id,
        versionNumber: 2,
        year: 2027,
        month: 1,
        seasonName: 'January High Season Draft',
        baseBbRate: 23500,
        weekendBbRate: 25500,
        extraAdultBbRate: 0,
        adultBreakfastRate: 1500,
        adultLunchRate: 2500,
        adultDinnerRate: 3000,
        status: RateVersionStatus.PENDING_APPROVAL,
        isProvisional: true,
        notes: 'Proposed January peak adjustment awaiting management approval.',
      },
    });

    await prisma.approval.create({
      data: {
        propertyId: mainProperty.id,
        type: 'RATE_VERSION',
        entityType: 'RateVersion',
        entityId: draftVersion.id,
        requiredRole: 'MANAGEMENT',
        reason: 'Proposed January 2027 Standard Room peak season rate (LKR 23,500 BB).',
        requestedById: userMap.get('manager@mudandleaf.lk'),
      },
    });
  }

  // 9. Seed Demonstration Guests & Reservations (clearly marked isDemoData: true)
  const existingRes = await prisma.reservation.count({ where: { propertyId: mainProperty.id } });
  if (existingRes === 0) {
    const guest1 = await prisma.guest.create({
      data: {
        propertyId: mainProperty.id,
        firstName: 'Aarav',
        lastName: 'Senanayake',
        email: 'aarav.s@demo.example',
        phone: '+94 77 412 8890',
        nationality: 'Sri Lankan',
        dietaryNotes: 'Vegetarian breakfast preferred',
        isVip: true,
        totalStays: 3,
      },
    });
    const guest2 = await prisma.guest.create({
      data: {
        propertyId: mainProperty.id,
        firstName: 'Clara',
        lastName: 'Lindqvist',
        email: 'clara.lindqvist@demo.example',
        phone: '+46 70 555 0192',
        nationality: 'Swedish',
        preferences: 'Quiet upper floor room, late tea service',
        totalStays: 1,
      },
    });
    const guest3 = await prisma.guest.create({
      data: {
        propertyId: mainProperty.id,
        firstName: 'Kasun',
        lastName: 'Rathnayake',
        email: 'kasun.r@demo.example',
        phone: '+94 71 890 1234',
        nationality: 'Sri Lankan',
        totalStays: 2,
      },
    });

    const today = new Date();
    const isoDate = (offsetDays: number) => {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offsetDays));
      return d;
    };

    // Confirmed In-House Reservation (Family Room F101, checked in yesterday, checks out in 2 days)
    const res1 = await prisma.reservation.create({
      data: {
        propertyId: mainProperty.id,
        reservationCode: 'ML-2026-00001',
        guestId: guest1.id,
        status: ReservationStatus.CONFIRMED,
        operationalStatus: OperationalStayStatus.CHECKED_IN,
        channel: BookingChannel.DIRECT,
        mealPlanCode: MealPlanCode.HB,
        checkInDate: isoDate(-1),
        checkOutDate: isoDate(2),
        nights: 3,
        adults: 3,
        childrenUnder6: 0,
        children6To11: 1,
        subtotalAmount: 136500,
        totalAmount: 136500,
        confirmedAt: new Date(),
        createdById: userMap.get('reservations@mudandleaf.lk'),
        isDemoData: true,
        specialRequests: 'Demo reservation: Early tea service at 6:30 AM',
        rooms: {
          create: {
            roomCategoryId: familyCategory.id,
            physicalRoomId: physicalRoomMap.get('F101'),
            adults: 3,
            childrenUnder6: 0,
            children6To11: 1,
            mealPlanCode: MealPlanCode.HB,
            roomSubtotal: 105000,
            mealSubtotal: 31500,
            lineTotal: 136500,
          },
        },
      },
    });

    const folio1 = await prisma.guestFolio.create({
      data: {
        propertyId: mainProperty.id,
        reservationId: res1.id,
        folioNumber: 'ML-FOL-00001',
        totalCharges: 136500,
        totalPaid: 50000,
        balanceDue: 86500,
        status: 'OPEN',
      },
    });
    await prisma.paymentTransaction.create({
      data: {
        propertyId: mainProperty.id,
        folioId: folio1.id,
        receiptNumber: 'ML-RCP-00001',
        paymentType: PaymentType.ADVANCE,
        method: PaymentMethod.BANK_TRANSFER,
        amount: 50000,
        referenceNumber: 'DEMO-TXN-8821',
        recordedById: userMap.get('accountant@mudandleaf.lk'),
        notes: 'Demo advance deposit (36%)',
      },
    });

    // Today's Arrival (Standard Room S201, Booking.com)
    const res2 = await prisma.reservation.create({
      data: {
        propertyId: mainProperty.id,
        reservationCode: 'ML-2026-00002',
        guestId: guest2.id,
        status: ReservationStatus.CONFIRMED,
        operationalStatus: OperationalStayStatus.PRE_ARRIVAL,
        channel: BookingChannel.BOOKING_COM,
        mealPlanCode: MealPlanCode.BB,
        checkInDate: isoDate(0),
        checkOutDate: isoDate(3),
        nights: 3,
        adults: 2,
        subtotalAmount: 67200,
        totalAmount: 67200,
        confirmedAt: new Date(),
        createdById: userMap.get('reservations@mudandleaf.lk'),
        isDemoData: true,
        rooms: {
          create: {
            roomCategoryId: standardCategory.id,
            physicalRoomId: physicalRoomMap.get('S201'),
            adults: 2,
            mealPlanCode: MealPlanCode.BB,
            roomSubtotal: 67200,
            mealSubtotal: 0,
            lineTotal: 67200,
          },
        },
      },
    });

    await prisma.guestFolio.create({
      data: {
        propertyId: mainProperty.id,
        reservationId: res2.id,
        folioNumber: 'ML-FOL-00002',
        totalCharges: 67200,
        totalPaid: 0,
        balanceDue: 67200,
        status: 'OPEN',
      },
    });

    // Completed Reservation (Earned Revenue)
    const res3 = await prisma.reservation.create({
      data: {
        propertyId: mainProperty.id,
        reservationCode: 'ML-2026-00003',
        guestId: guest3.id,
        status: ReservationStatus.COMPLETED,
        operationalStatus: OperationalStayStatus.CHECKED_OUT,
        channel: BookingChannel.HOTEL_WEBSITE,
        mealPlanCode: MealPlanCode.BB,
        checkInDate: isoDate(-5),
        checkOutDate: isoDate(-2),
        nights: 3,
        adults: 2,
        subtotalAmount: 75000,
        totalAmount: 75000,
        confirmedAt: isoDate(-10),
        completedAt: isoDate(-2),
        createdById: userMap.get('reservations@mudandleaf.lk'),
        isDemoData: true,
        rooms: {
          create: {
            roomCategoryId: familyCategory.id,
            physicalRoomId: physicalRoomMap.get('F102'),
            adults: 2,
            mealPlanCode: MealPlanCode.BB,
            roomSubtotal: 75000,
            mealSubtotal: 0,
            lineTotal: 75000,
          },
        },
      },
    });

    const folio3 = await prisma.guestFolio.create({
      data: {
        propertyId: mainProperty.id,
        reservationId: res3.id,
        folioNumber: 'ML-FOL-00003',
        totalCharges: 75000,
        totalPaid: 75000,
        balanceDue: 0,
        status: 'SETTLED',
      },
    });
    await prisma.paymentTransaction.create({
      data: {
        propertyId: mainProperty.id,
        folioId: folio3.id,
        receiptNumber: 'ML-RCP-00002',
        paymentType: PaymentType.FULL,
        method: PaymentMethod.CARD,
        amount: 75000,
        referenceNumber: 'DEMO-POS-4410',
        recordedById: userMap.get('frontoffice@mudandleaf.lk'),
        notes: 'Demo full settlement at checkout',
      },
    });

    // Enquiry (Does NOT consume inventory)
    await prisma.reservation.create({
      data: {
        propertyId: mainProperty.id,
        reservationCode: 'ML-2026-00004',
        guestId: guest1.id,
        status: ReservationStatus.ENQUIRY,
        operationalStatus: OperationalStayStatus.PRE_ARRIVAL,
        channel: BookingChannel.TRAVEL_AGENT,
        mealPlanCode: MealPlanCode.FB,
        checkInDate: isoDate(7),
        checkOutDate: isoDate(10),
        nights: 3,
        adults: 4,
        subtotalAmount: 150000,
        totalAmount: 150000,
        createdById: userMap.get('reservations@mudandleaf.lk'),
        isDemoData: true,
        specialRequests: 'Demo enquiry — awaiting deposit confirmation',
        rooms: {
          create: {
            roomCategoryId: familyCategory.id,
            adults: 4,
            mealPlanCode: MealPlanCode.FB,
            roomSubtotal: 105000,
            mealSubtotal: 45000,
            lineTotal: 150000,
          },
        },
      },
    });

    // Demo Expense for Operating Profit KPI
    await prisma.expense.createMany({
      data: [
        {
          propertyId: mainProperty.id,
          category: 'Utilities & Solar',
          description: 'Demo monthly electricity & estate water maintenance',
          amount: 28500,
          expenseDate: isoDate(-3),
        },
        {
          propertyId: mainProperty.id,
          category: 'Kitchen & Groceries',
          description: 'Demo organic produce & highland tea supply',
          amount: 34000,
          expenseDate: isoDate(-1),
        },
      ],
    });

    // Demo Notification
    await prisma.notification.create({
      data: {
        propertyId: mainProperty.id,
        type: 'RATE_APPROVAL',
        title: 'Rate Chart Pending Approval',
        message: 'January 2027 Standard Room peak season rate chart (LKR 23,500 BB) requires management approval.',
        linkUrl: '/approvals',
      },
    });

    // Phase 2 Demo Data: Menu Items, Housekeeping Task, Guest Service Request & Feedback
    await prisma.menuItem.createMany({
      data: [
        { propertyId: mainProperty.id, name: 'Ceylon Highland Tea Service', category: 'Beverages', price: 950 },
        { propertyId: mainProperty.id, name: 'Traditional Sri Lankan Rice & Curry', category: 'Main Course', price: 2800 },
        { propertyId: mainProperty.id, name: 'Organic Avocado & Egg Hoppers', category: 'Breakfast', price: 1650 },
        { propertyId: mainProperty.id, name: 'Grilled Lagoon Prawns', category: 'Dinner', price: 4200 },
        { propertyId: mainProperty.id, name: 'Express Laundry Service (Per Bag)', category: 'Services', price: 1800 },
      ],
    });

    await prisma.housekeepingTask.create({
      data: {
        propertyId: mainProperty.id,
        physicalRoomId: physicalRoomMap.get('F102')!,
        taskType: 'CHECKOUT_CLEAN',
        priority: 'HIGH',
        status: 'PENDING',
        scheduledFor: new Date(),
        notes: 'Demo task: Turnover clean following checkout of ML-2026-00003.',
      },
    });

    await prisma.guestServiceRequest.create({
      data: {
        propertyId: mainProperty.id,
        reservationId: res1.id,
        category: 'TOWELS',
        description: 'Demo request: Two extra bath towels and herbal tea kettle refill for F101.',
        status: 'PENDING',
      },
    });

    await prisma.guestFeedback.create({
      data: {
        propertyId: mainProperty.id,
        guestId: guest3.id,
        reservationId: res3.id,
        type: 'COMPLIMENT',
        rating: 5,
        comment: 'Demo feedback: Exceptional serenity, spotless Family Room, and memorable breakfast.',
        status: 'RESOLVED',
      },
    });

    // Phase 3 Demo Data: Suppliers, Supplier Invoice, and Food/Consumable Inventory
    const sup1 = await prisma.supplier.create({
      data: {
        propertyId: mainProperty.id,
        name: 'Highland Organic Farms (Demo)',
        contactName: 'Nuwan Bandara',
        email: 'orders@highlandfarms.example',
        phone: '+94 52 222 1190',
        category: 'Fresh Produce & Dairy',
      },
    });
    const sup2 = await prisma.supplier.create({
      data: {
        propertyId: mainProperty.id,
        name: 'Ceylon Linen & Amenities Co. (Demo)',
        contactName: 'Shirani Perera',
        email: 'sales@ceylonlinen.example',
        phone: '+94 11 268 4410',
        category: 'Housekeeping Supplies',
      },
    });

    await prisma.supplierInvoice.create({
      data: {
        propertyId: mainProperty.id,
        supplierId: sup1.id,
        invoiceNumber: 'HOF-2026-104',
        amount: 34000,
        paidAmount: 20000,
        dueDate: isoDate(5),
        status: 'PARTIAL',
      },
    });

    await prisma.purchaseOrder.create({
      data: {
        propertyId: mainProperty.id,
        supplierId: sup2.id,
        poNumber: 'ML-PO-2026-001',
        items: [
          { name: 'Organic Herbal Bath Soap (50g)', quantity: 100, unitPrice: 180 },
          { name: 'Egyptian Cotton Bath Towels', quantity: 12, unitPrice: 2400 },
        ],
        totalAmount: 46800,
        status: 'ORDERED',
      },
    });

    await prisma.inventoryItem.createMany({
      data: [
        {
          propertyId: mainProperty.id,
          name: 'Ceylon Highland Loose Leaf Tea',
          category: 'BEVERAGE',
          unit: 'kg',
          currentStock: 4.5,
          minThreshold: 2.0,
          unitCost: 3800,
          expiryDate: isoDate(120),
        },
        {
          propertyId: mainProperty.id,
          name: 'Organic Farm Eggs',
          category: 'FOOD',
          unit: 'trays',
          currentStock: 2,
          minThreshold: 5,
          unitCost: 1450,
          expiryDate: isoDate(4),
        },
        {
          propertyId: mainProperty.id,
          name: 'Basmati & Red Samba Rice',
          category: 'FOOD',
          unit: 'kg',
          currentStock: 28,
          minThreshold: 15,
          unitCost: 320,
          expiryDate: isoDate(180),
        },
        {
          propertyId: mainProperty.id,
          name: 'Biodegradable Laundry Detergent',
          category: 'HOUSEKEEPING',
          unit: 'liters',
          currentStock: 4,
          minThreshold: 10,
          unitCost: 1200,
          expiryDate: isoDate(240),
        },
      ],
    });
  }

  console.log('Seed complete! Demo login: admin@mudandleaf.lk / MudLeaf@2026');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
