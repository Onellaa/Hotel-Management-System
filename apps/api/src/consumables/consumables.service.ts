import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MealPlanCode, ReservationStatus } from '@prisma/client';
import { toColomboDateString } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class ConsumablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getInventoryOverview(propertyId: string) {
    const items = await this.prisma.inventoryItem.findMany({
      where: { propertyId },
      include: {
        transactions: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    const now = new Date();
    const sevenDaysAhead = new Date(now.getTime() + 7 * 86400000);

    const enriched = items.map((item) => {
      const current = Number(item.currentStock);
      const min = Number(item.minThreshold);
      const isLowStock = current <= min;
      const isExpiringSoon = Boolean(item.expiryDate && item.expiryDate <= sevenDaysAhead);
      const stockValue = Math.round(current * Number(item.unitCost) * 100) / 100;
      const suggestedReorderQty = isLowStock ? Math.max(1, Math.ceil(min * 2 - current)) : 0;

      return {
        ...item,
        isLowStock,
        isExpiringSoon,
        stockValue,
        suggestedReorderQty,
      };
    });

    const totalInventoryValue = enriched.reduce((s, i) => s + i.stockValue, 0);
    const lowStockCount = enriched.filter((i) => i.isLowStock).length;
    const expiringSoonCount = enriched.filter((i) => i.isExpiringSoon).length;

    return {
      items: enriched,
      summary: {
        totalItems: enriched.length,
        totalInventoryValue,
        lowStockCount,
        expiringSoonCount,
      },
    };
  }

  async createItem(
    session: AuthenticatedSession,
    data: {
      name: string;
      category: string;
      unit: string;
      currentStock: number;
      minThreshold: number;
      unitCost: number;
      expiryDate?: string;
    },
  ) {
    return this.prisma.inventoryItem.create({
      data: {
        propertyId: session.propertyId,
        name: data.name.trim(),
        category: data.category,
        unit: data.unit.trim(),
        currentStock: data.currentStock,
        minThreshold: data.minThreshold,
        unitCost: data.unitCost,
        expiryDate: data.expiryDate ? new Date(`${data.expiryDate}T00:00:00.000Z`) : null,
      },
    });
  }

  async recordStockMovement(
    session: AuthenticatedSession,
    itemId: string,
    data: { type: 'RECEIVE' | 'CONSUME' | 'ADJUST' | 'WASTE'; quantity: number; notes?: string },
  ) {
    if (data.quantity <= 0) throw new BadRequestException('Quantity must be greater than zero.');

    const item = await this.prisma.inventoryItem.findFirst({
      where: { id: itemId, propertyId: session.propertyId },
    });
    if (!item) throw new NotFoundException('Inventory item not found.');

    const current = Number(item.currentStock);
    let nextStock = current;
    if (data.type === 'RECEIVE') {
      nextStock = current + data.quantity;
    } else if (data.type === 'CONSUME' || data.type === 'WASTE') {
      nextStock = Math.max(0, current - data.quantity);
    } else {
      nextStock = data.quantity; // ADJUST sets absolute stock
    }

    const [txn, updated] = await this.prisma.$transaction([
      this.prisma.stockTransaction.create({
        data: {
          propertyId: session.propertyId,
          inventoryItemId: item.id,
          type: data.type,
          quantity: data.quantity,
          notes: data.notes?.trim(),
        },
      }),
      this.prisma.inventoryItem.update({
        where: { id: item.id },
        data: { currentStock: nextStock },
      }),
    ]);

    if (nextStock <= Number(item.minThreshold)) {
      await this.prisma.notification.create({
        data: {
          propertyId: session.propertyId,
          type: 'LOW_INVENTORY',
          title: `Low Stock Alert: ${item.name}`,
          message: `${item.name} is at ${nextStock} ${item.unit} (threshold: ${item.minThreshold} ${item.unit}).`,
          linkUrl: '/consumables',
        },
      });
    }

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: `STOCK_${data.type}`,
      entityType: 'InventoryItem',
      entityId: item.id,
      summary: `${data.type} ${data.quantity} ${item.unit} of ${item.name} (new stock: ${nextStock}).`,
    });

    return { transaction: txn, item: updated };
  }

  /**
   * 7-Day Meal Demand Forecast derived directly from Confirmed Reservations (Section 16).
   */
  async getMealDemandForecast(propertyId: string, days = 7) {
    const todayStr = toColomboDateString(new Date());
    const start = new Date(`${todayStr}T00:00:00.000Z`);
    const end = new Date(start.getTime() + days * 86400000);

    const confirmed = await this.prisma.reservation.findMany({
      where: {
        propertyId,
        status: ReservationStatus.CONFIRMED,
        checkInDate: { lt: end },
        checkOutDate: { gt: start },
      },
    });

    const dailyForecast: Array<{
      date: string;
      breakfastCovers: number;
      lunchCovers: number;
      dinnerCovers: number;
    }> = [];

    let totalBreakfast = 0;
    let totalLunch = 0;
    let totalDinner = 0;

    for (let i = 0; i < days; i++) {
      const d = new Date(start.getTime() + i * 86400000);
      const dateStr = d.toISOString().slice(0, 10);
      let b = 0;
      let l = 0;
      let dn = 0;

      for (const r of confirmed) {
        if (r.checkInDate <= d && r.checkOutDate > d) {
          const covers = r.adults + r.children6To11 * 0.5;
          if (r.mealPlanCode === MealPlanCode.BB || r.mealPlanCode === MealPlanCode.HB || r.mealPlanCode === MealPlanCode.FB) {
            b += covers;
          }
          if (r.mealPlanCode === MealPlanCode.FB) l += covers;
          if (r.mealPlanCode === MealPlanCode.HB || r.mealPlanCode === MealPlanCode.FB) dn += covers;
        }
      }

      totalBreakfast += b;
      totalLunch += l;
      totalDinner += dn;
      dailyForecast.push({
        date: dateStr,
        breakfastCovers: Math.ceil(b),
        lunchCovers: Math.ceil(l),
        dinnerCovers: Math.ceil(dn),
      });
    }

    return {
      horizonDays: days,
      totals: {
        breakfastCovers: Math.ceil(totalBreakfast),
        lunchCovers: Math.ceil(totalLunch),
        dinnerCovers: Math.ceil(totalDinner),
      },
      dailyForecast,
    };
  }
}
