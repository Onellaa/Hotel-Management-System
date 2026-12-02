import { Injectable } from '@nestjs/common';
import {
  BookingChannel,
  HoldStatus,
  OperationalStayStatus,
  OutOfServiceStatus,
  PaymentType,
  ReservationStatus,
} from '@prisma/client';
import { toColomboDateString } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(
    session: AuthenticatedSession,
    filters: {
      fromDate?: string;
      toDate?: string;
      roomCategoryId?: string;
      channel?: BookingChannel;
    },
  ) {
    const propertyId = session.propertyId;
    const canViewFinancials = session.permissions.has('dashboard:financial:view');

    const todayStr = toColomboDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const tomorrowDate = new Date(todayDate.getTime() + 86400000);

    const fromDate = filters.fromDate
      ? new Date(`${filters.fromDate}T00:00:00.000Z`)
      : new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), 1));
    const toDate = filters.toDate
      ? new Date(`${filters.toDate}T00:00:00.000Z`)
      : new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 0));

    const [
      physicalRooms,
      activeHoldsToday,
      oosBlocksToday,
      reservations,
      payments,
      refunds,
      expenses,
      categories,
    ] = await Promise.all([
      this.prisma.physicalRoom.findMany({
        where: {
          propertyId,
          isActive: true,
          ...(filters.roomCategoryId ? { roomCategoryId: filters.roomCategoryId } : {}),
        },
      }),
      this.prisma.inventoryHold.findMany({
        where: {
          propertyId,
          status: HoldStatus.ACTIVE,
          expiresAt: { gt: new Date() },
          checkInDate: { lte: todayDate },
          checkOutDate: { gt: todayDate },
          ...(filters.roomCategoryId ? { roomCategoryId: filters.roomCategoryId } : {}),
        },
      }),
      this.prisma.outOfServiceBlock.findMany({
        where: {
          propertyId,
          status: { in: [OutOfServiceStatus.ACTIVE, OutOfServiceStatus.RESTORATION_PENDING] },
          startDate: { lte: todayDate },
          endDate: { gt: todayDate },
        },
      }),
      this.prisma.reservation.findMany({
        where: {
          propertyId,
          ...(filters.channel ? { channel: filters.channel } : {}),
          ...(filters.roomCategoryId
            ? { rooms: { some: { roomCategoryId: filters.roomCategoryId } } }
            : {}),
        },
        include: {
          guest: { select: { firstName: true, lastName: true } },
          rooms: { include: { roomCategory: { select: { id: true, name: true } } } },
          folio: true,
        },
      }),
      this.prisma.paymentTransaction.findMany({
        where: { propertyId, receivedAt: { gte: fromDate, lte: new Date(toDate.getTime() + 86400000) } },
      }),
      this.prisma.refund.findMany({
        where: { propertyId, status: 'PROCESSED' },
      }),
      this.prisma.expense.findMany({
        where: { propertyId, expenseDate: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.roomCategory.findMany({
        where: { propertyId, isActive: true },
        include: { physicalRooms: { where: { isActive: true } } },
      }),
    ]);

    const totalRooms = physicalRooms.length;
    const outOfServiceRooms = new Set(oosBlocksToday.map((b) => b.physicalRoomId)).size;
    const roomsOnHold = activeHoldsToday.reduce((s, h) => s + h.quantity, 0);

    const activeStaysToday = reservations.filter(
      (r) =>
        (r.status === ReservationStatus.CONFIRMED || r.status === ReservationStatus.COMPLETED) &&
        r.checkInDate <= todayDate &&
        r.checkOutDate > todayDate,
    );

    const occupiedRooms = activeStaysToday
      .filter((r) => r.operationalStatus === OperationalStayStatus.CHECKED_IN)
      .reduce((s, r) => s + r.rooms.length, 0);

    const reservedRooms = activeStaysToday
      .filter((r) => r.operationalStatus === OperationalStayStatus.PRE_ARRIVAL)
      .reduce((s, r) => s + r.rooms.length, 0);

    const availableRooms = Math.max(
      0,
      totalRooms - occupiedRooms - reservedRooms - roomsOnHold - outOfServiceRooms,
    );

    const confirmedBookings = reservations.filter((r) => r.status === ReservationStatus.CONFIRMED).length;
    const cancelledBookings = reservations.filter((r) => r.status === ReservationStatus.CANCELLED).length;
    const completedBookings = reservations.filter((r) => r.status === ReservationStatus.COMPLETED).length;

    const todaysArrivals = reservations.filter(
      (r) =>
        r.status === ReservationStatus.CONFIRMED &&
        r.checkInDate >= todayDate &&
        r.checkInDate < tomorrowDate,
    ).length;

    const todaysDepartures = reservations.filter(
      (r) =>
        (r.status === ReservationStatus.CONFIRMED || r.status === ReservationStatus.COMPLETED) &&
        r.checkOutDate >= todayDate &&
        r.checkOutDate < tomorrowDate,
    ).length;

    // Financial KPIs: clearly distinguish Reservation Value vs Earned Revenue vs Cash Collected
    const confirmedAndCompleted = reservations.filter(
      (r) => r.status === ReservationStatus.CONFIRMED || r.status === ReservationStatus.COMPLETED,
    );

    const totalReservationValue = confirmedAndCompleted.reduce(
      (s, r) => s + Number(r.totalAmount),
      0,
    );

    // Actual earned revenue = completed stays + checked-in stays proportionally
    const actualEarnedRevenue = reservations
      .filter(
        (r) =>
          r.status === ReservationStatus.COMPLETED ||
          r.operationalStatus === OperationalStayStatus.CHECKED_IN,
      )
      .reduce((s, r) => s + Number(r.totalAmount), 0);

    const totalPaymentsReceived = payments.reduce((s, p) => s + Number(p.amount), 0);
    const advancePayments = payments
      .filter((p) => p.paymentType === PaymentType.ADVANCE)
      .reduce((s, p) => s + Number(p.amount), 0);
    const totalRefunds = refunds.reduce((s, rf) => s + Number(rf.amount), 0);
    const outstandingBalances = confirmedAndCompleted.reduce(
      (s, r) => s + Number(r.folio?.balanceDue ?? 0),
      0,
    );
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const operatingProfit = actualEarnedRevenue - totalRefunds - totalExpenses;

    const totalRoomNightsSold = confirmedAndCompleted.reduce(
      (s, r) => s + r.nights * r.rooms.length,
      0,
    );
    const sellableRooms = Math.max(1, totalRooms - outOfServiceRooms);
    const occupancyPercentage = Math.round(((occupiedRooms + reservedRooms) / sellableRooms) * 1000) / 10;
    const adr = totalRoomNightsSold > 0 ? Math.round(totalReservationValue / totalRoomNightsSold) : 0;
    const revPar = Math.round((adr * occupancyPercentage) / 100);

    // Channel Performance Analytics
    const channelMap = new Map<string, { channel: string; bookings: number; value: number }>();
    for (const r of confirmedAndCompleted) {
      const entry = channelMap.get(r.channel) || { channel: r.channel, bookings: 0, value: 0 };
      entry.bookings += 1;
      entry.value += Number(r.totalAmount);
      channelMap.set(r.channel, entry);
    }

    // Room Category Performance Analytics
    const categoryPerformance = categories.map((cat) => {
      const catValue = confirmedAndCompleted.reduce((sum, r) => {
        const lineSum = r.rooms
          .filter((rr) => rr.roomCategoryId === cat.id)
          .reduce((ls, rr) => ls + Number(rr.lineTotal), 0);
        return sum + lineSum;
      }, 0);
      const catBookings = confirmedAndCompleted.filter((r) =>
        r.rooms.some((rr) => rr.roomCategoryId === cat.id),
      ).length;
      return {
        categoryId: cat.id,
        name: cat.name,
        physicalRooms: cat.physicalRooms.length,
        bookings: catBookings,
        revenue: canViewFinancials ? catValue : null,
      };
    });

    // 14-day Forward Occupancy Forecast
    const forecast: Array<{ date: string; occupied: number; available: number; occupancyPct: number }> = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(todayDate.getTime() + i * 86400000);
      const dateStr = d.toISOString().slice(0, 10);
      const booked = confirmedAndCompleted
        .filter((r) => r.checkInDate <= d && r.checkOutDate > d)
        .reduce((s, r) => s + r.rooms.length, 0);
      const avail = Math.max(0, totalRooms - booked);
      forecast.push({
        date: dateStr,
        occupied: booked,
        available: avail,
        occupancyPct: totalRooms > 0 ? Math.round((booked / totalRooms) * 100) : 0,
      });
    }

    return {
      asOfDate: todayStr,
      canViewFinancials,
      kpis: {
        totalRooms,
        availableRooms,
        occupiedRooms,
        reservedRooms,
        roomsOnHold,
        outOfServiceRooms,
        confirmedBookings,
        cancelledBookings,
        completedBookings,
        todaysArrivals,
        todaysDepartures,
        occupancyPercentage,
        ...(canViewFinancials
          ? {
              totalReservationValue,
              actualEarnedRevenue,
              totalPaymentsReceived,
              advancePayments,
              outstandingBalances,
              refunds: totalRefunds,
              totalExpenses,
              operatingProfit,
              adr,
              revPar,
            }
          : {}),
      },
      analytics: {
        channelPerformance: Array.from(channelMap.values()).map((c) => ({
          ...c,
          value: canViewFinancials ? c.value : null,
        })),
        categoryPerformance,
        forwardOccupancyForecast: forecast,
        revenueVsExpenses: canViewFinancials
          ? [
              { label: 'Reservation Value', amount: totalReservationValue },
              { label: 'Earned Revenue', amount: actualEarnedRevenue },
              { label: 'Cash Collected', amount: totalPaymentsReceived },
              { label: 'Expenses', amount: totalExpenses },
              { label: 'Operating Profit', amount: operatingProfit },
            ]
          : [],
      },
    };
  }
}
