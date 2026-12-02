import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OperationalStayStatus,
  ReservationStatus,
  RoomHousekeepingStatus,
  TaskStatus,
} from '@prisma/client';
import { toColomboDateString } from '@mudandleaf/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';
import { ReservationsService } from '../reservations/reservations.service';

@Injectable()
export class FrontOfficeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservationsService: ReservationsService,
    private readonly audit: AuditService,
  ) {}

  async getOperationsBoard(propertyId: string) {
    const todayStr = toColomboDateString(new Date());
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const tomorrowDate = new Date(todayDate.getTime() + 86400000);

    const [reservations, physicalRooms] = await Promise.all([
      this.prisma.reservation.findMany({
        where: {
          propertyId,
          status: ReservationStatus.CONFIRMED,
        },
        include: {
          guest: true,
          rooms: {
            include: {
              roomCategory: { select: { id: true, name: true, code: true } },
              physicalRoom: { select: { id: true, roomNumber: true, housekeepingStatus: true } },
            },
          },
          folio: { select: { id: true, totalCharges: true, totalPaid: true, balanceDue: true, status: true } },
        },
        orderBy: { checkInDate: 'asc' },
      }),
      this.prisma.physicalRoom.findMany({
        where: { propertyId, isActive: true },
        include: {
          roomCategory: { select: { id: true, name: true, code: true } },
        },
        orderBy: { roomNumber: 'asc' },
      }),
    ]);

    const todaysArrivals = reservations.filter(
      (r) =>
        r.operationalStatus === OperationalStayStatus.PRE_ARRIVAL &&
        r.checkInDate < tomorrowDate,
    );

    const inHouse = reservations.filter(
      (r) => r.operationalStatus === OperationalStayStatus.CHECKED_IN,
    );

    const todaysDepartures = inHouse.filter(
      (r) => r.checkOutDate >= todayDate && r.checkOutDate < tomorrowDate,
    );

    const occupiedRoomIds = new Set(
      inHouse.flatMap((r) => r.rooms.map((rm) => rm.physicalRoomId).filter(Boolean)),
    );

    const roomReadiness = physicalRooms.map((rm) => ({
      ...rm,
      isOccupied: occupiedRoomIds.has(rm.id),
    }));

    return {
      businessDate: todayStr,
      todaysArrivals,
      todaysDepartures,
      inHouse,
      roomReadiness,
    };
  }

  async checkIn(
    session: AuthenticatedSession,
    reservationId: string,
    data: { physicalRoomId?: string; idType?: string; idNumber?: string; notes?: string },
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
      include: { rooms: true, guest: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');
    if (res.status !== ReservationStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed reservations can be checked in.');
    }

    let targetRoomId = data.physicalRoomId || res.rooms[0]?.physicalRoomId || undefined;
    if (targetRoomId) {
      const room = await this.prisma.physicalRoom.findFirst({
        where: { id: targetRoomId, propertyId: session.propertyId, isActive: true },
      });
      if (!room) throw new NotFoundException('Selected physical room not found.');
      if (room.housekeepingStatus === RoomHousekeepingStatus.UNDER_MAINTENANCE) {
        throw new ConflictException(`Room ${room.roomNumber} is currently under maintenance.`);
      }
      // Ensure room isn't already occupied by another checked-in guest
      const occupied = await this.prisma.reservationRoom.findFirst({
        where: {
          physicalRoomId: room.id,
          reservationId: { not: res.id },
          reservation: {
            propertyId: session.propertyId,
            status: ReservationStatus.CONFIRMED,
            operationalStatus: OperationalStayStatus.CHECKED_IN,
          },
        },
      });
      if (occupied) {
        throw new ConflictException(`Room ${room.roomNumber} is currently occupied by another guest.`);
      }
    }

    if (data.idType || data.idNumber) {
      await this.prisma.guest.update({
        where: { id: res.guestId },
        data: { idType: data.idType, idNumber: data.idNumber },
      });
    }

    return this.reservationsService.updateOperationalStatus(
      session,
      reservationId,
      OperationalStayStatus.CHECKED_IN,
      targetRoomId,
    );
  }

  async transferRoom(
    session: AuthenticatedSession,
    reservationId: string,
    newPhysicalRoomId: string,
    reason?: string,
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
      include: { rooms: { include: { physicalRoom: true } } },
    });
    if (!res) throw new NotFoundException('Reservation not found.');
    if (res.operationalStatus !== OperationalStayStatus.CHECKED_IN) {
      throw new BadRequestException('Room transfer is only allowed for checked-in guests.');
    }

    const targetRoom = await this.prisma.physicalRoom.findFirst({
      where: { id: newPhysicalRoomId, propertyId: session.propertyId, isActive: true },
    });
    if (!targetRoom) throw new NotFoundException('Target physical room not found.');
    if (targetRoom.housekeepingStatus === RoomHousekeepingStatus.UNDER_MAINTENANCE) {
      throw new ConflictException(`Room ${targetRoom.roomNumber} is under maintenance.`);
    }

    const oldRoomId = res.rooms[0]?.physicalRoomId;
    const oldRoomNumber = res.rooms[0]?.physicalRoom?.roomNumber || 'Unassigned';

    await this.prisma.$transaction(async (tx) => {
      if (res.rooms[0]) {
        await tx.reservationRoom.update({
          where: { id: res.rooms[0].id },
          data: { physicalRoomId: targetRoom.id },
        });
      }
      if (oldRoomId && oldRoomId !== targetRoom.id) {
        await tx.physicalRoom.update({
          where: { id: oldRoomId },
          data: { housekeepingStatus: RoomHousekeepingStatus.DIRTY },
        });
        await tx.housekeepingTask.create({
          data: {
            propertyId: session.propertyId,
            physicalRoomId: oldRoomId,
            taskType: 'ROOM_TRANSFER_CLEAN',
            priority: 'NORMAL',
            status: TaskStatus.PENDING,
            notes: `Guest transferred from ${oldRoomNumber} to ${targetRoom.roomNumber}. ${reason || ''}`.trim(),
          },
        });
      }
      await tx.reservationHistory.create({
        data: {
          reservationId: res.id,
          changedById: session.userId,
          changeType: 'ROOM_TRANSFER',
          previousData: { roomNumber: oldRoomNumber },
          newData: { roomNumber: targetRoom.roomNumber },
          notes: reason || 'Room transferred at Front Office',
        },
      });
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'FRONT_OFFICE_ROOM_TRANSFER',
      entityType: 'Reservation',
      entityId: res.id,
      summary: `Transferred ${res.reservationCode} from ${oldRoomNumber} to ${targetRoom.roomNumber}.`,
    });

    return { success: true, newRoomNumber: targetRoom.roomNumber };
  }

  async checkOut(
    session: AuthenticatedSession,
    reservationId: string,
    allowUnsettledBalance = false,
  ) {
    const res = await this.prisma.reservation.findFirst({
      where: { id: reservationId, propertyId: session.propertyId },
      include: { folio: true },
    });
    if (!res) throw new NotFoundException('Reservation not found.');

    const balanceDue = Number(res.folio?.balanceDue ?? 0);
    if (balanceDue > 0 && !allowUnsettledBalance) {
      throw new BadRequestException(
        `Guest folio has an outstanding balance of LKR ${balanceDue.toLocaleString()}. Settle payment or confirm checkout with balance override.`,
      );
    }

    return this.reservationsService.updateOperationalStatus(
      session,
      reservationId,
      OperationalStayStatus.CHECKED_OUT,
    );
  }

  async markNoShow(session: AuthenticatedSession, reservationId: string) {
    return this.reservationsService.updateOperationalStatus(
      session,
      reservationId,
      OperationalStayStatus.NO_SHOW,
    );
  }
}
