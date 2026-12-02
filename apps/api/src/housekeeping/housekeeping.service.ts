import { Injectable, NotFoundException } from '@nestjs/common';
import { RoomHousekeepingStatus, TaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class HousekeepingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getBoard(propertyId: string) {
    const [rooms, tasks, maintenance] = await Promise.all([
      this.prisma.physicalRoom.findMany({
        where: { propertyId, isActive: true },
        include: { roomCategory: { select: { name: true, code: true } } },
        orderBy: { roomNumber: 'asc' },
      }),
      this.prisma.housekeepingTask.findMany({
        where: { propertyId },
        include: {
          physicalRoom: { include: { roomCategory: { select: { name: true } } } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        take: 100,
      }),
      this.prisma.maintenanceRequest.findMany({
        where: { propertyId },
        include: { physicalRoom: { select: { roomNumber: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return { rooms, tasks, maintenance };
  }

  async createTask(
    session: AuthenticatedSession,
    data: {
      physicalRoomId: string;
      taskType?: string;
      priority?: string;
      notes?: string;
    },
  ) {
    const room = await this.prisma.physicalRoom.findFirst({
      where: { id: data.physicalRoomId, propertyId: session.propertyId },
    });
    if (!room) throw new NotFoundException('Physical room not found.');

    return this.prisma.housekeepingTask.create({
      data: {
        propertyId: session.propertyId,
        physicalRoomId: room.id,
        taskType: data.taskType || 'DAILY_CLEAN',
        priority: data.priority || 'NORMAL',
        status: TaskStatus.PENDING,
        scheduledFor: new Date(),
        notes: data.notes?.trim(),
      },
      include: { physicalRoom: true },
    });
  }

  async updateTaskStatus(
    session: AuthenticatedSession,
    taskId: string,
    status: TaskStatus,
    notes?: string,
  ) {
    const task = await this.prisma.housekeepingTask.findFirst({
      where: { id: taskId, propertyId: session.propertyId },
      include: { physicalRoom: true },
    });
    if (!task) throw new NotFoundException('Housekeeping task not found.');

    let nextRoomStatus: RoomHousekeepingStatus | undefined;
    if (status === TaskStatus.IN_PROGRESS) {
      nextRoomStatus = RoomHousekeepingStatus.CLEANING_IN_PROGRESS;
    } else if (status === TaskStatus.COMPLETED) {
      nextRoomStatus = RoomHousekeepingStatus.CLEAN;
    } else if (status === TaskStatus.VERIFIED) {
      nextRoomStatus = RoomHousekeepingStatus.READY_FOR_CHECKIN;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const t = await tx.housekeepingTask.update({
        where: { id: task.id },
        data: {
          status,
          startedAt: status === TaskStatus.IN_PROGRESS ? new Date() : task.startedAt,
          completedAt:
            status === TaskStatus.COMPLETED || status === TaskStatus.VERIFIED
              ? new Date()
              : task.completedAt,
          notes: notes ? `${task.notes ? `${task.notes} | ` : ''}${notes}` : task.notes,
        },
        include: { physicalRoom: true },
      });

      if (nextRoomStatus) {
        await tx.physicalRoom.update({
          where: { id: task.physicalRoomId },
          data: { housekeepingStatus: nextRoomStatus },
        });
      }

      if (nextRoomStatus === RoomHousekeepingStatus.READY_FOR_CHECKIN) {
        await tx.notification.create({
          data: {
            propertyId: session.propertyId,
            type: 'ROOM_READY',
            title: `Room ${task.physicalRoom.roomNumber} Ready for Check-In`,
            message: `Housekeeping inspection verified Room ${task.physicalRoom.roomNumber} as Ready for Check-In.`,
            linkUrl: '/front-office',
          },
        });
      }

      return t;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'HOUSEKEEPING_TASK_UPDATED',
      entityType: 'HousekeepingTask',
      entityId: task.id,
      summary: `Room ${task.physicalRoom.roomNumber} task marked ${status}.`,
    });

    return updated;
  }

  async updateRoomStatus(
    session: AuthenticatedSession,
    roomId: string,
    housekeepingStatus: RoomHousekeepingStatus,
  ) {
    const room = await this.prisma.physicalRoom.findFirst({
      where: { id: roomId, propertyId: session.propertyId },
    });
    if (!room) throw new NotFoundException('Physical room not found.');

    const updated = await this.prisma.physicalRoom.update({
      where: { id: room.id },
      data: { housekeepingStatus },
    });

    if (housekeepingStatus === RoomHousekeepingStatus.READY_FOR_CHECKIN) {
      await this.prisma.notification.create({
        data: {
          propertyId: session.propertyId,
          type: 'ROOM_READY',
          title: `Room ${room.roomNumber} Ready`,
          message: `Room ${room.roomNumber} is now Ready for Check-In.`,
          linkUrl: '/front-office',
        },
      });
    }

    return updated;
  }

  async createMaintenanceRequest(
    session: AuthenticatedSession,
    data: {
      physicalRoomId?: string;
      title: string;
      description: string;
      priority?: string;
    },
  ) {
    const req = await this.prisma.maintenanceRequest.create({
      data: {
        propertyId: session.propertyId,
        physicalRoomId: data.physicalRoomId || null,
        title: data.title.trim(),
        description: data.description.trim(),
        priority: data.priority || 'MEDIUM',
        status: TaskStatus.PENDING,
        reportedById: session.userId,
      },
      include: { physicalRoom: true },
    });

    await this.prisma.notification.create({
      data: {
        propertyId: session.propertyId,
        type: 'MAINTENANCE_ISSUE',
        title: `Maintenance Issue: ${req.title}`,
        message: `${req.physicalRoom ? `Room ${req.physicalRoom.roomNumber}: ` : ''}${req.description}`,
        linkUrl: '/housekeeping',
      },
    });

    return req;
  }

  async updateMaintenanceStatus(
    session: AuthenticatedSession,
    id: string,
    status: TaskStatus,
  ) {
    const req = await this.prisma.maintenanceRequest.findFirst({
      where: { id, propertyId: session.propertyId },
    });
    if (!req) throw new NotFoundException('Maintenance request not found.');

    return this.prisma.maintenanceRequest.update({
      where: { id: req.id },
      data: {
        status,
        resolvedAt: status === TaskStatus.COMPLETED ? new Date() : null,
      },
    });
  }
}
