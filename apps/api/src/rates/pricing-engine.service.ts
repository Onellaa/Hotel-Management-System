import { BadRequestException, Injectable } from '@nestjs/common';
import { BookingChannel, MealPlanCode, RateVersionStatus } from '@prisma/client';
import { enumerateStayNights, LONG_STAY_REVIEW_NIGHTS } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';

export interface NightlyQuoteLine {
  stayDate: string;
  rateVersionId: string;
  baseRoomRate: number;
  channelAdjustment: number;
  extraAdultCharge: number;
  adultMealCharge: number;
  childMealCharge: number;
  totalNightRate: number;
  breakdownNotes: string;
}

export interface RoomQuoteResult {
  roomCategoryId: string;
  categoryName: string;
  nights: number;
  adults: number;
  childrenUnder6: number;
  children6To11: number;
  mealPlanCode: MealPlanCode;
  roomSubtotal: number;
  mealSubtotal: number;
  lineTotal: number;
  nightlyBreakdown: NightlyQuoteLine[];
  requiresManagementReview: boolean;
  reviewReasons: string[];
}

export interface OccupancySpec {
  name: string;
  baseOccupancyAdults: number;
  maxAdults: number;
  maxChildren: number;
  maxAdultsWithChildren: number | null;
  allowExtraAdult: boolean;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

@Injectable()
export class PricingEngineService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Validates room occupancy against category rules (Section 8).
   * Family Room: max 4 adults OR (max 3 adults + max 2 children).
   * Standard Room: max 2 adults (0 children).
   */
  validateOccupancy(
    spec: OccupancySpec,
    adults: number,
    childrenUnder6: number,
    children6To11: number,
  ): void {
    const totalChildren = childrenUnder6 + children6To11;
    if (adults < 1) {
      throw new BadRequestException('At least 1 adult is required per room.');
    }
    if (childrenUnder6 < 0 || children6To11 < 0) {
      throw new BadRequestException('Child counts cannot be negative.');
    }

    if (adults > spec.maxAdults) {
      throw new BadRequestException(
        `${spec.name} allows a maximum of ${spec.maxAdults} adults (requested ${adults}). Additional occupancy requires management approval.`,
      );
    }

    if (totalChildren > spec.maxChildren) {
      throw new BadRequestException(
        `${spec.name} allows a maximum of ${spec.maxChildren} children (requested ${totalChildren}).`,
      );
    }

    // Combined cap: e.g., Family Room allows 4 adults OR 3 adults + 2 children
    if (
      totalChildren > 0 &&
      spec.maxAdultsWithChildren !== null &&
      adults > spec.maxAdultsWithChildren
    ) {
      throw new BadRequestException(
        `${spec.name} allows at most ${spec.maxAdultsWithChildren} adults when accompanied by children (or up to ${spec.maxAdults} adults with no children).`,
      );
    }
  }

  /**
   * Pure single-night calculation (easy to unit test in isolation).
   */
  calculateSingleNight(params: {
    stayDate: string;
    rateVersionId: string;
    baseBbRate: number;
    weekendBbRate: number | null;
    extraAdultBbRate: number;
    adultBreakfastRate: number;
    adultLunchRate: number;
    adultDinnerRate: number;
    channelAdjustmentType?: string;
    channelAdjustmentValue?: number;
    baseOccupancyAdults: number;
    adults: number;
    childrenUnder6: number;
    children6To11: number;
    mealPlanCode: MealPlanCode;
  }): NightlyQuoteLine {
    const dateObj = new Date(`${params.stayDate}T00:00:00.000Z`);
    const dayOfWeek = dateObj.getUTCDay(); // 5 = Fri, 6 = Sat
    const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;

    const baseRoomRate =
      isWeekend && params.weekendBbRate !== null
        ? params.weekendBbRate
        : params.baseBbRate;

    let channelAdjustment = 0;
    if (params.channelAdjustmentType && params.channelAdjustmentValue) {
      if (params.channelAdjustmentType === 'PERCENT') {
        channelAdjustment = round2(baseRoomRate * (params.channelAdjustmentValue / 100));
      } else {
        channelAdjustment = round2(params.channelAdjustmentValue);
      }
    }

    const effectiveBaseRoom = round2(baseRoomRate + channelAdjustment);
    if (effectiveBaseRoom < 0) {
      throw new BadRequestException('Calculated selling rate cannot be negative.');
    }

    const extraAdults = Math.max(0, params.adults - params.baseOccupancyAdults);
    // Extra adult BB rate ALREADY includes breakfast — never double-charge breakfast!
    const extraAdultCharge = round2(extraAdults * params.extraAdultBbRate);

    let adultMealCharge = 0;
    let childMealCharge = 0;

    // Children under 6 are free; children 6–11 pay 50% of applicable adult meal rates.
    const childHalfBreakfast = round2(params.adultBreakfastRate * 0.5);
    const childHalfLunch = round2(params.adultLunchRate * 0.5);
    const childHalfDinner = round2(params.adultDinnerRate * 0.5);

    if (params.mealPlanCode === MealPlanCode.BB) {
      // Adults' breakfast is included in base BB (first 2 adults) + extraAdultBbRate (extra adults)
      adultMealCharge = 0;
      childMealCharge = round2(params.children6To11 * childHalfBreakfast);
    } else if (params.mealPlanCode === MealPlanCode.HB) {
      // Breakfast included for adults; charge dinner for all adults; 50% breakfast + dinner for children 6-11
      adultMealCharge = round2(params.adults * params.adultDinnerRate);
      childMealCharge = round2(
        params.children6To11 * (childHalfBreakfast + childHalfDinner),
      );
    } else if (params.mealPlanCode === MealPlanCode.FB) {
      // Breakfast included for adults; charge lunch + dinner for all adults; 50% all 3 meals for children 6-11
      adultMealCharge = round2(
        params.adults * (params.adultLunchRate + params.adultDinnerRate),
      );
      childMealCharge = round2(
        params.children6To11 * (childHalfBreakfast + childHalfLunch + childHalfDinner),
      );
    } else {
      // RO (Room Only)
      adultMealCharge = 0;
      childMealCharge = 0;
    }

    const totalNightRate = round2(
      effectiveBaseRoom + extraAdultCharge + adultMealCharge + childMealCharge,
    );

    if (totalNightRate < 0) {
      throw new BadRequestException('Calculated nightly total cannot be negative.');
    }

    const noteParts = [
      `${isWeekend && params.weekendBbRate !== null ? 'Weekend' : 'Base'} BB: ${baseRoomRate}`,
    ];
    if (channelAdjustment !== 0) noteParts.push(`Channel adj: ${channelAdjustment}`);
    if (extraAdults > 0) noteParts.push(`${extraAdults} extra adult(s) BB: ${extraAdultCharge}`);
    if (adultMealCharge > 0) noteParts.push(`Adult meals (${params.mealPlanCode}): ${adultMealCharge}`);
    if (childMealCharge > 0) noteParts.push(`Child 6-11 meals (50%): ${childMealCharge}`);
    if (params.childrenUnder6 > 0) noteParts.push(`${params.childrenUnder6} child(<6): Free`);

    return {
      stayDate: params.stayDate,
      rateVersionId: params.rateVersionId,
      baseRoomRate: round2(baseRoomRate),
      channelAdjustment,
      extraAdultCharge,
      adultMealCharge,
      childMealCharge,
      totalNightRate,
      breakdownNotes: noteParts.join(' | '),
    };
  }

  /**
   * Computes a full multi-night, cross-month, cross-year quotation for a room category.
   */
  async quoteRoomStay(params: {
    propertyId: string;
    roomCategoryId: string;
    checkInIso: string;
    checkOutIso: string;
    adults: number;
    childrenUnder6: number;
    children6To11: number;
    mealPlanCode: MealPlanCode;
    channel: BookingChannel;
  }): Promise<RoomQuoteResult> {
    const nightsList = enumerateStayNights(params.checkInIso, params.checkOutIso);
    if (nightsList.length === 0) {
      throw new BadRequestException('Check-out date must be after check-in date.');
    }

    const category = await this.prisma.roomCategory.findFirst({
      where: { id: params.roomCategoryId, propertyId: params.propertyId },
    });
    if (!category) {
      throw new BadRequestException('Room category not found for this property.');
    }

    this.validateOccupancy(
      {
        name: category.name,
        baseOccupancyAdults: category.baseOccupancyAdults,
        maxAdults: category.maxAdults,
        maxChildren: category.maxChildren,
        maxAdultsWithChildren: category.maxAdultsWithChildren,
        allowExtraAdult: category.allowExtraAdult,
      },
      params.adults,
      params.childrenUnder6,
      params.children6To11,
    );

    const ratePlan = await this.prisma.ratePlan.findFirst({
      where: {
        propertyId: params.propertyId,
        roomCategoryId: category.id,
        isActive: true,
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      include: {
        versions: {
          where: { status: RateVersionStatus.PUBLISHED },
          include: { channelRates: true },
          orderBy: [{ versionNumber: 'desc' }, { publishedAt: 'desc' }],
        },
      },
    });

    if (!ratePlan || ratePlan.versions.length === 0) {
      throw new BadRequestException(
        `No published rate chart found for ${category.name}. Please approve and publish a rate chart first.`,
      );
    }

    const reviewReasons: string[] = [];
    if (nightsList.length > LONG_STAY_REVIEW_NIGHTS) {
      reviewReasons.push(
        `Stay duration (${nightsList.length} nights) exceeds ${LONG_STAY_REVIEW_NIGHTS} nights and requires management review.`,
      );
    }

    const nightlyBreakdown: NightlyQuoteLine[] = [];
    const unsupportedYears = new Set<number>();

    for (const dateStr of nightsList) {
      const year = Number(dateStr.slice(0, 4));
      const month = Number(dateStr.slice(5, 7));

      // Prefer exact (year, month) override, then (year, null) annual rate, else fallback to latest published version + flag
      let matched =
        ratePlan.versions.find((v) => v.year === year && v.month === month) ||
        ratePlan.versions.find((v) => v.year === year && v.month === null);

      if (!matched) {
        unsupportedYears.add(year);
        matched = ratePlan.versions[0];
      }

      const channelRate = matched.channelRates.find(
        (cr) => cr.channel === params.channel,
      );

      const line = this.calculateSingleNight({
        stayDate: dateStr,
        rateVersionId: matched.id,
        baseBbRate: Number(matched.baseBbRate),
        weekendBbRate: matched.weekendBbRate !== null ? Number(matched.weekendBbRate) : null,
        extraAdultBbRate: Number(matched.extraAdultBbRate),
        adultBreakfastRate: Number(matched.adultBreakfastRate),
        adultLunchRate: Number(matched.adultLunchRate),
        adultDinnerRate: Number(matched.adultDinnerRate),
        channelAdjustmentType: channelRate?.adjustmentType,
        channelAdjustmentValue: channelRate ? Number(channelRate.adjustmentValue) : 0,
        baseOccupancyAdults: category.baseOccupancyAdults,
        adults: params.adults,
        childrenUnder6: params.childrenUnder6,
        children6To11: params.children6To11,
        mealPlanCode: params.mealPlanCode,
      });

      nightlyBreakdown.push(line);
    }

    if (unsupportedYears.size > 0) {
      reviewReasons.push(
        `No published rate chart for year(s): ${Array.from(unsupportedYears).join(', ')}. Using latest published chart pending management review.`,
      );
    }

    const roomSubtotal = round2(
      nightlyBreakdown.reduce(
        (sum, n) => sum + n.baseRoomRate + n.channelAdjustment + n.extraAdultCharge,
        0,
      ),
    );
    const mealSubtotal = round2(
      nightlyBreakdown.reduce(
        (sum, n) => sum + n.adultMealCharge + n.childMealCharge,
        0,
      ),
    );
    const lineTotal = round2(roomSubtotal + mealSubtotal);

    return {
      roomCategoryId: category.id,
      categoryName: category.name,
      nights: nightsList.length,
      adults: params.adults,
      childrenUnder6: params.childrenUnder6,
      children6To11: params.children6To11,
      mealPlanCode: params.mealPlanCode,
      roomSubtotal,
      mealSubtotal,
      lineTotal,
      nightlyBreakdown,
      requiresManagementReview: reviewReasons.length > 0,
      reviewReasons,
    };
  }
}
