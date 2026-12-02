import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalStatus, OutOfServiceStatus, RateVersionStatus, RoleCode } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';
import { hashPassword } from '../auth/password.util';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listUsers(session: AuthenticatedSession) {
    const accesses = await this.prisma.userPropertyAccess.findMany({
      where: { propertyId: session.propertyId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            isSuperAdmin: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        role: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return accesses.map((a) => ({
      ...a.user,
      roleCode: a.role.code,
      roleName: a.role.name,
    }));
  }

  async createUser(
    session: AuthenticatedSession,
    data: {
      email: string;
      fullName: string;
      phone?: string;
      password: string;
      roleCode: RoleCode;
    },
  ) {
    const email = data.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists.');
    }

    const role = await this.prisma.role.findUnique({
      where: { code: data.roleCode },
    });
    if (!role) throw new BadRequestException('Invalid role code.');

    if (data.roleCode === RoleCode.SUPER_ADMIN && !session.isSuperAdmin) {
      throw new ForbiddenException('Only a Super Administrator can create another Super Administrator.');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: data.fullName.trim(),
        phone: data.phone?.trim(),
        passwordHash: hashPassword(data.password),
        isSuperAdmin: data.roleCode === RoleCode.SUPER_ADMIN,
        propertyAccess: {
          create: {
            propertyId: session.propertyId,
            roleId: role.id,
            isDefault: true,
          },
        },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: user.id,
      summary: `Created user ${user.email} with role ${role.name}.`,
    });

    return { ...user, roleCode: role.code, roleName: role.name };
  }

  async toggleUserStatus(
    session: AuthenticatedSession,
    targetUserId: string,
    isActive: boolean,
  ) {
    if (targetUserId === session.userId && !isActive) {
      throw new BadRequestException('You cannot deactivate your own account.');
    }

    const access = await this.prisma.userPropertyAccess.findUnique({
      where: {
        userId_propertyId: { userId: targetUserId, propertyId: session.propertyId },
      },
    });
    if (!access) {
      throw new NotFoundException('User not found in this property.');
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { isActive },
      select: { id: true, email: true, fullName: true, isActive: true },
    });

    if (!isActive) {
      await this.prisma.session.deleteMany({ where: { userId: targetUserId } });
    }

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: targetUserId,
      summary: `${isActive ? 'Activated' : 'Deactivated'} user ${updated.email}.`,
    });

    return updated;
  }

  async listRoles() {
    return this.prisma.role.findMany({
      include: {
        permissions: {
          include: { permission: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async getPropertySettings(session: AuthenticatedSession) {
    const property = await this.prisma.property.findUniqueOrThrow({
      where: { id: session.propertyId },
      include: { policies: true },
    });
    return property;
  }

  async updatePropertyPolicy(
    session: AuthenticatedSession,
    payload: Record<string, unknown>,
  ) {
    const allowedFields = [
      'roomNumberingScheme',
      'taxRatePercent',
      'serviceChargePercent',
      'invoicePrefix',
      'depositPercentRequired',
      'depositDeadlineHours',
      'cancellationPolicyText',
      'refundPolicyText',
      'checkInTime',
      'checkOutTime',
      'earlyCheckInPolicy',
      'lateCheckOutPolicy',
      'noShowPolicy',
      'enabledPaymentMethods',
      'hostingBackupSchedule',
      'emailNotificationsEnabled',
      'policiesApproved',
    ];

    const data: Record<string, unknown> = {};
    for (const key of allowedFields) {
      if (payload[key] !== undefined) data[key] = payload[key];
    }

    if (data.policiesApproved === true) {
      if (!session.permissions.has('approvals:decide:management')) {
        throw new ForbiddenException('Management approval permission is required to approve hotel policies.');
      }
      data.approvedAt = new Date();
      data.approvedById = session.userId;
    }

    const updated = await this.prisma.propertyPolicy.upsert({
      where: { propertyId: session.propertyId },
      update: data as any,
      create: {
        propertyId: session.propertyId,
        ...(data as any),
      },
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'POLICY_UPDATED',
      entityType: 'PropertyPolicy',
      entityId: updated.id,
      summary: 'Updated configurable hotel management policies.',
      metadata: data,
    });

    return updated;
  }

  async listApprovals(session: AuthenticatedSession, status?: ApprovalStatus) {
    return this.prisma.approval.findMany({
      where: {
        propertyId: session.propertyId,
        ...(status ? { status } : {}),
      },
      include: {
        requestedBy: { select: { id: true, fullName: true, email: true } },
        decidedBy: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async decideApproval(
    session: AuthenticatedSession,
    approvalId: string,
    decision: 'APPROVED' | 'REJECTED',
    decisionNotes?: string,
  ) {
    const approval = await this.prisma.approval.findFirst({
      where: { id: approvalId, propertyId: session.propertyId },
    });
    if (!approval) throw new NotFoundException('Approval request not found.');
    if (approval.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException('This approval request has already been decided.');
    }

    // Enforce approval tier at backend
    if (
      approval.requiredRole === 'MANAGEMENT' &&
      !session.permissions.has('approvals:decide:management')
    ) {
      throw new ForbiddenException('This request requires Management approval.');
    }
    if (
      approval.requiredRole === 'HOTEL_MANAGER' &&
      !session.permissions.has('approvals:decide:manager') &&
      !session.permissions.has('approvals:decide:management')
    ) {
      throw new ForbiddenException('This request requires Hotel Manager or Management approval.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const dec = await tx.approval.update({
        where: { id: approval.id },
        data: {
          status: decision === 'APPROVED' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
          decisionNotes,
          decidedById: session.userId,
          decidedAt: new Date(),
        },
      });

      if (decision === 'APPROVED') {
        if (approval.type === 'RATE_VERSION') {
          await tx.rateVersion.update({
            where: { id: approval.entityId },
            data: {
              status: RateVersionStatus.PUBLISHED,
              isProvisional: false,
              publishedAt: new Date(),
            },
          });
        } else if (approval.type === 'OUT_OF_SERVICE_RESTORATION') {
          const block = await tx.outOfServiceBlock.update({
            where: { id: approval.entityId },
            data: {
              status: OutOfServiceStatus.RESTORED,
              restoredById: session.userId,
              restoredAt: new Date(),
            },
          });
          await tx.physicalRoom.update({
            where: { id: block.physicalRoomId },
            data: { housekeepingStatus: 'READY_FOR_CHECKIN' },
          });
        } else if (
          approval.type === 'DISCOUNT' ||
          approval.type === 'COMPLIMENTARY_STAY' ||
          approval.type === 'LONG_STAY_OR_YEAR_REVIEW'
        ) {
          await tx.reservation.update({
            where: { id: approval.entityId },
            data: { requiresManagementReview: false },
          });
        } else if (approval.type === 'REFUND') {
          const rf = await tx.refund.update({
            where: { id: approval.entityId },
            data: { status: 'PROCESSED', processedAt: new Date() },
            include: { paymentTransaction: { include: { folio: true } } },
          });
          const folio = rf.paymentTransaction.folio;
          const newRefunded = Number(folio.totalRefunded) + Number(rf.amount);
          const newBalance = Number(folio.totalCharges) - Number(folio.totalPaid) + newRefunded;
          await tx.guestFolio.update({
            where: { id: folio.id },
            data: {
              totalRefunded: newRefunded,
              balanceDue: newBalance,
              status: newBalance <= 0 ? 'SETTLED' : 'OPEN',
            },
          });
        } else if (approval.type === 'EXPENSE') {
          await tx.expense.update({
            where: { id: approval.entityId },
            data: { status: 'APPROVED' },
          });
        }
      } else if (decision === 'REJECTED') {
        if (approval.type === 'RATE_VERSION') {
          await tx.rateVersion.update({
            where: { id: approval.entityId },
            data: { status: RateVersionStatus.DRAFT },
          });
        } else if (approval.type === 'OUT_OF_SERVICE_RESTORATION') {
          await tx.outOfServiceBlock.update({
            where: { id: approval.entityId },
            data: { status: OutOfServiceStatus.ACTIVE },
          });
        } else if (approval.type === 'REFUND') {
          await tx.refund.update({
            where: { id: approval.entityId },
            data: { status: 'REJECTED' },
          });
        } else if (approval.type === 'EXPENSE') {
          await tx.expense.update({
            where: { id: approval.entityId },
            data: { status: 'REJECTED' },
          });
        }
      }

      return dec;
    });

    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: `APPROVAL_${decision}`,
      entityType: approval.entityType,
      entityId: approval.entityId,
      summary: `${decision} ${approval.type} request (${approval.id}).`,
      metadata: { decisionNotes },
    });

    return updated;
  }

  async listAuditLogs(session: AuthenticatedSession, limit = 50) {
    return this.prisma.auditEvent.findMany({
      where: { propertyId: session.propertyId },
      include: {
        user: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
    });
  }

  async createProperty(
    session: AuthenticatedSession,
    data: {
      code: string;
      name: string;
      address?: string;
      currency?: string;
      timezone?: string;
    },
  ) {
    const code = data.code.trim().toUpperCase();
    const existing = await this.prisma.property.findUnique({ where: { code } });
    if (existing) throw new ConflictException('Property code already exists.');

    const superAdminRole = await this.prisma.role.findUniqueOrThrow({
      where: { code: RoleCode.SUPER_ADMIN },
    });

    const property = await this.prisma.property.create({
      data: {
        code,
        name: data.name.trim(),
        address: data.address?.trim(),
        currency: data.currency || 'LKR',
        timezone: data.timezone || 'Asia/Colombo',
        policies: { create: {} },
        userAccess: {
          create: {
            userId: session.userId,
            roleId: superAdminRole.id,
          },
        },
      },
    });

    await this.audit.log({
      propertyId: property.id,
      userId: session.userId,
      action: 'PROPERTY_CREATED',
      entityType: 'Property',
      entityId: property.id,
      summary: `Registered new property ${property.name} (${property.code}).`,
    });

    return property;
  }
}
