import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import {
  AuthenticatedSession,
  CurrentSession,
} from '../common/decorators/auth.decorators';

@ApiTags('Notifications & Search')
@Controller()
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('notifications')
  async listNotifications(@CurrentSession() session: AuthenticatedSession) {
    return this.prisma.notification.findMany({
      where: {
        propertyId: session.propertyId,
        OR: [{ userId: null }, { userId: session.userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  @Patch('notifications/:id/read')
  async markRead(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
  ) {
    await this.prisma.notification.updateMany({
      where: { id, propertyId: session.propertyId },
      data: { isRead: true },
    });
    return { success: true };
  }

  @Get('search')
  async globalSearch(
    @CurrentSession() session: AuthenticatedSession,
    @Query('q') q?: string,
  ) {
    const query = (q || '').trim();
    if (query.length < 2) {
      return { reservations: [], guests: [], rooms: [] };
    }

    const [reservations, guests, rooms] = await Promise.all([
      this.prisma.reservation.findMany({
        where: {
          propertyId: session.propertyId,
          OR: [
            { reservationCode: { contains: query, mode: 'insensitive' } },
            { guest: { firstName: { contains: query, mode: 'insensitive' } } },
            { guest: { lastName: { contains: query, mode: 'insensitive' } } },
          ],
        },
        include: { guest: { select: { firstName: true, lastName: true } } },
        take: 6,
      }),
      this.prisma.guest.findMany({
        where: {
          propertyId: session.propertyId,
          OR: [
            { firstName: { contains: query, mode: 'insensitive' } },
            { lastName: { contains: query, mode: 'insensitive' } },
            { email: { contains: query, mode: 'insensitive' } },
            { phone: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: 6,
      }),
      this.prisma.physicalRoom.findMany({
        where: {
          propertyId: session.propertyId,
          roomNumber: { contains: query, mode: 'insensitive' },
        },
        include: { roomCategory: { select: { name: true } } },
        take: 6,
      }),
    ]);

    return { reservations, guests, rooms };
  }
}
