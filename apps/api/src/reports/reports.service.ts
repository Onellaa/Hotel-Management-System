import { Injectable } from '@nestjs/common';
import { OperationalStayStatus, PaymentType, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Comprehensive M02 Operational Financial Reporting Suite.
   * Explicitly labeled as Operational Management Reporting (distinct from statutory tax accounting).
   */
  async getFinancialReportSuite(
    propertyId: string,
    fromDateIso?: string,
    toDateIso?: string,
  ) {
    const now = new Date();
    const fromDate = fromDateIso
      ? new Date(`${fromDateIso}T00:00:00.000Z`)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const toDate = toDateIso
      ? new Date(`${toDateIso}T23:59:59.999Z`)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

    const periodDays = Math.max(
      1,
      Math.ceil((toDate.getTime() - fromDate.getTime()) / 86400000),
    );

    const [
      physicalRooms,
      categories,
      reservations,
      payments,
      refunds,
      expenses,
      supplierInvoices,
    ] = await Promise.all([
      this.prisma.physicalRoom.count({ where: { propertyId, isActive: true } }),
      this.prisma.roomCategory.findMany({
        where: { propertyId, isActive: true },
        include: { physicalRooms: { where: { isActive: true } } },
      }),
      this.prisma.reservation.findMany({
        where: {
          propertyId,
          checkInDate: { lte: toDate },
          checkOutDate: { gte: fromDate },
        },
        include: {
          guest: { select: { firstName: true, lastName: true } },
          rooms: { include: { roomCategory: { select: { id: true, name: true } } } },
          folio: true,
        },
      }),
      this.prisma.paymentTransaction.findMany({
        where: { propertyId, receivedAt: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.refund.findMany({
        where: { propertyId, createdAt: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.expense.findMany({
        where: { propertyId, expenseDate: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.supplierInvoice.findMany({
        where: { propertyId },
        include: { supplier: { select: { name: true } } },
      }),
    ]);

    const activeBookings = reservations.filter(
      (r) => r.status === ReservationStatus.CONFIRMED || r.status === ReservationStatus.COMPLETED,
    );
    const earnedBookings = reservations.filter(
      (r) =>
        r.status === ReservationStatus.COMPLETED ||
        r.operationalStatus === OperationalStayStatus.CHECKED_IN,
    );

    const confirmedReservationValue = round2(
      activeBookings.reduce((s, r) => s + Number(r.totalAmount), 0),
    );
    const actualEarnedRevenue = round2(
      earnedBookings.reduce((s, r) => s + Number(r.totalAmount), 0),
    );
    const totalCashCollected = round2(
      payments.reduce((s, p) => s + Number(p.amount), 0),
    );
    const advancePaymentsCollected = round2(
      payments
        .filter((p) => p.paymentType === PaymentType.ADVANCE)
        .reduce((s, p) => s + Number(p.amount), 0),
    );
    const processedRefunds = round2(
      refunds
        .filter((r) => r.status === 'PROCESSED')
        .reduce((s, r) => s + Number(r.amount), 0),
    );
    const totalExpenses = round2(
      expenses
        .filter((e) => e.status === 'APPROVED')
        .reduce((s, e) => s + Number(e.amount), 0),
    );
    const operatingProfit = round2(actualEarnedRevenue - processedRefunds - totalExpenses);
    const operatingMarginPct =
      actualEarnedRevenue > 0
        ? round2((operatingProfit / actualEarnedRevenue) * 100)
        : 0;

    // Occupancy, ADR & RevPAR
    const availableRoomNights = Math.max(1, physicalRooms * periodDays);
    const soldRoomNights = activeBookings.reduce((s, r) => s + r.nights * r.rooms.length, 0);
    const occupancyPct = round2((soldRoomNights / availableRoomNights) * 100);
    const adr = soldRoomNights > 0 ? round2(confirmedReservationValue / soldRoomNights) : 0;
    const revPar = round2(confirmedReservationValue / availableRoomNights);

    // Expense breakdown by category
    const expenseByCat = new Map<string, number>();
    for (const e of expenses) {
      expenseByCat.set(e.category, round2((expenseByCat.get(e.category) ?? 0) + Number(e.amount)));
    }

    // Room category profitability
    const roomProfitability = categories.map((cat) => {
      const catRevenue = round2(
        activeBookings.reduce((sum, r) => {
          const rmSum = r.rooms
            .filter((rr) => rr.roomCategoryId === cat.id)
            .reduce((s, rr) => s + Number(rr.lineTotal), 0);
          return sum + rmSum;
        }, 0),
      );
      const catNights = activeBookings.reduce(
        (sum, r) => sum + r.rooms.filter((rr) => rr.roomCategoryId === cat.id).length * r.nights,
        0,
      );
      return {
        categoryName: cat.name,
        physicalRooms: cat.physicalRooms.length,
        roomNightsSold: catNights,
        revenue: catRevenue,
        adr: catNights > 0 ? round2(catRevenue / catNights) : 0,
      };
    });

    // Channel performance
    const channelMap = new Map<string, { channel: string; bookings: number; revenue: number }>();
    for (const r of activeBookings) {
      const entry = channelMap.get(r.channel) || { channel: r.channel, bookings: 0, revenue: 0 };
      entry.bookings += 1;
      entry.revenue = round2(entry.revenue + Number(r.totalAmount));
      channelMap.set(r.channel, entry);
    }

    // Outstanding guest balances & supplier payables
    const outstandingGuestReceivables = activeBookings
      .filter((r) => Number(r.folio?.balanceDue ?? 0) > 0)
      .map((r) => ({
        reservationCode: r.reservationCode,
        guestName: `${r.guest.firstName} ${r.guest.lastName}`,
        checkOutDate: r.checkOutDate.toISOString().slice(0, 10),
        balanceDue: Number(r.folio?.balanceDue ?? 0),
      }));

    const supplierPayables = supplierInvoices
      .filter((i) => i.status !== 'PAID')
      .map((i) => ({
        supplierName: i.supplier.name,
        invoiceNumber: i.invoiceNumber,
        dueDate: i.dueDate?.toISOString().slice(0, 10) || '—',
        outstanding: round2(Number(i.amount) - Number(i.paidAmount)),
      }));

    // Financial Anomaly Detection (Explainable Rules)
    const anomalies: Array<{ severity: 'HIGH' | 'MEDIUM'; title: string; detail: string }> = [];
    for (const r of activeBookings) {
      if (Number(r.discountPercent) > 15) {
        anomalies.push({
          severity: 'MEDIUM',
          title: `High Discount (${r.discountPercent}%) on ${r.reservationCode}`,
          detail: `Discount amount LKR ${r.discountAmount} applied for ${r.guest.firstName} ${r.guest.lastName}.`,
        });
      }
    }
    const avgExpense =
      expenses.length > 0
        ? expenses.reduce((s, e) => s + Number(e.amount), 0) / expenses.length
        : 0;
    for (const e of expenses) {
      if (avgExpense > 0 && Number(e.amount) > avgExpense * 2) {
        anomalies.push({
          severity: 'HIGH',
          title: `Unusual Expense Spike: ${e.category}`,
          detail: `LKR ${e.amount} (${e.description}) is >2× the period average expense.`,
        });
      }
    }

    return {
      reportType: 'OPERATIONAL_MANAGEMENT_REPORT',
      disclaimer:
        'Operational Management Report derived from live PMS records. Not a substitute for audited statutory tax filings.',
      period: {
        fromDate: fromDate.toISOString().slice(0, 10),
        toDate: toDate.toISOString().slice(0, 10),
        periodDays,
      },
      profitAndLoss: {
        confirmedReservationValue,
        actualEarnedRevenue,
        totalCashCollected,
        advancePaymentsCollected,
        processedRefunds,
        totalExpenses,
        operatingProfit,
        operatingMarginPct,
      },
      occupancyMetrics: {
        physicalRooms,
        availableRoomNights,
        soldRoomNights,
        occupancyPct,
        adr,
        revPar,
      },
      expenseBreakdown: Array.from(expenseByCat.entries()).map(([category, amount]) => ({
        category,
        amount,
      })),
      roomProfitability,
      channelPerformance: Array.from(channelMap.values()),
      outstandingGuestReceivables,
      supplierPayables,
      anomalies,
    };
  }
}
