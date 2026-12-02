import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingChannel,
  HoldStatus,
  MealPlanCode,
  OperationalStayStatus,
  ReservationStatus,
  RoomHousekeepingStatus,
  TaskStatus,
} from '@prisma/client';
import { enumerateStayNights } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';
import { RoomsService } from '../rooms/rooms.service';
import { PricingEngineService } from '../rates/pricing-engine.service';

export interface CreateReservationRoomInput {
  roomCategoryId: string;
  physicalRoomId?: string;
  adults: number;
  childrenUnder6?: number;
  children6To11?: number;
  mealPlanCode?: MealPlanCode;
}

export interface CreateReservationInput {
  status?: 'ENQUIRY' | 'CONFIRMED';
  channel: BookingChannel;
  mealPlanCode: MealPlanCode;
  checkInDate: string;
  checkOutDate: string;
  guestId?: string;
  guest?: {
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
    nationality?: string;
    dietaryNotes?: string;
  };
  rooms: CreateReservationRoomInput[];
  discountPercent?: number;
  isComplimentary?: boolean;
  isGroupBooking?: boolean;
  groupName?: string;
  specialRequests?: string;
  sourceHoldId?: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
    private readonly pricingEngine: PricingEngineService,
    private readonly audit: AuditService,
  ) {}

  async listReservations(
    propertyId: string,
    filters: {
      status?: ReservationStatus;
      channel?: BookingChannel;
      search?: string;
      fromDate?: string;
      toDate?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));

    const where: any = { propertyId };
    if (filters.status) where.status = filters.status;
    if (filters.channel) where.channel = filters.channel;
    if (filters.fromDate) {
      where.checkOutDate = { gt: new Date(`${filters.fromDate}T00:00:00.000Z`) };
    }
    if (filters.toDate) {
      where.checkInDate = { lt: new Date(`${filters.toDate}T00:00:00.000Z`) };
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { reservationCode: { contains: q, mode: 'insensitive' } },
        { guest: { firstName: { contains: q, mode: 'insensitive' } } },
        { guest: { lastName: { contains: q, mode: 'insensitive' } } },
        { guest: { email: { contains: q, mode: 'insensitive' } } },
        { guest: { phone: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.reservation.findMany({
        where,
        include: {
          guest: true,
          rooms: {
            include: {
              roomCategory: { select: { id: true, code: true, name: true } },
              physicalRoom: { select: { id: true, roomNumber: true } },
              nightlyRates: { orderBy: { stayDate: 'asc' } },
            },
          },
          folio: { select: { totalCharges: true, totalPaid: true, balanceDue: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.reservation.count({ where }),
    ]);

    return {
      items,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getReservation(propertyId: string, id: string) {
    const res = await this.prisma.reservation.findFirst({
      where: { id, propertyId },
      include: {
        guest: true,
        rooms: {
          include: {
            roomCategory: true,
            physicalRoom: true,
            nightlyRates: { orderBy: { stayDate: 'asc' } },
          },
        },
        history: { orderBy: { createdAt: 'desc' } },
        folio: {
          include: {
            payments: { orderBy: { receivedAt: 'desc' } },
            invoices: { include: { lines: true } },
          },
        },
      },
    });
    if (!res) throw new NotFoundException('Reservation not found.');
    return res;
  }

  async createReservation(
    session: AuthenticatedSession,
    input: CreateReservationInput,
  ) {
    if (!input.rooms || input.rooms.length === 0) {
      throw new BadRequestException('At least one room must be selected.');
    }

    const nightsList = enumerateStayNights(input.checkInDate, input.checkOutDate);
    if (nightsList.length === 0) {
      throw new BadRequestException('Check-out date must be after check-in date.');
    }

    const targetStatus: ReservationStatus =
      input.status === 'ENQUIRY' ? ReservationStatus.ENQUIRY : ReservationStatus.CONFIRMED;
    const discountPercent = input.isComplimentary ? 100 : (input.discountPercent ?? 0);
    if (discountPercent < 0 || discountPercent > 100) {
      throw new BadRequestException('Discount percentage must be between 0 and 100.');
    }

    // 1. Price & validate every room via the Pricing Engine BEFORE locking
    const quotes = await Promise.all(
      input.rooms.map((r) =>
        this.pricingEngine.quoteRoomStay({
          propertyId: session.propertyId,
          roomCategoryId: r.roomCategoryId,
          checkInIso: input.checkInDate,
          checkOutIso: input.checkOutDate,
          adults: r.adults,
          childrenUnder6: r.childrenUnder6 ?? 0,
          children6To11: r.children6To11 ?? 0,
          mealPlanCode: r.mealPlanCode ?? input.mealPlanCode,
          channel: input.channel,
        }),
      ),
    );

    const subtotalAmount = round2(quotes.reduce((s, q) => s + q.lineTotal, 0));
    const discountAmount = round2(subtotalAmount * (discountPercent / 100));
    const totalAmount = round2(Math.max(0, subtotalAmount - discountAmount));
    const reviewReasons = quotes.flatMap((q) => q.reviewReasons);

    // Discount & complimentary approval tier determination
    let discountApprovalRole: 'HOTEL_MANAGER' | 'MANAGEMENT' | null = null;
    if (input.isComplimentary || discountPercent > 10) {
      discountApprovalRole = 'MANAGEMENT';
      reviewReasons.push(
        input.isComplimentary
          ? 'Complimentary stay requires Management approval.'
          : `Discount (${discountPercent}%) exceeds 10% and requires Management approval.`,
      );
    } else if (discountPercent > 0) {
      discountApprovalRole = 'HOTEL_MANAGER';
      reviewReasons.push(
        `Discount (${discountPercent}%) requires Hotel Manager approval.`,
      );
    }

    const totalAdults = input.rooms.reduce((s, r) => s + r.adults, 0);
    const totalUnder6 = input.rooms.reduce((s, r) => s + (r.childrenUnder6 ?? 0), 0);
    const total6To11 = input.rooms.reduce((s, r) => s + (r.children6To11 ?? 0), 0);

    // 2. Transactional creation with PostgreSQL row-level locking on RoomCategory
    const reservation = await this.prisma.$transaction(async (tx) => {
      // Lock involved room categories in deterministic order to prevent deadlocks & overselling
      const categoryCounts = new Map<string, number>();
      for (const r of input.rooms) {
        categoryCounts.set(r.roomCategoryId, (categoryCounts.get(r.roomCategoryId) ?? 0) + 1);
      }
      const sortedCategoryIds = Array.from(categoryCounts.keys()).sort();

      for (const catId of sortedCategoryIds) {
        await tx.$queryRaw`SELECT id FROM "RoomCategory" WHERE id = ${catId} FOR UPDATE`;
      }

      // If converting from a Hold, verify hold is active & unexpired
      let sourceHold: { id: string; roomCategoryId: string; quantity: number } | null = null;
      if (input.sourceHoldId) {
        const hold = await tx.inventoryHold.findFirst({
          where: { id: input.sourceHoldId, propertyId: session.propertyId },
        });
        if (!hold || hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= new Date()) {
          throw new BadRequestException('Source inventory hold is invalid or has already expired.');
        }
        sourceHold = { id: hold.id, roomCategoryId: hold.roomCategoryId, quantity: hold.quantity };
      }

      // Enforce availability ONLY for CONFIRMED reservations (Enquiries do NOT consume inventory)
      if (targetStatus === ReservationStatus.CONFIRMED) {
        for (const [catId, neededQty] of categoryCounts.entries()) {
          const availability = await this.roomsService.calculateCategoryAvailability(tx, {
            propertyId: session.propertyId,
            roomCategoryId: catId,
            checkInIso: input.checkInDate,
            checkOutIso: input.checkOutDate,
            excludeHoldId:
              sourceHold && sourceHold.roomCategoryId === catId
                ? sourceHold.id
                : undefined,
          });

          if (availability.minAvailable < neededQty) {
            const cat = await tx.roomCategory.findUnique({ where: { id: catId } });
            throw new ConflictException(
              `No availability for ${cat?.name || 'selected room category'} (${neededQty} room(s) requested, ${availability.minAvailable} available across ${input.checkInDate} to ${input.checkOutDate}).`,
            );
          }
        }
      }

      // Resolve or create Guest (with duplicate email/phone detection)
      let guestId = input.guestId;
      if (!guestId) {
        if (!input.guest?.firstName || !input.guest?.lastName) {
          throw new BadRequestException('Guest first name and last name are required.');
        }
        const existingGuest =
          input.guest.email || input.guest.phone
            ? await tx.guest.findFirst({
                where: {
                  propertyId: session.propertyId,
                  OR: [
                    ...(input.guest.email ? [{ email: input.guest.email.trim().toLowerCase() }] : []),
                    ...(input.guest.phone ? [{ phone: input.guest.phone.trim() }] : []),
                  ],
                },
              })
            : null;

        if (existingGuest) {
          guestId = existingGuest.id;
        } else {
          const newGuest = await tx.guest.create({
            data: {
              propertyId: session.propertyId,
              firstName: input.guest.firstName.trim(),
              lastName: input.guest.lastName.trim(),
              email: input.guest.email?.trim().toLowerCase(),
              phone: input.guest.phone?.trim(),
              nationality: input.guest.nationality?.trim(),
              dietaryNotes: input.guest.dietaryNotes?.trim(),
            },
          });
          guestId = newGuest.id;
        }
      }

      // Generate unique human-readable reservation code
      const year = new Date().getUTCFullYear();
      const count = await tx.reservation.count({ where: { propertyId: session.propertyId } });
      const suffix = `${String(count + 1).padStart(5, '0')}-${Math.floor(10 + Math.random() * 89)}`;
      const reservationCode = `ML-${year}-${suffix}`;

      const created = await tx.reservation.create({
        data: {
          propertyId: session.propertyId,
          reservationCode,
          guestId,
          status: targetStatus,
          operationalStatus: OperationalStayStatus.PRE_ARRIVAL,
          channel: input.channel,
          mealPlanCode: input.mealPlanCode,
          checkInDate: new Date(`${input.checkInDate}T00:00:00.000Z`),
          checkOutDate: new Date(`${input.checkOutDate}T00:00:00.000Z`),
          nights: nightsList.length,
          adults: totalAdults,
          childrenUnder6: totalUnder6,
          children6To11: total6To11,
          isGroupBooking: Boolean(input.isGroupBooking || input.rooms.length > 1),
          groupName: input.groupName?.trim(),
          subtotalAmount,
          discountPercent,
          discountAmount,
          totalAmount,
          isComplimentary: Boolean(input.isComplimentary),
          requiresManagementReview: reviewReasons.length > 0,
          reviewReason: reviewReasons.length > 0 ? reviewReasons.join(' ') : null,
          specialRequests: input.specialRequests?.trim(),
          confirmedAt: targetStatus === ReservationStatus.CONFIRMED ? new Date() : null,
          sourceHoldId: sourceHold?.id,
          createdById: session.userId || undefined,
          rooms: {
            create: input.rooms.map((r, idx) => {
              const q = quotes[idx];
              return {
                roomCategoryId: r.roomCategoryId,
                physicalRoomId: r.physicalRoomId ?? null,
                adults: r.adults,
                childrenUnder6: r.childrenUnder6 ?? 0,
                children6To11: r.children6To11 ?? 0,
                mealPlanCode: r.mealPlanCode ?? input.mealPlanCode,
                roomSubtotal: q.roomSubtotal,
                mealSubtotal: q.mealSubtotal,
                lineTotal: q.lineTotal,
                nightlyRates: {
                  create: q.nightlyBreakdown.map((n) => ({
                    stayDate: new Date(`${n.stayDate}T00:00:00.000Z`),
                    rateVersionId: n.rateVersionId,
                    baseRoomRate: n.baseRoomRate,
                    channelAdjustment: n.channelAdjustment,
                    extraAdultCharge: n.extraAdultCharge,
                    adultMealCharge: n.adultMealCharge,
                    childMealCharge: n.childMealCharge,
                    totalNightRate: n.totalNightRate,
                    breakdownNotes: n.breakdownNotes,
                  })),
                },
              };
            }),
          },
          history: {
            create: {
              changedById: session.userId,
              changeType: 'CREATED',
              newData: { status: targetStatus, totalAmount, nights: nightsList.length },
              notes: sourceHold ? `Converted from hold ${sourceHold.id}` : 'Reservation created',
            },
          },
        },
        include: {
          guest: true,
          rooms: {
            include: {
              roomCategory: true,
              nightlyRates: { orderBy: { stayDate: 'asc' } },
            },
          },
        },
      });

      // Open Guest Folio for confirmed reservations
      if (targetStatus === ReservationStatus.CONFIRMED) {
        await tx.guestFolio.create({
          data: {
            propertyId: session.propertyId,
            reservationId: created.id,
            folioNumber: `FOL-${reservationCode}`,
            totalCharges: totalAmount,
            totalPaid: 0,
            balanceDue: totalAmount,
            status: 'OPEN',
          },
        });
      }

      // Mark source hold as CONVERTED atomically
      if (sourceHold) {
        await tx.inventoryHold.update({
          where: { id: sourceHold.id },
          data: {
            status: HoldStatus.CONVERTED,
            convertedToResId: created.id,
          },
        });
      }

      // Create Approval requests if required
      if (discountApprovalRole) {
        await tx.approval.create({
          data: {
            propertyId: session.propertyId,
            type: input.isComplimentary ? 'COMPLIMENTARY_STAY' : 'DISCOUNT',
            entityType: 'Reservation',
            entityId: created.id,
            requiredRole: discountApprovalRole,
            reason: input.isComplimentary
              ? `Complimentary reservation ${reservationCode}`
              : `${discountPercent}% discount on ${reservationCode} (LKR ${discountAmount})`,
            requestedById: session.userId,
          },
        });
      }

      if (quotes.some((q) => q.requiresManagementReview)) {
        await tx.approval.create({
          data: {
            propertyId: session.propertyId,
            type: 'LONG_STAY_OR_YEAR_REVIEW',
            entityType: 'Reservation',
            entityId: created.id,
            requiredRole: 'MANAGEMENT',
            reason: quotes.flatMap((q) => q.reviewReasons).join(' '),
            requestedById: session.userId,
          },
        });
      }

      await tx.notification.create({
        data: {
          propertyId: session.propertyId,
          type: 'NEW_RESERVATION',
          title:
            targetStatus === ReservationStatus.CONFIRMED
              ? `New Confirmed Booking ${reservationCode}`
              : `New Enquiry ${reservationCode}`,
          message: `${created.guest.firstName} ${created.guest.lastName} · ${input.checkInDate} to ${input.checkOutDate} · LKR ${totalAmount.toLocaleString()}`,
          linkUrl: `/reservations`,
        },
      });

      return created;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'RESERVATION_CREATED',
      entityType: 'Reservation',
      entityId: reservation.id,
      summary: `Created ${reservation.status} reservation ${reservation.reservationCode} (LKR ${totalAmount}).`,
    });

    return reservation;
  }

  async confirmEnquiry(session: AuthenticatedSession, reservationId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.reservation.findFirst({
        where: { id: reservationId, propertyId: session.propertyId },
        include: { rooms: true },
      });
      if (!res) throw new NotFoundException('Reservation not found.');
      if (res.status !== ReservationStatus.ENQUIRY) {
        throw new BadRequestException('Only enquiries can be confirmed.');
      }

      const categoryCounts = new Map<string, number>();
      for (const r of res.rooms) {
        categoryCounts.set(r.roomCategoryId, (categoryCounts.get(r.roomCategoryId) ?? 0) + 1);
      }
      for (const catId of Array.from(categoryCounts.keys()).sort()) {
        await tx.$queryRaw`SELECT id FROM "RoomCategory" WHERE id = ${catId} FOR UPDATE`;
      }

      const checkInIso = res.checkInDate.toISOString().slice(0, 10);
      const checkOutIso = res.checkOutDate.toISOString().slice(0, 10);

      for (const [catId, needed] of categoryCounts.entries()) {
        const avail = await this.roomsService.calculateCategoryAvailability(tx, {
          propertyId: session.propertyId,
          roomCategoryId: catId,
          checkInIso,
          checkOutIso,
          excludeReservationId: res.id,
        });
        if (avail.minAvailable < needed) {
          throw new ConflictException(
            `Cannot confirm enquiry: insufficient availability (${avail.minAvailable} available, ${needed} required).`,
          );
        }
      }

      const confirmed = await tx.reservation.update({
        where: { id: res.id },
        data: {
          status: ReservationStatus.CONFIRMED,
          confirmedAt: new Date(),
          history: {
            create: {
              changedById: session.userId,
              changeType: 'CONFIRMED',
              previousData: { status: ReservationStatus.ENQUIRY },
              newData: { status: ReservationStatus.CONFIRMED },
            },
          },
        },
        include: { guest: true, rooms: true },
      });

      const existingFolio = await tx.guestFolio.findUnique({ where: { reservationId: res.id } });
      if (!existingFolio) {
        await tx.guestFolio.create({
          data: {
            propertyId: session.propertyId,
            reservationId: res.id,
            folioNumber: `FOL-${res.reservationCode}`,
            totalCharges: res.totalAmount,
            totalPaid: 0,
            balanceDue: res.totalAmount,
            status: 'OPEN',
          },
        });
      }

      return confirmed;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'RESERVATION_CONFIRMED',
      entityType: 'Reservation',
      entityId: updated.id,
      summary: `Confirmed reservation ${updated.reservationCode}.`,
    });

    return updated;
  }

  async cancelReservation(
    session: AuthenticatedSession,
    reservationId: string,
    reason: string,
  ) {
    if (!reason?.trim()) {
      throw new BadRequestException('A cancellation reason is required.');
    }

    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
      include: { rooms: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');
    if (res.status === ReservationStatus.CANCELLED) {
      throw new BadRequestException('Reservation is already cancelled.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.reservation.update({
        where: { id: res.id },
        data: {
          status: ReservationStatus.CANCELLED,
          cancellationReason: reason.trim(),
          cancelledAt: new Date(),
          history: {
            create: {
              changedById: session.userId,
              changeType: 'CANCELLED',
              previousData: { status: res.status },
              newData: { status: ReservationStatus.CANCELLED, reason: reason.trim() },
            },
          },
        },
      });

      // Notify matching waitlist entries if any
      const categoryIds = Array.from(new Set(res.rooms.map((r) => r.roomCategoryId)));
      const waitlistMatches = await tx.waitlistEntry.findMany({
        where: {
          propertyId: session.propertyId,
          roomCategoryId: { in: categoryIds },
          status: 'WAITING',
          checkInDate: { lt: res.checkOutDate },
          checkOutDate: { gt: res.checkInDate },
        },
      });

      for (const wl of waitlistMatches) {
        await tx.waitlistEntry.update({
          where: { id: wl.id },
          data: { status: 'NOTIFIED' },
        });
        await tx.notification.create({
          data: {
            propertyId: session.propertyId,
            type: 'WAITLIST_AVAILABILITY',
            title: 'Waitlist Room Available',
            message: `Cancellation of ${res.reservationCode} freed inventory matching waitlist guest ${wl.guestName}.`,
            linkUrl: '/reservations',
          },
        });
      }

      return cancelled;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'RESERVATION_CANCELLED',
      entityType: 'Reservation',
      entityId: res.id,
      summary: `Cancelled reservation ${res.reservationCode}: ${reason.trim()}`,
    });

    return updated;
  }

  /**
   * Operational Check-In / Check-Out / No-Show transition (separate from core status).
   * On CHECKED_OUT: automatically creates HousekeepingTask(s) and marks physical rooms DIRTY!
   */
  async updateOperationalStatus(
    session: AuthenticatedSession,
    reservationId: string,
    operationalStatus: OperationalStayStatus,
    physicalRoomId?: string,
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
      include: { rooms: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');
    if (res.status !== ReservationStatus.CONFIRMED && res.status !== ReservationStatus.COMPLETED) {
      throw new BadRequestException('Operational check-in/out applies only to confirmed reservations.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      if (physicalRoomId && res.rooms.length > 0) {
        await tx.reservationRoom.update({
          where: { id: res.rooms[0].id },
          data: { physicalRoomId },
        });
      }

      const updated = await tx.reservation.update({
        where: { id: res.id },
        data: {
          operationalStatus,
          ...(operationalStatus === OperationalStayStatus.CHECKED_OUT
            ? { status: ReservationStatus.COMPLETED, completedAt: new Date() }
            : {}),
          history: {
            create: {
              changedById: session.userId,
              changeType: `OPERATIONAL_${operationalStatus}`,
              previousData: { operationalStatus: res.operationalStatus },
              newData: { operationalStatus },
            },
          },
        },
        include: { rooms: true },
      });

      const createdTasks: string[] = [];
      if (operationalStatus === OperationalStayStatus.CHECKED_OUT) {
        await tx.guest.update({
          where: { id: res.guestId },
          data: { totalStays: { increment: 1 } },
        });

        for (const rr of updated.rooms) {
          let roomId = rr.physicalRoomId;
          if (!roomId) {
            // Auto-resolve an active physical room in this category if not explicitly assigned
            const fallback = await tx.physicalRoom.findFirst({
              where: { propertyId: session.propertyId, roomCategoryId: rr.roomCategoryId, isActive: true },
            });
            roomId = fallback?.id ?? null;
          }
          if (roomId) {
            await tx.physicalRoom.update({
              where: { id: roomId },
              data: { housekeepingStatus: RoomHousekeepingStatus.DIRTY },
            });
            const task = await tx.housekeepingTask.create({
              data: {
                propertyId: session.propertyId,
                physicalRoomId: roomId,
                taskType: 'CHECKOUT_CLEAN',
                priority: 'HIGH',
                status: TaskStatus.PENDING,
                scheduledFor: new Date(),
                notes: `Auto-generated checkout cleaning for reservation ${res.reservationCode}.`,
              },
            });
            createdTasks.push(task.id);
          }
        }
      }

      return { reservation: updated, housekeepingTaskIds: createdTasks };
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: `RESERVATION_${operationalStatus}`,
      entityType: 'Reservation',
      entityId: res.id,
      summary: `Updated ${res.reservationCode} operational status to ${operationalStatus}.`,
    });

    return result;
  }

  async listWaitlist(propertyId: string) {
    return this.prisma.waitlistEntry.findMany({
      where: { propertyId },
      include: { roomCategory: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addToWaitlist(
    session: AuthenticatedSession,
    data: {
      roomCategoryId: string;
      guestName: string;
      guestEmail?: string;
      guestPhone?: string;
      checkInDate: string;
      checkOutDate: string;
      roomsNeeded?: number;
      notes?: string;
    },
  ) {
    return this.prisma.waitlistEntry.create({
      data: {
        propertyId: session.propertyId,
        roomCategoryId: data.roomCategoryId,
        guestName: data.guestName.trim(),
        guestEmail: data.guestEmail?.trim(),
        guestPhone: data.guestPhone?.trim(),
        checkInDate: new Date(`${data.checkInDate}T00:00:00.000Z`),
        checkOutDate: new Date(`${data.checkOutDate}T00:00:00.000Z`),
        roomsNeeded: data.roomsNeeded ?? 1,
        notes: data.notes?.trim(),
      },
      include: { roomCategory: true },
    });
  }
}
