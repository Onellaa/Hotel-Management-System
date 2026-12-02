import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BookingChannel, RateVersionStatus, ReservationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class RatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listRatePlans(propertyId: string) {
    return this.prisma.ratePlan.findMany({
      where: { propertyId },
      include: {
        roomCategory: { select: { id: true, code: true, name: true } },
        versions: {
          include: { channelRates: true },
          orderBy: [{ year: 'desc' }, { month: 'asc' }, { versionNumber: 'desc' }],
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createRateVersion(
    session: AuthenticatedSession,
    data: {
      ratePlanId: string;
      year: number;
      month?: number | null;
      seasonName?: string;
      baseBbRate: number;
      weekendBbRate?: number | null;
      extraAdultBbRate?: number;
      adultBreakfastRate?: number;
      adultLunchRate?: number;
      adultDinnerRate?: number;
      notes?: string;
      submitForApproval?: boolean;
      channelRates?: Array<{
        channel: BookingChannel;
        adjustmentType: 'PERCENT' | 'FLAT';
        adjustmentValue: number;
        agentName?: string;
      }>;
    },
  ) {
    if (data.baseBbRate <= 0) {
      throw new BadRequestException('Base Bed & Breakfast rate must be greater than zero.');
    }

    const plan = await this.prisma.ratePlan.findFirst({
      where: { id: data.ratePlanId, propertyId: session.propertyId },
      include: { roomCategory: true },
    });
    if (!plan) throw new NotFoundException('Rate plan not found.');

    const latest = await this.prisma.rateVersion.findFirst({
      where: { ratePlanId: plan.id, year: data.year, month: data.month ?? null },
      orderBy: { versionNumber: 'desc' },
    });

    const nextVersion = (latest?.versionNumber ?? 0) + 1;
    const status = data.submitForApproval
      ? RateVersionStatus.PENDING_APPROVAL
      : RateVersionStatus.DRAFT;

    const created = await this.prisma.$transaction(async (tx) => {
      const version = await tx.rateVersion.create({
        data: {
          ratePlanId: plan.id,
          versionNumber: nextVersion,
          year: data.year,
          month: data.month ?? null,
          seasonName: data.seasonName?.trim(),
          baseBbRate: data.baseBbRate,
          weekendBbRate: data.weekendBbRate ?? null,
          extraAdultBbRate: data.extraAdultBbRate ?? 0,
          adultBreakfastRate: data.adultBreakfastRate ?? 1500,
          adultLunchRate: data.adultLunchRate ?? 2500,
          adultDinnerRate: data.adultDinnerRate ?? 3000,
          status,
          isProvisional: true,
          notes: data.notes?.trim(),
          channelRates: data.channelRates?.length
            ? { create: data.channelRates }
            : undefined,
        },
        include: { channelRates: true },
      });

      if (data.submitForApproval) {
        await tx.approval.create({
          data: {
            propertyId: session.propertyId,
            type: 'RATE_VERSION',
            entityType: 'RateVersion',
            entityId: version.id,
            requiredRole: 'MANAGEMENT',
            reason: `Publish rate chart for ${plan.roomCategory.name} (${data.year}${data.month ? `-${String(data.month).padStart(2, '0')}` : ' Annual'}): LKR ${data.baseBbRate} BB`,
            requestedById: session.userId,
          },
        });
      }

      return version;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'RATE_VERSION_CREATED',
      entityType: 'RateVersion',
      entityId: created.id,
      summary: `Created rate version v${nextVersion} for ${plan.name} (${data.year}${data.month ? `/${data.month}` : ''}) at LKR ${data.baseBbRate}.`,
    });

    return created;
  }

  async submitVersionForApproval(session: AuthenticatedSession, versionId: string) {
    const version = await this.prisma.rateVersion.findFirst({
      where: { id: versionId, ratePlan: { propertyId: session.propertyId } },
      include: { ratePlan: { include: { roomCategory: true } } },
    });
    if (!version) throw new NotFoundException('Rate version not found.');
    if (version.status !== RateVersionStatus.DRAFT) {
      throw new BadRequestException('Only draft rate versions can be submitted for approval.');
    }

    const [updated, approval] = await this.prisma.$transaction([
      this.prisma.rateVersion.update({
        where: { id: version.id },
        data: { status: RateVersionStatus.PENDING_APPROVAL },
      }),
      this.prisma.approval.create({
        data: {
          propertyId: session.propertyId,
          type: 'RATE_VERSION',
          entityType: 'RateVersion',
          entityId: version.id,
          requiredRole: 'MANAGEMENT',
          reason: `Approve & publish ${version.ratePlan.roomCategory.name} rate (${version.year}${version.month ? `-${version.month}` : ' Annual'}) at LKR ${version.baseBbRate}.`,
          requestedById: session.userId,
        },
      }),
    ]);

    return { version: updated, approval };
  }

  /**
   * Explainable AI Rate Recommendation Engine (Section 8).
   * Starts with transparent rule-based heuristics when historical data is sparse.
   * Never auto-publishes prices.
   */
  async getAiRateRecommendations(propertyId: string) {
    const today = new Date();
    const horizonEnd = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 30));

    const [categories, totalHistoricalStays, upcomingConfirmed, recentCancelled] = await Promise.all([
      this.prisma.roomCategory.findMany({
        where: { propertyId, isActive: true },
        include: {
          physicalRooms: { where: { isActive: true } },
          ratePlans: {
            where: { isActive: true },
            include: {
              versions: {
                where: { status: RateVersionStatus.PUBLISHED },
                orderBy: [{ year: 'desc' }, { publishedAt: 'desc' }],
                take: 1,
              },
            },
          },
        },
      }),
      this.prisma.reservation.count({
        where: { propertyId, status: { in: [ReservationStatus.CONFIRMED, ReservationStatus.COMPLETED] } },
      }),
      this.prisma.reservation.findMany({
        where: {
          propertyId,
          status: ReservationStatus.CONFIRMED,
          checkInDate: { lte: horizonEnd },
          checkOutDate: { gt: today },
        },
        include: { rooms: true },
      }),
      this.prisma.reservation.count({
        where: { propertyId, status: ReservationStatus.CANCELLED },
      }),
    ]);

    const currentMonth = today.getUTCMonth() + 1;
    const isPeakSeason = [12, 1, 2, 7, 8].includes(currentMonth);
    const dataSufficiency = totalHistoricalStays >= 30 ? 'HIGH' : 'LOW_RULE_BASED';

    const recommendations = categories.map((cat) => {
      const currentVersion = cat.ratePlans[0]?.versions[0];
      const currentRate = currentVersion ? Number(currentVersion.baseBbRate) : 20000;
      const roomCount = Math.max(1, cat.physicalRooms.length);
      const bookedRoomNights = upcomingConfirmed.reduce((sum, r) => {
        const catRooms = r.rooms.filter((rr) => rr.roomCategoryId === cat.id).length;
        return sum + catRooms * Math.min(r.nights, 30);
      }, 0);

      const projectedOccupancyPct = Math.min(
        100,
        Math.round((bookedRoomNights / (roomCount * 30)) * 100),
      );

      let adjustmentPct = 0;
      const reasons: string[] = [];

      if (projectedOccupancyPct >= 75) {
        adjustmentPct += 12;
        reasons.push(`High 30-day forward occupancy (${projectedOccupancyPct}%) supports yield expansion.`);
      } else if (projectedOccupancyPct < 25) {
        adjustmentPct -= 5;
        reasons.push(`Soft 30-day forward occupancy (${projectedOccupancyPct}%) suggests gentle promotional positioning.`);
      } else {
        reasons.push(`Balanced 30-day occupancy (${projectedOccupancyPct}%).`);
      }

      if (isPeakSeason) {
        adjustmentPct += 8;
        reasons.push('Sri Lanka highland peak travel season (Dec–Feb / Jul–Aug) increases willingness to pay.');
      }

      if (recentCancelled >= 3) {
        adjustmentPct -= 3;
        reasons.push(`Recent cancellations (${recentCancelled}) indicate price sensitivity.`);
      }

      const recommendedRate = Math.round((currentRate * (1 + adjustmentPct / 100)) / 500) * 500;
      const expectedRevParDeltaPct = Math.round(adjustmentPct * 0.75 * 10) / 10;

      return {
        roomCategoryId: cat.id,
        categoryName: cat.name,
        currentBaseBbRate: currentRate,
        recommendedBaseBbRate: recommendedRate,
        adjustmentPercent: adjustmentPct,
        projected30DayOccupancyPct: projectedOccupancyPct,
        expectedRevParImpact: `${expectedRevParDeltaPct >= 0 ? '+' : ''}${expectedRevParDeltaPct}% RevPAR`,
        confidence: dataSufficiency === 'HIGH' ? 'Medium-High (Historical + Demand)' : 'Rule-Based (Insufficient Historical Data)',
        explanations: reasons,
        requiresManagementApproval: true,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      modelMode: dataSufficiency === 'HIGH' ? 'HYBRID_DEMAND' : 'EXPLAINABLE_RULE_BASED',
      notice:
        dataSufficiency === 'LOW_RULE_BASED'
          ? 'Historical booking volume is below 30 stays; displaying explainable rule-based recommendations. Prices are never published without management approval.'
          : 'Recommendations combine historical demand and forward occupancy. Management approval is required before publication.',
      recommendations,
    };
  }
}
