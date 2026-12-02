import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { BookingChannel, MealPlanCode, RoleCode, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RoomsService } from '../rooms/rooms.service';
import { PricingEngineService } from '../rates/pricing-engine.service';
import { ReservationsService } from '../reservations/reservations.service';
import { BillingService } from '../billing/billing.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';
import { signStayToken, verifyStayToken } from './stay-token.util';

@Injectable()
export class PublicPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
    private readonly pricingEngine: PricingEngineService,
    private readonly reservationsService: ReservationsService,
    private readonly billingService: BillingService,
  ) {}

  private async resolveProperty(propertyCode = 'ML-FLAGSHIP') {
    const property = await this.prisma.property.findUnique({
      where: { code: propertyCode.toUpperCase() },
      include: {
        policies: {
          select: {
            checkInTime: true,
            checkOutTime: true,
            cancellationPolicyText: true,
            depositPercentRequired: true,
          },
        },
        roomCategories: {
          where: { isActive: true },
          include: {
            physicalRooms: { where: { isActive: true }, select: { id: true } },
            ratePlans: {
              where: { isActive: true },
              include: {
                versions: {
                  where: { status: 'PUBLISHED' },
                  orderBy: [{ year: 'desc' }, { publishedAt: 'desc' }],
                  take: 1,
                },
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!property || !property.isActive) {
      throw new NotFoundException('Hotel property not found.');
    }
    return property;
  }

  private buildWebsiteSession(propertyId: string): AuthenticatedSession {
    return {
      sessionId: 'public-website',
      userId: 'public-guest',
      email: 'website@mudandleaf.example',
      fullName: 'Public Booking Website',
      isSuperAdmin: false,
      propertyId,
      roleCode: RoleCode.RESERVATION_OFFICER,
      roleName: 'Website Booking Channel',
      permissions: new Set(['reservations:create', 'billing:manage']),
    };
  }

  async getHotelShowcase(propertyCode = 'ML-FLAGSHIP') {
    const property = await this.resolveProperty(propertyCode);
    return {
      property: {
        code: property.code,
        name: property.name,
        tagline: property.tagline,
        address: property.address,
        phone: property.phone,
        email: property.email,
        currency: property.currency,
        timezone: property.timezone,
        policies: property.policies,
      },
      categories: property.roomCategories.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        description: c.description,
        maxAdults: c.maxAdults,
        maxChildren: c.maxChildren,
        maxAdultsWithChildren: c.maxAdultsWithChildren,
        roomCount: c.physicalRooms.length,
        startingRateLkr: c.ratePlans[0]?.versions[0]
          ? Number(c.ratePlans[0].versions[0].baseBbRate)
          : null,
      })),
    };
  }

  async checkPublicAvailabilityAndQuote(params: {
    propertyCode?: string;
    checkInDate: string;
    checkOutDate: string;
    adults: number;
    childrenUnder6?: number;
    children6To11?: number;
    mealPlanCode: MealPlanCode;
  }) {
    const property = await this.resolveProperty(params.propertyCode);

    const results = await Promise.all(
      property.roomCategories.map(async (cat) => {
        const availability = await this.roomsService.calculateCategoryAvailability(
          this.prisma,
          {
            propertyId: property.id,
            roomCategoryId: cat.id,
            checkInIso: params.checkInDate,
            checkOutIso: params.checkOutDate,
          },
        );

        let quote: any = null;
        let occupancyError: string | null = null;
        try {
          quote = await this.pricingEngine.quoteRoomStay({
            propertyId: property.id,
            roomCategoryId: cat.id,
            checkInIso: params.checkInDate,
            checkOutIso: params.checkOutDate,
            adults: params.adults,
            childrenUnder6: params.childrenUnder6 ?? 0,
            children6To11: params.children6To11 ?? 0,
            mealPlanCode: params.mealPlanCode,
            channel: BookingChannel.HOTEL_WEBSITE,
          });
        } catch (err: any) {
          occupancyError = err?.message || 'Selected occupancy not supported for this room.';
        }

        return {
          roomCategoryId: cat.id,
          code: cat.code,
          name: cat.name,
          description: cat.description,
          availableRooms: availability.minAvailable,
          isBookable: availability.minAvailable > 0 && !occupancyError && Boolean(quote),
          occupancyError,
          quote,
        };
      }),
    );

    return {
      propertyName: property.name,
      checkInDate: params.checkInDate,
      checkOutDate: params.checkOutDate,
      categories: results,
    };
  }

  async createPublicBooking(data: {
    propertyCode?: string;
    type?: 'CONFIRMED' | 'ENQUIRY';
    roomCategoryId: string;
    checkInDate: string;
    checkOutDate: string;
    adults: number;
    childrenUnder6?: number;
    children6To11?: number;
    mealPlanCode: MealPlanCode;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    specialRequests?: string;
  }) {
    const property = await this.resolveProperty(data.propertyCode);
    const webSession = this.buildWebsiteSession(property.id);

    // Override userId to null-safe system user or omit createdById
    const res = await this.reservationsService.createReservation(
      { ...webSession, userId: '' } as any,
      {
        status: data.type === 'ENQUIRY' ? 'ENQUIRY' : 'CONFIRMED',
        channel: BookingChannel.HOTEL_WEBSITE,
        mealPlanCode: data.mealPlanCode,
        checkInDate: data.checkInDate,
        checkOutDate: data.checkOutDate,
        guest: {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phone: data.phone,
        },
        rooms: [
          {
            roomCategoryId: data.roomCategoryId,
            adults: data.adults,
            childrenUnder6: data.childrenUnder6 ?? 0,
            children6To11: data.children6To11 ?? 0,
            mealPlanCode: data.mealPlanCode,
          },
        ],
        specialRequests: data.specialRequests,
      },
    );

    const stayToken = signStayToken({
      reservationId: res.id,
      propertyId: property.id,
      exp: res.checkOutDate.getTime() + 48 * 60 * 60 * 1000,
    });

    return {
      reservationCode: res.reservationCode,
      status: res.status,
      checkInDate: res.checkInDate,
      checkOutDate: res.checkOutDate,
      nights: res.nights,
      totalAmount: Number(res.totalAmount),
      stayPortalToken: stayToken,
      stayPortalUrl: `/stay/${stayToken}`,
    };
  }

  async lookupReservation(reservationCode: string, email: string) {
    const res = await this.prisma.reservation.findUnique({
      where: { reservationCode: reservationCode.trim().toUpperCase() },
      include: {
        property: { select: { name: true, phone: true, email: true } },
        guest: { select: { firstName: true, lastName: true, email: true } },
        rooms: { include: { roomCategory: { select: { name: true } } } },
        folio: { select: { totalCharges: true, totalPaid: true, balanceDue: true } },
      },
    });
    if (
      !res ||
      !res.guest.email ||
      res.guest.email.toLowerCase() !== email.trim().toLowerCase()
    ) {
      throw new NotFoundException('No reservation found matching that code and email address.');
    }

    const stayToken = signStayToken({
      reservationId: res.id,
      propertyId: res.propertyId,
      exp: Math.max(Date.now() + 24 * 3600 * 1000, res.checkOutDate.getTime() + 48 * 3600 * 1000),
    });

    return {
      reservationCode: res.reservationCode,
      status: res.status,
      operationalStatus: res.operationalStatus,
      checkInDate: res.checkInDate,
      checkOutDate: res.checkOutDate,
      nights: res.nights,
      totalAmount: Number(res.totalAmount),
      guestName: `${res.guest.firstName} ${res.guest.lastName}`,
      rooms: res.rooms.map((r) => r.roomCategory.name),
      balanceDue: Number(res.folio?.balanceDue ?? 0),
      stayPortalToken: stayToken,
      stayPortalUrl: `/stay/${stayToken}`,
    };
  }

  async generateStaffStayToken(session: AuthenticatedSession, reservationId: string) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
    });
    if (!res) throw new NotFoundException('Reservation not found.');

    const token = signStayToken({
      reservationId: res.id,
      propertyId: res.propertyId,
      exp: Math.max(Date.now() + 24 * 3600 * 1000, res.checkOutDate.getTime() + 48 * 3600 * 1000),
    });

    return { token, url: `/stay/${token}` };
  }

  private async resolveStayFromToken(token: string) {
    const payload = verifyStayToken(token);
    if (!payload) {
      throw new UnauthorizedException('Invalid or expired stay portal link.');
    }
    const res = await this.prisma.reservation.findFirst({
      where: { id: payload.reservationId, propertyId: payload.propertyId },
      include: {
        property: { select: { id: true, name: true, phone: true, currency: true } },
        guest: true,
        rooms: {
          include: {
            roomCategory: { select: { name: true } },
            physicalRoom: { select: { roomNumber: true } },
          },
        },
        folio: {
          include: {
            payments: { select: { receiptNumber: true, amount: true, method: true, receivedAt: true } },
          },
        },
        serviceRequests: { orderBy: { createdAt: 'desc' } },
        foodOrders: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!res) throw new NotFoundException('Stay record not found.');
    return res;
  }

  async getStayPortalData(token: string) {
    const res = await this.resolveStayFromToken(token);
    const menu = await this.prisma.menuItem.findMany({
      where: { propertyId: res.propertyId, isAvailable: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return {
      property: res.property,
      stay: {
        reservationCode: res.reservationCode,
        status: res.status,
        operationalStatus: res.operationalStatus,
        checkInDate: res.checkInDate,
        checkOutDate: res.checkOutDate,
        nights: res.nights,
        mealPlanCode: res.mealPlanCode,
        guestName: `${res.guest.firstName} ${res.guest.lastName}`,
        dietaryNotes: res.guest.dietaryNotes,
        idNumberRecorded: Boolean(res.guest.idNumber),
        rooms: res.rooms.map((r) => ({
          category: r.roomCategory.name,
          roomNumber: r.physicalRoom?.roomNumber || 'Assigned at Check-In',
        })),
      },
      folio: res.folio
        ? {
            folioNumber: res.folio.folioNumber,
            totalCharges: Number(res.folio.totalCharges),
            totalPaid: Number(res.folio.totalPaid),
            balanceDue: Number(res.folio.balanceDue),
            payments: res.folio.payments,
          }
        : null,
      serviceRequests: res.serviceRequests,
      foodOrders: res.foodOrders,
      menu,
    };
  }

  async submitPreArrivalCheckIn(
    token: string,
    data: { idType?: string; idNumber: string; dietaryNotes?: string; preferences?: string; digitalSignature: string },
  ) {
    const res = await this.resolveStayFromToken(token);
    if (!data.idNumber?.trim() || !data.digitalSignature?.trim()) {
      throw new BadRequestException('ID number and digital signature are required.');
    }

    await this.prisma.guest.update({
      where: { id: res.guestId },
      data: {
        idType: data.idType || 'Passport/NIC',
        idNumber: data.idNumber.trim(),
        dietaryNotes: data.dietaryNotes?.trim() || res.guest.dietaryNotes,
        preferences: data.preferences?.trim() || res.guest.preferences,
      },
    });

    await this.prisma.notification.create({
      data: {
        propertyId: res.propertyId,
        type: 'PRE_ARRIVAL_CHECKIN',
        title: `Self Check-In Completed — ${res.reservationCode}`,
        message: `${res.guest.firstName} ${res.guest.lastName} completed digital pre-arrival registration (Signed: ${data.digitalSignature.trim()}).`,
        linkUrl: '/front-office',
      },
    });

    return { success: true, message: 'Pre-arrival digital check-in submitted successfully.' };
  }

  async submitStayServiceRequest(
    token: string,
    data: { category: string; description: string },
  ) {
    const res = await this.resolveStayFromToken(token);
    const created = await this.prisma.guestServiceRequest.create({
      data: {
        propertyId: res.propertyId,
        reservationId: res.id,
        category: data.category,
        description: data.description.trim(),
        status: TaskStatus.PENDING,
      },
    });

    await this.prisma.notification.create({
      data: {
        propertyId: res.propertyId,
        type: 'QR_GUEST_REQUEST',
        title: `QR Guest Request (${data.category})`,
        message: `${res.reservationCode}: ${data.description.trim()}`,
        linkUrl: '/services',
      },
    });

    return created;
  }

  async submitStayFoodOrder(
    token: string,
    items: Array<{ menuItemId: string; quantity: number }>,
  ) {
    const res = await this.resolveStayFromToken(token);
    const menuItems = await this.prisma.menuItem.findMany({
      where: { propertyId: res.propertyId, id: { in: items.map((i) => i.menuItemId) } },
    });
    const byId = new Map(menuItems.map((m) => [m.id, m]));

    let totalAmount = 0;
    const resolved = items
      .map((i) => {
        const m = byId.get(i.menuItemId);
        if (!m || i.quantity <= 0) return null;
        const lineTotal = Number(m.price) * i.quantity;
        totalAmount += lineTotal;
        return { menuItemId: m.id, name: m.name, quantity: i.quantity, unitPrice: Number(m.price), lineTotal };
      })
      .filter(Boolean);

    if (!resolved.length) throw new BadRequestException('Select at least one menu item.');

    const order = await this.prisma.foodOrder.create({
      data: {
        propertyId: res.propertyId,
        reservationId: res.id,
        items: resolved as any,
        totalAmount,
        status: TaskStatus.PENDING,
      },
    });

    if (res.folio && totalAmount > 0) {
      await this.billingService.postCharge(
        this.buildWebsiteSession(res.propertyId),
        res.folio.id,
        {
          category: 'FNB',
          description: `QR Room Service: ${resolved.map((r: any) => `${r.quantity}x ${r.name}`).join(', ')}`,
          quantity: 1,
          unitPrice: totalAmount,
        },
      );
    }

    return order;
  }

  async submitStayFeedback(
    token: string,
    data: { rating: number; comment: string },
  ) {
    const res = await this.resolveStayFromToken(token);
    return this.prisma.guestFeedback.create({
      data: {
        propertyId: res.propertyId,
        guestId: res.guestId,
        reservationId: res.id,
        type: data.rating >= 4 ? 'COMPLIMENT' : data.rating <= 2 ? 'COMPLAINT' : 'FEEDBACK',
        rating: data.rating,
        comment: data.comment.trim(),
        status: data.rating <= 2 ? 'OPEN' : 'RESOLVED',
      },
    });
  }
}
