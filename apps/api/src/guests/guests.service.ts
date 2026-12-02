import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class GuestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listGuests(
    propertyId: string,
    filters: { search?: string; vipOnly?: boolean },
  ) {
    const where: any = { propertyId };
    if (filters.vipOnly) where.isVip = true;
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { nationality: { contains: q, mode: 'insensitive' } },
      ];
    }

    const guests = await this.prisma.guest.findMany({
      where,
      include: {
        reservations: {
          select: { id: true, status: true, totalAmount: true, checkInDate: true },
        },
        feedbacks: { select: { id: true, type: true, rating: true, status: true } },
      },
      orderBy: [{ isVip: 'desc' }, { updatedAt: 'desc' }],
      take: 150,
    });

    // Duplicate email/phone detection across profiles
    const emailCounts = new Map<string, number>();
    const phoneCounts = new Map<string, number>();
    for (const g of guests) {
      if (g.email) emailCounts.set(g.email.toLowerCase(), (emailCounts.get(g.email.toLowerCase()) ?? 0) + 1);
      if (g.phone) phoneCounts.set(g.phone, (phoneCounts.get(g.phone) ?? 0) + 1);
    }

    return guests.map((g) => {
      const totalSpend = g.reservations
        .filter((r) => r.status === 'CONFIRMED' || r.status === 'COMPLETED')
        .reduce((s, r) => s + Number(r.totalAmount), 0);
      const hasDuplicate =
        (g.email && (emailCounts.get(g.email.toLowerCase()) ?? 0) > 1) ||
        (g.phone && (phoneCounts.get(g.phone) ?? 0) > 1);
      const avgRating =
        g.feedbacks.filter((f) => f.rating).length > 0
          ? Math.round(
              (g.feedbacks.reduce((s, f) => s + (f.rating || 0), 0) /
                g.feedbacks.filter((f) => f.rating).length) *
                10,
            ) / 10
          : null;

      return {
        ...g,
        reservationCount: g.reservations.length,
        totalSpend,
        isReturning: g.totalStays >= 2 || g.reservations.length >= 2,
        loyaltyTier: g.isVip ? 'VIP' : g.totalStays >= 3 ? 'GOLD' : g.totalStays >= 1 ? 'RETURNING' : 'NEW',
        hasDuplicate: Boolean(hasDuplicate),
        avgRating,
      };
    });
  }

  async getGuestDetail(propertyId: string, id: string) {
    const guest = await this.prisma.guest.findFirst({
      where: { id, propertyId },
      include: {
        reservations: {
          include: {
            rooms: { include: { roomCategory: { select: { name: true } } } },
            folio: { include: { payments: true } },
          },
          orderBy: { checkInDate: 'desc' },
        },
        feedbacks: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!guest) throw new NotFoundException('Guest profile not found.');
    return guest;
  }

  async createGuest(
    session: AuthenticatedSession,
    data: {
      firstName: string;
      lastName: string;
      email?: string;
      phone?: string;
      nationality?: string;
      idType?: string;
      idNumber?: string;
      dietaryNotes?: string;
      preferences?: string;
      isVip?: boolean;
      marketingConsent?: boolean;
    },
  ) {
    const created = await this.prisma.guest.create({
      data: {
        propertyId: session.propertyId,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email?.trim().toLowerCase(),
        phone: data.phone?.trim(),
        nationality: data.nationality?.trim(),
        idType: data.idType?.trim(),
        idNumber: data.idNumber?.trim(),
        dietaryNotes: data.dietaryNotes?.trim(),
        preferences: data.preferences?.trim(),
        isVip: Boolean(data.isVip),
        marketingConsent: Boolean(data.marketingConsent),
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'GUEST_CREATED',
      entityType: 'Guest',
      entityId: created.id,
      summary: `Created guest profile for ${created.firstName} ${created.lastName}.`,
    });

    return created;
  }

  async updateGuest(
    session: AuthenticatedSession,
    id: string,
    data: Partial<{
      firstName: string;
      lastName: string;
      email: string;
      phone: string;
      nationality: string;
      idType: string;
      idNumber: string;
      dietaryNotes: string;
      preferences: string;
      isVip: boolean;
      marketingConsent: boolean;
    }>,
  ) {
    const existing = await this.prisma.guest.findFirst({
      where: { id, propertyId: session.propertyId },
    });
    if (!existing) throw new NotFoundException('Guest profile not found.');

    const updated = await this.prisma.guest.update({
      where: { id },
      data: {
        ...data,
        email: data.email ? data.email.trim().toLowerCase() : undefined,
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'GUEST_UPDATED',
      entityType: 'Guest',
      entityId: id,
      summary: `Updated guest profile ${updated.firstName} ${updated.lastName}.`,
    });

    return updated;
  }

  async addFeedback(
    session: AuthenticatedSession,
    guestId: string,
    data: {
      reservationId?: string;
      type: 'FEEDBACK' | 'COMPLAINT' | 'COMPLIMENT';
      rating?: number;
      comment: string;
    },
  ) {
    const guest = await this.prisma.guest.findFirst({
      where: { id: guestId, propertyId: session.propertyId },
    });
    if (!guest) throw new NotFoundException('Guest profile not found.');

    const fb = await this.prisma.guestFeedback.create({
      data: {
        propertyId: session.propertyId,
        guestId: guest.id,
        reservationId: data.reservationId,
        type: data.type,
        rating: data.rating,
        comment: data.comment.trim(),
        status: data.type === 'COMPLAINT' ? 'OPEN' : 'RESOLVED',
      },
    });

    if (data.type === 'COMPLAINT') {
      await this.prisma.notification.create({
        data: {
          propertyId: session.propertyId,
          type: 'GUEST_COMPLAINT',
          title: `Guest Complaint — ${guest.firstName} ${guest.lastName}`,
          message: data.comment.trim().slice(0, 140),
          linkUrl: '/guests',
        },
      });
    }

    return fb;
  }

  async resolveFeedback(session: AuthenticatedSession, feedbackId: string) {
    const fb = await this.prisma.guestFeedback.findFirst({
      where: { id: feedbackId, propertyId: session.propertyId },
    });
    if (!fb) throw new NotFoundException('Feedback record not found.');
    return this.prisma.guestFeedback.update({
      where: { id: feedbackId },
      data: { status: 'RESOLVED' },
    });
  }
}
