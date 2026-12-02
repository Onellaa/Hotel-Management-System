import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  HoldStatus,
  OutOfServiceStatus,
  Prisma,
  ReservationStatus,
  RoomHousekeepingStatus,
} from '@prisma/client';
import { enumerateStayNights, MAX_HOLD_HOURS } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

export interface DailyCategoryAvailability {
  date: string;
  roomCategoryId: string;
  categoryName: string;
  physicalRooms: number;
  bookedRooms: number;
  activeHolds: number;
  outOfServiceRooms: number;
  availableRooms: number;
}

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listCategories(propertyId: string) {
    return this.prisma.roomCategory.findMany({
      where: { propertyId },
      include: {
        physicalRooms: { orderBy: { roomNumber: 'asc' } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async createCategory(
    session: AuthenticatedSession,
    data: {
      code: string;
      name: string;
      description?: string;
      baseOccupancyAdults?: number;
      maxAdults: number;
      maxChildren?: number;
      maxAdultsWithChildren?: number;
      allowExtraAdult?: boolean;
    },
  ) {
    const code = data.code.trim().toUpperCase();
    const existing = await this.prisma.roomCategory.findUnique({
      where: { propertyId_code: { propertyId: session.propertyId, code } },
    });
    if (existing) throw new ConflictException('Room category code already exists.');

    const created = await this.prisma.roomCategory.create({
      data: {
        propertyId: session.propertyId,
        code,
        name: data.name.trim(),
        description: data.description?.trim(),
        baseOccupancyAdults: data.baseOccupancyAdults ?? 2,
        maxAdults: data.maxAdults,
        maxChildren: data.maxChildren ?? 0,
        maxAdultsWithChildren: data.maxAdultsWithChildren,
        allowExtraAdult: Boolean(data.allowExtraAdult),
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'ROOM_CATEGORY_CREATED',
      entityType: 'RoomCategory',
      entityId: created.id,
      summary: `Created room category ${created.name} (${created.code}).`,
    });

    return created;
  }

  async listPhysicalRooms(propertyId: string) {
    return this.prisma.physicalRoom.findMany({
      where: { propertyId },
      include: {
        roomCategory: { select: { id: true, code: true, name: true } },
        outOfServiceBlocks: {
          where: { status: { in: [OutOfServiceStatus.ACTIVE, OutOfServiceStatus.RESTORATION_PENDING] } },
          orderBy: { startDate: 'asc' },
        },
      },
      orderBy: { roomNumber: 'asc' },
    });
  }

  async createPhysicalRoom(
    session: AuthenticatedSession,
    data: {
      roomCategoryId: string;
      roomNumber: string;
      floor?: string;
      notes?: string;
    },
  ) {
    const category = await this.prisma.roomCategory.findFirst({
      where: { id: data.roomCategoryId, propertyId: session.propertyId },
    });
    if (!category) throw new NotFoundException('Room category not found.');

    const roomNumber = data.roomNumber.trim().toUpperCase();
    const existing = await this.prisma.physicalRoom.findUnique({
      where: { propertyId_roomNumber: { propertyId: session.propertyId, roomNumber } },
    });
    if (existing) throw new ConflictException(`Room ${roomNumber} already exists.`);

    const room = await this.prisma.physicalRoom.create({
      data: {
        propertyId: session.propertyId,
        roomCategoryId: category.id,
        roomNumber,
        floor: data.floor?.trim(),
        notes: data.notes?.trim(),
      },
      include: { roomCategory: true },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'PHYSICAL_ROOM_CREATED',
      entityType: 'PhysicalRoom',
      entityId: room.id,
      summary: `Added physical room ${room.roomNumber} (${category.name}).`,
    });

    return room;
  }

  /**
   * Core Availability Calculation (can run inside a Prisma transaction for concurrency safety).
   * Formula: Available = PhysicalRooms - BookedRooms - ActiveUnexpiredHolds - OutOfServiceRooms
   * Checkout dates are strictly excluded ([checkIn, checkOut)).
   */
  async calculateCategoryAvailability(
    tx: Prisma.TransactionClient | PrismaService,
    params: {
      propertyId: string;
      roomCategoryId: string;
      checkInIso: string;
      checkOutIso: string;
      excludeReservationId?: string;
      excludeHoldId?: string;
      now?: Date;
    },
  ): Promise<{ minAvailable: number; nights: DailyCategoryAvailability[] }> {
    const nightsList = enumerateStayNights(params.checkInIso, params.checkOutIso);
    if (nightsList.length === 0) {
      throw new BadRequestException('Check-out date must be after check-in date.');
    }

    const startDate = new Date(`${params.checkInIso}T00:00:00.000Z`);
    const endDate = new Date(`${params.checkOutIso}T00:00:00.000Z`);
    const now = params.now ?? new Date();

    const category = await tx.roomCategory.findFirst({
      where: { id: params.roomCategoryId, propertyId: params.propertyId },
      include: {
        physicalRooms: { where: { isActive: true }, select: { id: true } },
      },
    });
    if (!category) throw new NotFoundException('Room category not found.');

    const physicalCount = category.physicalRooms.length;
    const physicalRoomIds = category.physicalRooms.map((r) => r.id);

    // 1. Overlapping CONFIRMED or COMPLETED reservation rooms
    const overlappingResRooms = await tx.reservationRoom.findMany({
      where: {
        roomCategoryId: params.roomCategoryId,
        reservation: {
          propertyId: params.propertyId,
          status: { in: [ReservationStatus.CONFIRMED, ReservationStatus.COMPLETED] },
          checkInDate: { lt: endDate },
          checkOutDate: { gt: startDate },
          ...(params.excludeReservationId ? { id: { not: params.excludeReservationId } } : {}),
        },
      },
      include: {
        reservation: { select: { checkInDate: true, checkOutDate: true } },
      },
    });

    // 2. Overlapping ACTIVE & unexpired holds
    const overlappingHolds = await tx.inventoryHold.findMany({
      where: {
        propertyId: params.propertyId,
        roomCategoryId: params.roomCategoryId,
        status: HoldStatus.ACTIVE,
        expiresAt: { gt: now },
        checkInDate: { lt: endDate },
        checkOutDate: { gt: startDate },
        ...(params.excludeHoldId ? { id: { not: params.excludeHoldId } } : {}),
      },
    });

    // 3. Overlapping Out-Of-Service blocks on physical rooms in this category
    const overlappingOos = physicalRoomIds.length
      ? await tx.outOfServiceBlock.findMany({
          where: {
            propertyId: params.propertyId,
            physicalRoomId: { in: physicalRoomIds },
            status: { in: [OutOfServiceStatus.ACTIVE, OutOfServiceStatus.RESTORATION_PENDING] },
            startDate: { lt: endDate },
            endDate: { gt: startDate },
          },
        })
      : [];

    const nights: DailyCategoryAvailability[] = [];
    let minAvailable = Number.POSITIVE_INFINITY;

    for (const dateStr of nightsList) {
      const d = new Date(`${dateStr}T00:00:00.000Z`);

      const bookedRooms = overlappingResRooms.filter(
        (rr) => rr.reservation.checkInDate <= d && rr.reservation.checkOutDate > d,
      ).length;

      const activeHolds = overlappingHolds
        .filter((h) => h.checkInDate <= d && h.checkOutDate > d)
        .reduce((sum, h) => sum + h.quantity, 0);

      // Count distinct physical rooms out of service on date d
      const oosRoomSet = new Set(
        overlappingOos
          .filter((b) => b.startDate <= d && b.endDate > d)
          .map((b) => b.physicalRoomId),
      );
      const outOfServiceRooms = oosRoomSet.size;

      const availableRooms = Math.max(
        0,
        physicalCount - bookedRooms - activeHolds - outOfServiceRooms,
      );

      if (availableRooms < minAvailable) minAvailable = availableRooms;

      nights.push({
        date: dateStr,
        roomCategoryId: category.id,
        categoryName: category.name,
        physicalRooms: physicalCount,
        bookedRooms,
        activeHolds,
        outOfServiceRooms,
        availableRooms,
      });
    }

    return {
      minAvailable: minAvailable === Number.POSITIVE_INFINITY ? 0 : minAvailable,
      nights,
    };
  }

  async getAvailabilityMatrix(
    propertyId: string,
    startDateIso: string,
    endDateIso: string,
  ) {
    const categories = await this.prisma.roomCategory.findMany({
      where: { propertyId, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const results = await Promise.all(
      categories.map(async (cat) => {
        const calc = await this.calculateCategoryAvailability(this.prisma, {
          propertyId,
          roomCategoryId: cat.id,
          checkInIso: startDateIso,
          checkOutIso: endDateIso,
        });
        return {
          roomCategoryId: cat.id,
          code: cat.code,
          name: cat.name,
          minAvailable: calc.minAvailable,
          nights: calc.nights,
        };
      }),
    );

    return { startDate: startDateIso, endDate: endDateIso, categories: results };
  }

  async listHolds(propertyId: string, status?: HoldStatus) {
    return this.prisma.inventoryHold.findMany({
      where: {
        propertyId,
        ...(status ? { status } : {}),
      },
      include: {
        roomCategory: { select: { id: true, code: true, name: true } },
        createdBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createHold(
    session: AuthenticatedSession,
    data: {
      roomCategoryId: string;
      quantity?: number;
      checkInDate: string;
      checkOutDate: string;
      durationHours?: number;
      guestName?: string;
      guestPhone?: string;
      notes?: string;
    },
  ) {
    const quantity = data.quantity ?? 1;
    const durationHours = data.durationHours ?? MAX_HOLD_HOURS;
    if (durationHours <= 0 || durationHours > MAX_HOLD_HOURS) {
      throw new BadRequestException(`Room hold duration must be between 1 and ${MAX_HOLD_HOURS} hours.`);
    }
    if (quantity < 1) {
      throw new BadRequestException('Hold quantity must be at least 1.');
    }

    const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

    const hold = await this.prisma.$transaction(async (tx) => {
      // Lock the room category row to prevent concurrent over-holding
      await tx.$queryRaw`SELECT id FROM "RoomCategory" WHERE id = ${data.roomCategoryId} FOR UPDATE`;

      const availability = await this.calculateCategoryAvailability(tx, {
        propertyId: session.propertyId,
        roomCategoryId: data.roomCategoryId,
        checkInIso: data.checkInDate,
        checkOutIso: data.checkOutDate,
      });

      if (availability.minAvailable < quantity) {
        throw new ConflictException(
          `Insufficient room availability to hold ${quantity} room(s). Minimum available across selected nights: ${availability.minAvailable}.`,
        );
      }

      return tx.inventoryHold.create({
        data: {
          propertyId: session.propertyId,
          roomCategoryId: data.roomCategoryId,
          quantity,
          checkInDate: new Date(`${data.checkInDate}T00:00:00.000Z`),
          checkOutDate: new Date(`${data.checkOutDate}T00:00:00.000Z`),
          guestName: data.guestName?.trim(),
          guestPhone: data.guestPhone?.trim(),
          notes: data.notes?.trim(),
          status: HoldStatus.ACTIVE,
          expiresAt,
          createdById: session.userId,
        },
        include: { roomCategory: true },
      });
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'INVENTORY_HOLD_CREATED',
      entityType: 'InventoryHold',
      entityId: hold.id,
      summary: `Placed ${quantity}x ${hold.roomCategory.name} hold for ${data.checkInDate} to ${data.checkOutDate} (expires ${expiresAt.toISOString()}).`,
    });

    return hold;
  }

  async releaseHold(session: AuthenticatedSession, holdId: string) {
    const hold = await this.prisma.inventoryHold.findFirst({
      where: { id: holdId, propertyId: session.propertyId },
    });
    if (!hold) throw new NotFoundException('Inventory hold not found.');
    if (hold.status !== HoldStatus.ACTIVE) {
      throw new BadRequestException('Only active holds can be released.');
    }

    const updated = await this.prisma.inventoryHold.update({
      where: { id: hold.id },
      data: { status: HoldStatus.RELEASED },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'INVENTORY_HOLD_RELEASED',
      entityType: 'InventoryHold',
      entityId: hold.id,
      summary: `Manually released inventory hold ${hold.id}.`,
    });

    return updated;
  }

  /**
   * Background job: runs every minute to automatically expire overdue holds
   * and notify staff 2 hours before active holds expire.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async processExpiredAndExpiringHolds(now: Date = new Date()) {
    const expired = await this.prisma.inventoryHold.updateMany({
      where: {
        status: HoldStatus.ACTIVE,
        expiresAt: { lte: now },
      },
      data: { status: HoldStatus.EXPIRED },
    });

    if (expired.count > 0) {
      this.logger.log(`Auto-expired ${expired.count} room inventory hold(s).`);
    }

    // Notify staff for holds expiring within 2 hours
    const twoHoursAhead = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const expiringSoon = await this.prisma.inventoryHold.findMany({
      where: {
        status: HoldStatus.ACTIVE,
        expiresAt: { gt: now, lte: twoHoursAhead },
        expiryNotifiedAt: null,
      },
      include: { roomCategory: true },
    });

    for (const h of expiringSoon) {
      await this.prisma.$transaction([
        this.prisma.inventoryHold.update({
          where: { id: h.id },
          data: { expiryNotifiedAt: now },
        }),
        this.prisma.notification.create({
          data: {
            propertyId: h.propertyId,
            type: 'HOLD_EXPIRING',
            title: 'Room Hold Expiring Soon',
            message: `${h.quantity}x ${h.roomCategory.name} hold for ${h.guestName || 'Guest'} expires at ${h.expiresAt.toISOString()}.`,
            linkUrl: '/inventory',
          },
        }),
      ]);
    }

    return { expiredCount: expired.count, notifiedCount: expiringSoon.length };
  }

  async listOutOfServiceBlocks(propertyId: string) {
    return this.prisma.outOfServiceBlock.findMany({
      where: { propertyId },
      include: {
        physicalRoom: {
          include: { roomCategory: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createOutOfServiceBlock(
    session: AuthenticatedSession,
    data: {
      physicalRoomId: string;
      startDate: string;
      endDate: string;
      reason: string;
    },
  ) {
    const room = await this.prisma.physicalRoom.findFirst({
      where: { id: data.physicalRoomId, propertyId: session.propertyId },
    });
    if (!room) throw new NotFoundException('Physical room not found.');

    const start = new Date(`${data.startDate}T00:00:00.000Z`);
    const end = new Date(`${data.endDate}T00:00:00.000Z`);
    if (end <= start) {
      throw new BadRequestException('End date must be after start date.');
    }

    const block = await this.prisma.$transaction(async (tx) => {
      const created = await tx.outOfServiceBlock.create({
        data: {
          propertyId: session.propertyId,
          physicalRoomId: room.id,
          startDate: start,
          endDate: end,
          reason: data.reason.trim(),
          status: OutOfServiceStatus.ACTIVE,
          createdById: session.userId,
        },
        include: { physicalRoom: true },
      });

      await tx.physicalRoom.update({
        where: { id: room.id },
        data: { housekeepingStatus: RoomHousekeepingStatus.UNDER_MAINTENANCE },
      });

      return created;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'OUT_OF_SERVICE_BLOCKED',
      entityType: 'OutOfServiceBlock',
      entityId: block.id,
      summary: `Blocked room ${room.roomNumber} out of service (${data.startDate} to ${data.endDate}): ${data.reason}`,
    });

    return block;
  }

  async requestOutOfServiceRestoration(
    session: AuthenticatedSession,
    blockId: string,
    notes?: string,
  ) {
    const block = await this.prisma.outOfServiceBlock.findFirst({
      where: { id: blockId, propertyId: session.propertyId },
      include: { physicalRoom: true },
    });
    if (!block) throw new NotFoundException('Out-of-service block not found.');
    if (block.status !== OutOfServiceStatus.ACTIVE) {
      throw new BadRequestException('Block is not active.');
    }

    const [updated, approval] = await this.prisma.$transaction([
      this.prisma.outOfServiceBlock.update({
        where: { id: block.id },
        data: { status: OutOfServiceStatus.RESTORATION_PENDING },
      }),
      this.prisma.approval.create({
        data: {
          propertyId: session.propertyId,
          type: 'OUT_OF_SERVICE_RESTORATION',
          entityType: 'OutOfServiceBlock',
          entityId: block.id,
          requiredRole: 'MANAGEMENT',
          reason: notes || `Restore room ${block.physicalRoom.roomNumber} to active inventory.`,
          requestedById: session.userId,
        },
      }),
    ]);

    return { block: updated, approval };
  }
}
