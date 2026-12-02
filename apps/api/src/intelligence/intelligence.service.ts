import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  OperationalStayStatus,
  OutOfServiceStatus,
  ReservationStatus,
  TaskStatus,
} from '@prisma/client';
import { toColomboDateString } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RoomsService } from '../rooms/rooms.service';
import { RatesService } from '../rates/rates.service';
import { ConsumablesService } from '../consumables/consumables.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

export interface AssistantResponse {
  question: string;
  intent: string;
  dataType: 'CALCULATED_FACT' | 'EXPLAINABLE_PREDICTION' | 'ACCESS_RESTRICTED';
  dateRange: string;
  answer: string;
  supportingData: Record<string, unknown>;
  recommendations: string[];
  guardrailNotice: string;
}

@Injectable()
export class IntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
    private readonly ratesService: RatesService,
    private readonly consumablesService: ConsumablesService,
  ) {}

  async askAssistant(
    session: AuthenticatedSession,
    rawQuestion: string,
  ): Promise<AssistantResponse> {
    const question = rawQuestion.trim();
    const q = question.toLowerCase();
    const propertyId = session.propertyId;
    const canViewFinancials = session.permissions.has('dashboard:financial:view');
    const todayStr = toColomboDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

    const guardrailNotice =
      'Read-only DB-grounded assistant. Never executes payments, cancellations, refunds, or price publications without explicit staff approval.';

    // 1. Next Weekend / Availability Query
    if (q.includes('available') || q.includes('availability') || q.includes('weekend')) {
      // Find upcoming Friday -> Sunday
      const dayOfWeek = todayDate.getUTCDay();
      const daysUntilFri = (5 - dayOfWeek + 7) % 7 || 7;
      const fri = new Date(todayDate.getTime() + daysUntilFri * 86400000);
      const sun = new Date(fri.getTime() + 2 * 86400000);
      const friIso = fri.toISOString().slice(0, 10);
      const sunIso = sun.toISOString().slice(0, 10);

      const matrix = await this.roomsService.getAvailabilityMatrix(propertyId, friIso, sunIso);
      const totalMin = matrix.categories.reduce((s, c) => s + c.minAvailable, 0);
      const breakdown = matrix.categories
        .map((c) => `${c.name}: ${c.minAvailable} room(s) available`)
        .join('; ');

      return {
        question,
        intent: 'AVAILABILITY_CHECK',
        dataType: 'CALCULATED_FACT',
        dateRange: `${friIso} to ${sunIso}`,
        answer: `For the upcoming weekend (${friIso} to ${sunIso}), you have ${totalMin} total room(s) available across all nights: ${breakdown}.`,
        supportingData: { categories: matrix.categories.map((c) => ({ name: c.name, minAvailable: c.minAvailable })) },
        recommendations:
          totalMin <= 2
            ? ['Inventory is tightening for the weekend — consider applying weekend rate tiers or promoting direct website bookings.']
            : ['Ample weekend availability — consider launching a short-lead Bed & Breakfast promotion.'],
        guardrailNotice,
      };
    }

    // 2. Outstanding Payments Query (Permission-Gated!)
    if (q.includes('outstanding') || q.includes('unpaid') || q.includes('balance')) {
      if (!canViewFinancials && !session.permissions.has('payments:view')) {
        return {
          question,
          intent: 'OUTSTANDING_PAYMENTS',
          dataType: 'ACCESS_RESTRICTED',
          dateRange: todayStr,
          answer: 'Access restricted: your current role does not have permission to view guest financial balances or payment records.',
          supportingData: {},
          recommendations: ['Contact an Accountant, Front Office Officer, or Hotel Manager for billing inquiries.'],
          guardrailNotice,
        };
      }

      const folios = await this.prisma.guestFolio.findMany({
        where: { propertyId, balanceDue: { gt: 0 } },
        include: {
          reservation: {
            select: {
              reservationCode: true,
              checkOutDate: true,
              guest: { select: { firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { balanceDue: 'desc' },
      });

      const totalDue = folios.reduce((s, f) => s + Number(f.balanceDue), 0);
      return {
        question,
        intent: 'OUTSTANDING_PAYMENTS',
        dataType: 'CALCULATED_FACT',
        dateRange: `As of ${todayStr}`,
        answer:
          folios.length === 0
            ? 'All guest folios are currently settled with zero outstanding balance.'
            : `There are ${folios.length} guest folio(s) with outstanding balances totaling LKR ${totalDue.toLocaleString()}.`,
        supportingData: {
          totalDueLkr: totalDue,
          folios: folios.map((f) => ({
            reservationCode: f.reservation.reservationCode,
            guest: `${f.reservation.guest.firstName} ${f.reservation.guest.lastName}`,
            balanceDueLkr: Number(f.balanceDue),
          })),
        },
        recommendations: [
          'Send deposit/settlement reminders to arriving guests with balances exceeding 30%.',
        ],
        guardrailNotice,
      };
    }

    // 3. Maintenance Query
    if (q.includes('maintenance') || q.includes('out of service') || q.includes('repair')) {
      const [oos, openMaint] = await Promise.all([
        this.prisma.outOfServiceBlock.findMany({
          where: { propertyId, status: { in: [OutOfServiceStatus.ACTIVE, OutOfServiceStatus.RESTORATION_PENDING] } },
          include: { physicalRoom: { select: { roomNumber: true } } },
        }),
        this.prisma.maintenanceRequest.findMany({
          where: { propertyId, status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] } },
          include: { physicalRoom: { select: { roomNumber: true } } },
        }),
      ]);

      return {
        question,
        intent: 'MAINTENANCE_STATUS',
        dataType: 'CALCULATED_FACT',
        dateRange: `As of ${todayStr}`,
        answer: `Currently ${oos.length} room(s) are blocked Out-of-Service and ${openMaint.length} open maintenance ticket(s) exist.`,
        supportingData: {
          outOfServiceRooms: oos.map((b) => ({ room: b.physicalRoom.roomNumber, reason: b.reason, status: b.status })),
          openTickets: openMaint.map((m) => ({ room: m.physicalRoom?.roomNumber || 'General', title: m.title, priority: m.priority })),
        },
        recommendations:
          oos.length > 0
            ? ['Prioritize resolving Out-of-Service blocks and submitting restoration approvals to restore sellable inventory.']
            : ['All rooms are currently sellable with no active OOS blocks.'],
        guardrailNotice,
      };
    }

    // 4. Food Purchasing / Kitchen Demand Query
    if (q.includes('food') || q.includes('purchase') || q.includes('kitchen') || q.includes('stock')) {
      const [forecast, inv] = await Promise.all([
        this.consumablesService.getMealDemandForecast(propertyId, 7),
        this.consumablesService.getInventoryOverview(propertyId),
      ]);
      const lowItems = inv.items.filter((i) => i.isLowStock);

      return {
        question,
        intent: 'FOOD_DEMAND_FORECAST',
        dataType: 'EXPLAINABLE_PREDICTION',
        dateRange: `Next 7 days from ${todayStr}`,
        answer: `Over the next 7 days, confirmed reservations project ${forecast.totals.breakfastCovers} breakfast, ${forecast.totals.lunchCovers} lunch, and ${forecast.totals.dinnerCovers} dinner covers. ${lowItems.length} stock item(s) are currently at or below minimum threshold.`,
        supportingData: {
          mealTotals: forecast.totals,
          lowStockItems: lowItems.map((i) => ({
            name: i.name,
            current: `${Number(i.currentStock)} ${i.unit}`,
            suggestedReorder: `${i.suggestedReorderQty} ${i.unit}`,
          })),
        },
        recommendations:
          lowItems.length > 0
            ? [`Raise purchase orders for low-stock items: ${lowItems.map((i) => i.name).join(', ')}.`]
            : ['Current stock levels meet minimum thresholds for projected 7-day meal covers.'],
        guardrailNotice,
      };
    }

    // 5. Channel Performance / Expected Revenue (Permission-Gated!)
    if (/\b(channel|revenue|profit)\b/i.test(q)) {
      if (!canViewFinancials) {
        return {
          question,
          intent: 'FINANCIAL_QUERY',
          dataType: 'ACCESS_RESTRICTED',
          dateRange: todayStr,
          answer: 'Access restricted: financial revenue and profitability analytics require management or accounting permissions.',
          supportingData: {},
          recommendations: ['Sign in with an authorized Management or Accountant account to view financial analytics.'],
          guardrailNotice,
        };
      }

      const bookings = await this.prisma.reservation.findMany({
        where: { propertyId, status: { in: [ReservationStatus.CONFIRMED, ReservationStatus.COMPLETED] } },
      });

      const byChannel = new Map<string, number>();
      let totalVal = 0;
      for (const b of bookings) {
        const amt = Number(b.totalAmount);
        totalVal += amt;
        byChannel.set(b.channel, (byChannel.get(b.channel) ?? 0) + amt);
      }

      const sorted = Array.from(byChannel.entries()).sort((a, b) => b[1] - a[1]);
      const top = sorted[0];

      return {
        question,
        intent: 'REVENUE_AND_CHANNELS',
        dataType: 'CALCULATED_FACT',
        dateRange: `All active bookings as of ${todayStr}`,
        answer: top
          ? `Total confirmed & completed reservation value is LKR ${totalVal.toLocaleString()}. Top performing channel is ${top[0].replace('_', ' ')} at LKR ${top[1].toLocaleString()}.`
          : 'No confirmed revenue records found yet.',
        supportingData: {
          totalReservationValueLkr: totalVal,
          byChannel: sorted.map(([channel, valueLkr]) => ({ channel, valueLkr })),
        },
        recommendations: [
          'Encourage direct website bookings (/book) to preserve margin against OTA commission fees.',
        ],
        guardrailNotice,
      };
    }

    // 6. Pricing / Rate Recommendation Query
    if (/\b(price|prices|pricing|rate|rates|december)\b/i.test(q) && !/\boccupancy\b/i.test(q)) {
      const recs = await this.ratesService.getAiRateRecommendations(propertyId);
      return {
        question,
        intent: 'RATE_RECOMMENDATIONS',
        dataType: 'EXPLAINABLE_PREDICTION',
        dateRange: `30-day horizon from ${todayStr}`,
        answer: recs.recommendations
          .map(
            (r) =>
              `${r.categoryName}: current LKR ${r.currentBaseBbRate.toLocaleString()} → recommended LKR ${r.recommendedBaseBbRate.toLocaleString()} (${r.adjustmentPercent >= 0 ? '+' : ''}${r.adjustmentPercent}%, ${r.expectedRevParImpact})`,
          )
          .join(' | '),
        supportingData: { modelMode: recs.modelMode, recommendations: recs.recommendations },
        recommendations: [
          'Review recommendations in Rate Management (/rates) and submit approved revisions through the Approval Centre.',
        ],
        guardrailNotice,
      };
    }

    // 7. Default: Live Occupancy & Operational Snapshot
    const [totalRooms, activeToday] = await Promise.all([
      this.prisma.physicalRoom.count({ where: { propertyId, isActive: true } }),
      this.prisma.reservation.findMany({
        where: {
          propertyId,
          status: ReservationStatus.CONFIRMED,
          checkInDate: { lte: todayDate },
          checkOutDate: { gt: todayDate },
        },
        include: { rooms: true },
      }),
    ]);

    const occupiedCount = activeToday.reduce((s, r) => s + r.rooms.length, 0);
    const occPct = totalRooms > 0 ? Math.round((occupiedCount / totalRooms) * 1000) / 10 : 0;

    return {
      question,
      intent: 'OCCUPANCY_SUMMARY',
      dataType: 'CALCULATED_FACT',
      dateRange: todayStr,
      answer: `Today (${todayStr}), occupancy is ${occPct}% (${occupiedCount} of ${totalRooms} active physical rooms booked/in-house).`,
      supportingData: { totalRooms, bookedToday: occupiedCount, occupancyPct: occPct },
      recommendations: [
        'Ask about weekend availability, outstanding payments, channel revenue, maintenance rooms, food purchasing, or pricing recommendations.',
      ],
      guardrailNotice,
    };
  }

  /**
   * Multi-Property Consolidated Performance Report (Section 23).
   * Strictly scoped to properties the authenticated user has UserPropertyAccess for.
   */
  async getMultiPropertyConsolidation(session: AuthenticatedSession) {
    if (!session.permissions.has('dashboard:financial:view')) {
      throw new ForbiddenException('Consolidated multi-property financial reporting requires financial dashboard permission.');
    }

    const accesses = await this.prisma.userPropertyAccess.findMany({
      where: { userId: session.userId },
      include: { property: true },
    });

    const rows = await Promise.all(
      accesses.map(async (a) => {
        const pid = a.propertyId;
        const [roomsCount, reservations, payments, expenses] = await Promise.all([
          this.prisma.physicalRoom.count({ where: { propertyId: pid, isActive: true } }),
          this.prisma.reservation.findMany({
            where: { propertyId: pid, status: { in: [ReservationStatus.CONFIRMED, ReservationStatus.COMPLETED] } },
          }),
          this.prisma.paymentTransaction.findMany({ where: { propertyId: pid } }),
          this.prisma.expense.findMany({ where: { propertyId: pid, status: 'APPROVED' } }),
        ]);

        const reservationValue = reservations.reduce((s, r) => s + Number(r.totalAmount), 0);
        const earnedRevenue = reservations
          .filter(
            (r) =>
              r.status === ReservationStatus.COMPLETED ||
              r.operationalStatus === OperationalStayStatus.CHECKED_IN,
          )
          .reduce((s, r) => s + Number(r.totalAmount), 0);
        const cashCollected = payments.reduce((s, p) => s + Number(p.amount), 0);
        const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

        return {
          propertyId: pid,
          code: a.property.code,
          name: a.property.name,
          currency: a.property.currency,
          physicalRooms: roomsCount,
          bookingsCount: reservations.length,
          reservationValue,
          earnedRevenue,
          cashCollected,
          totalExpenses,
          operatingProfit: earnedRevenue - totalExpenses,
        };
      }),
    );

    const totals = rows.reduce(
      (acc, r) => ({
        physicalRooms: acc.physicalRooms + r.physicalRooms,
        bookingsCount: acc.bookingsCount + r.bookingsCount,
        reservationValue: acc.reservationValue + r.reservationValue,
        earnedRevenue: acc.earnedRevenue + r.earnedRevenue,
        cashCollected: acc.cashCollected + r.cashCollected,
        totalExpenses: acc.totalExpenses + r.totalExpenses,
        operatingProfit: acc.operatingProfit + r.operatingProfit,
      }),
      {
        physicalRooms: 0,
        bookingsCount: 0,
        reservationValue: 0,
        earnedRevenue: 0,
        cashCollected: 0,
        totalExpenses: 0,
        operatingProfit: 0,
      },
    );

    return { properties: rows, consolidatedTotals: totals };
  }
}
