import { Injectable, NotFoundException } from '@nestjs/common';
import { MealPlanCode, ReservationStatus, TaskStatus } from '@prisma/client';
import { toColomboDateString } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class GuestServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billingService: BillingService,
  ) {}

  async listServiceRequests(propertyId: string) {
    return this.prisma.guestServiceRequest.findMany({
      where: { propertyId },
      include: {
        reservation: {
          select: {
            reservationCode: true,
            guest: { select: { firstName: true, lastName: true } },
            rooms: { include: { physicalRoom: { select: { roomNumber: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createServiceRequest(
    session: AuthenticatedSession,
    data: {
      reservationId: string;
      category: string;
      description: string;
      chargeAmount?: number;
      postToFolio?: boolean;
    },
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: data.reservationId, propertyId: session.propertyId },
      include: { folio: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');

    const req = await this.prisma.guestServiceRequest.create({
      data: {
        propertyId: session.propertyId,
        reservationId: res.id,
        category: data.category,
        description: data.description.trim(),
        chargeAmount: data.chargeAmount ?? null,
        status: TaskStatus.PENDING,
      },
    });

    if (data.chargeAmount && data.chargeAmount > 0 && data.postToFolio && res.folio) {
      await this.billingService.postCharge(session, res.folio.id, {
        category: data.category,
        description: `Guest Service: ${data.description.trim()}`,
        quantity: 1,
        unitPrice: data.chargeAmount,
      });
    }

    return req;
  }

  async updateServiceRequestStatus(
    session: AuthenticatedSession,
    id: string,
    status: TaskStatus,
  ) {
    const req = await this.prisma.guestServiceRequest.findFirst({
      where: { id, propertyId: session.propertyId },
    });
    if (!req) throw new NotFoundException('Service request not found.');

    return this.prisma.guestServiceRequest.update({
      where: { id: req.id },
      data: { status },
    });
  }

  async listMenuItems(propertyId: string) {
    return this.prisma.menuItem.findMany({
      where: { propertyId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async createMenuItem(
    session: AuthenticatedSession,
    data: { name: string; category: string; price: number },
  ) {
    return this.prisma.menuItem.create({
      data: {
        propertyId: session.propertyId,
        name: data.name.trim(),
        category: data.category.trim(),
        price: data.price,
      },
    });
  }

  async listFoodOrders(propertyId: string) {
    return this.prisma.foodOrder.findMany({
      where: { propertyId },
      include: {
        reservation: {
          select: {
            reservationCode: true,
            guest: { select: { firstName: true, lastName: true } },
            rooms: { include: { physicalRoom: { select: { roomNumber: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createFoodOrder(
    session: AuthenticatedSession,
    data: {
      reservationId: string;
      items: Array<{ menuItemId: string; quantity: number }>;
      postToFolio?: boolean;
    },
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: data.reservationId, propertyId: session.propertyId },
      include: { folio: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');

    const menuItems = await this.prisma.menuItem.findMany({
      where: { propertyId: session.propertyId, id: { in: data.items.map((i) => i.menuItemId) } },
    });
    const byId = new Map(menuItems.map((m) => [m.id, m]));

    let totalAmount = 0;
    const resolvedItems = data.items
      .map((i) => {
        const m = byId.get(i.menuItemId);
        if (!m) return null;
        const line = Number(m.price) * i.quantity;
        totalAmount += line;
        return { menuItemId: m.id, name: m.name, quantity: i.quantity, unitPrice: Number(m.price), lineTotal: line };
      })
      .filter(Boolean);

    const order = await this.prisma.foodOrder.create({
      data: {
        propertyId: session.propertyId,
        reservationId: res.id,
        items: resolvedItems as any,
        totalAmount,
        status: TaskStatus.PENDING,
      },
    });

    if (data.postToFolio !== false && totalAmount > 0 && res.folio) {
      await this.billingService.postCharge(session, res.folio.id, {
        category: 'FNB',
        description: `Room Service Order (${resolvedItems.map((i: any) => `${i.quantity}x ${i.name}`).join(', ')})`,
        quantity: 1,
        unitPrice: totalAmount,
      });
    }

    return order;
  }

  /**
   * Kitchen Meal Count Report (Section 14):
   * Calculates today's breakfast, lunch, and dinner headcounts + dietary notes from active reservations.
   */
  async getMealCountReport(propertyId: string, dateIso?: string) {
    const targetIso = dateIso || toColomboDateString(new Date());
    const targetDate = new Date(`${targetIso}T00:00:00.000Z`);

    const activeReservations = await this.prisma.reservation.findMany({
      where: {
        propertyId,
        status: ReservationStatus.CONFIRMED,
        checkInDate: { lte: targetDate },
        checkOutDate: { gt: targetDate },
      },
      include: {
        guest: { select: { firstName: true, lastName: true, dietaryNotes: true } },
        rooms: { include: { physicalRoom: { select: { roomNumber: true } } } },
      },
    });

    const totals = {
      breakfast: { adults: 0, children6To11: 0, childrenUnder6: 0 },
      lunch: { adults: 0, children6To11: 0, childrenUnder6: 0 },
      dinner: { adults: 0, children6To11: 0, childrenUnder6: 0 },
    };

    const dietaryAlerts: Array<{ reservationCode: string; guestName: string; room: string; notes: string }> = [];

    for (const r of activeReservations) {
      if (r.mealPlanCode === MealPlanCode.BB || r.mealPlanCode === MealPlanCode.HB || r.mealPlanCode === MealPlanCode.FB) {
        totals.breakfast.adults += r.adults;
        totals.breakfast.children6To11 += r.children6To11;
        totals.breakfast.childrenUnder6 += r.childrenUnder6;
      }
      if (r.mealPlanCode === MealPlanCode.FB) {
        totals.lunch.adults += r.adults;
        totals.lunch.children6To11 += r.children6To11;
        totals.lunch.childrenUnder6 += r.childrenUnder6;
      }
      if (r.mealPlanCode === MealPlanCode.HB || r.mealPlanCode === MealPlanCode.FB) {
        totals.dinner.adults += r.adults;
        totals.dinner.children6To11 += r.children6To11;
        totals.dinner.childrenUnder6 += r.childrenUnder6;
      }
      if (r.guest.dietaryNotes) {
        dietaryAlerts.push({
          reservationCode: r.reservationCode,
          guestName: `${r.guest.firstName} ${r.guest.lastName}`,
          room: r.rooms.map((rm) => rm.physicalRoom?.roomNumber || 'TBD').join(', '),
          notes: r.guest.dietaryNotes,
        });
      }
    }

    return {
      date: targetIso,
      activeReservationCount: activeReservations.length,
      totals,
      dietaryAlerts,
    };
  }
}
