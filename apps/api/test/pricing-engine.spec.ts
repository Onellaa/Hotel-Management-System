import { describe, it, expect } from 'vitest';
import { MealPlanCode } from '@prisma/client';
import { PricingEngineService, OccupancySpec } from '../src/rates/pricing-engine.service';
import { enumerateStayNights } from '@mudandleaf/shared';

const pricingEngine = new PricingEngineService({} as any);

const FAMILY_SPEC: OccupancySpec = {
  name: 'Family Room',
  baseOccupancyAdults: 2,
  maxAdults: 4,
  maxChildren: 2,
  maxAdultsWithChildren: 3,
  allowExtraAdult: true,
};

const STANDARD_SPEC: OccupancySpec = {
  name: 'Standard Room',
  baseOccupancyAdults: 2,
  maxAdults: 2,
  maxChildren: 0,
  maxAdultsWithChildren: 2,
  allowExtraAdult: false,
};

describe('PricingEngineService — Occupancy, Meals & Nightly Rates (Section 8 & 27)', () => {
  it('excludes checkout date from occupied stay nights', () => {
    const nights = enumerateStayNights('2026-11-30', '2026-12-02');
    expect(nights).toEqual(['2026-11-30', '2026-12-01']);
  });

  it('rejects invalid occupancy configurations', () => {
    // Standard Room max 2 adults, 0 children
    expect(() => pricingEngine.validateOccupancy(STANDARD_SPEC, 3, 0, 0)).toThrow();
    expect(() => pricingEngine.validateOccupancy(STANDARD_SPEC, 2, 1, 0)).toThrow();

    // Family Room max 4 adults OR 3 adults + 2 children
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 5, 0, 0)).toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 4, 1, 0)).toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 4, 0, 1)).toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 2, 1, 2)).toThrow();
  });

  it('accepts valid occupancy configurations', () => {
    expect(() => pricingEngine.validateOccupancy(STANDARD_SPEC, 2, 0, 0)).not.toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 4, 0, 0)).not.toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 3, 1, 1)).not.toThrow();
    expect(() => pricingEngine.validateOccupancy(FAMILY_SPEC, 3, 0, 2)).not.toThrow();
  });

  it('does NOT charge breakfast twice for additional adults in Family Room BB', () => {
    // 3 adults in Family Room BB: Base BB (25,000 for 2 adults) + 1 extra adult BB (5,000 incl. breakfast) = 30,000
    const line = pricingEngine.calculateSingleNight({
      stayDate: '2026-11-10', // Tuesday (weekday)
      rateVersionId: 'rv-1',
      baseBbRate: 25000,
      weekendBbRate: 27500,
      extraAdultBbRate: 5000,
      adultBreakfastRate: 1500,
      adultLunchRate: 2500,
      adultDinnerRate: 3000,
      baseOccupancyAdults: 2,
      adults: 3,
      childrenUnder6: 0,
      children6To11: 0,
      mealPlanCode: MealPlanCode.BB,
    });

    expect(line.baseRoomRate).toBe(25000);
    expect(line.extraAdultCharge).toBe(5000);
    expect(line.adultMealCharge).toBe(0); // Breakfast NOT charged twice!
    expect(line.childMealCharge).toBe(0);
    expect(line.totalNightRate).toBe(30000);
  });

  it('calculates child meal charges accurately (<6 free, 6-11 at 50% adult meal rate)', () => {
    // 2 adults + 1 child (<6, free) + 2 children (6-11, 50% of B+L+D) on Full Board (FB)
    // Adult FB extra meals (Lunch 2,500 + Dinner 3,000 = 5,500 * 2 adults = 11,000; Breakfast included in BB)
    // Child 6-11 FB meals: 50% * (1,500 + 2,500 + 3,000) = 3,500 per child * 2 = 7,000
    const line = pricingEngine.calculateSingleNight({
      stayDate: '2026-11-11', // Wednesday
      rateVersionId: 'rv-1',
      baseBbRate: 25000,
      weekendBbRate: 27500,
      extraAdultBbRate: 5000,
      adultBreakfastRate: 1500,
      adultLunchRate: 2500,
      adultDinnerRate: 3000,
      baseOccupancyAdults: 2,
      adults: 2,
      childrenUnder6: 1,
      children6To11: 2,
      mealPlanCode: MealPlanCode.FB,
    });

    expect(line.adultMealCharge).toBe(11000);
    expect(line.childMealCharge).toBe(7000);
    expect(line.totalNightRate).toBe(43000);
  });

  it('applies weekend rate and channel percentage adjustment accurately', () => {
    // Friday night (2026-11-13) with Booking.com +12%
    const line = pricingEngine.calculateSingleNight({
      stayDate: '2026-11-13',
      rateVersionId: 'rv-1',
      baseBbRate: 20000,
      weekendBbRate: 22000,
      extraAdultBbRate: 0,
      adultBreakfastRate: 1500,
      adultLunchRate: 2500,
      adultDinnerRate: 3000,
      channelAdjustmentType: 'PERCENT',
      channelAdjustmentValue: 12,
      baseOccupancyAdults: 2,
      adults: 2,
      childrenUnder6: 0,
      children6To11: 0,
      mealPlanCode: MealPlanCode.BB,
    });

    expect(line.baseRoomRate).toBe(22000);
    expect(line.channelAdjustment).toBe(2640);
    expect(line.totalNightRate).toBe(24640);
  });

  it('prevents negative selling rates', () => {
    expect(() =>
      pricingEngine.calculateSingleNight({
        stayDate: '2026-11-10',
        rateVersionId: 'rv-1',
        baseBbRate: 20000,
        weekendBbRate: null,
        extraAdultBbRate: 0,
        adultBreakfastRate: 1500,
        adultLunchRate: 2500,
        adultDinnerRate: 3000,
        channelAdjustmentType: 'FLAT',
        channelAdjustmentValue: -25000,
        baseOccupancyAdults: 2,
        adults: 2,
        childrenUnder6: 0,
        children6To11: 0,
        mealPlanCode: MealPlanCode.BB,
      }),
    ).toThrow(/negative/i);
  });
});
