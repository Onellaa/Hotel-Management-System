import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import {
  generateSessionToken,
  hashPassword,
  verifyPassword,
} from './password.util';
import { AuthenticatedSession } from '../common/decorators/auth.decorators';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async login(
    email: string,
    password: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: {
        propertyAccess: {
          include: {
            property: true,
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        },
        permissionOverrides: { include: { permission: true } },
      },
    });

    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const defaultAccess =
      user.propertyAccess.find((a) => a.isDefault) || user.propertyAccess[0];
    if (!defaultAccess) {
      throw new ForbiddenException('No property assigned to this user account.');
    }

    const ttlHours = Number(process.env.SESSION_TTL_HOURS || 24);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
    const { rawToken, tokenHash } = generateSessionToken();

    await this.prisma.session.create({
      data: {
        tokenHash,
        userId: user.id,
        activePropertyId: defaultAccess.propertyId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt,
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.audit.log({
      propertyId: defaultAccess.propertyId,
      userId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: user.id,
      summary: `User ${user.email} signed in.`,
      ipAddress: meta.ipAddress,
    });

    const permissions = new Set<string>(
      defaultAccess.role.permissions.map((rp) => rp.permission.code),
    );
    for (const ov of user.permissionOverrides) {
      if (ov.granted) permissions.add(ov.permission.code);
      else permissions.delete(ov.permission.code);
    }

    return {
      rawToken,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isSuperAdmin: user.isSuperAdmin,
        activePropertyId: defaultAccess.propertyId,
        activeProperty: {
          id: defaultAccess.property.id,
          code: defaultAccess.property.code,
          name: defaultAccess.property.name,
          currency: defaultAccess.property.currency,
          timezone: defaultAccess.property.timezone,
        },
        roleCode: defaultAccess.role.code,
        roleName: defaultAccess.role.name,
        permissions: Array.from(permissions),
        properties: user.propertyAccess.map((a) => ({
          id: a.property.id,
          code: a.property.code,
          name: a.property.name,
          roleCode: a.role.code,
          roleName: a.role.name,
        })),
      },
    };
  }

  async logout(session: AuthenticatedSession) {
    await this.prisma.session.deleteMany({ where: { id: session.sessionId } });
    await this.audit.log({
      propertyId: session.propertyId,
      userId: session.userId,
      action: 'AUTH_LOGOUT',
      entityType: 'User',
      entityId: session.userId,
      summary: `User ${session.email} signed out.`,
    });
    return { success: true };
  }

  async getMe(session: AuthenticatedSession) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: session.userId },
      include: {
        propertyAccess: {
          include: {
            property: true,
            role: true,
          },
        },
      },
    });

    const active = user.propertyAccess.find((a) => a.propertyId === session.propertyId)!;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isSuperAdmin: user.isSuperAdmin,
      activePropertyId: active.propertyId,
      activeProperty: {
        id: active.property.id,
        code: active.property.code,
        name: active.property.name,
        currency: active.property.currency,
        timezone: active.property.timezone,
        isDemoData: active.property.isDemoData,
      },
      roleCode: session.roleCode,
      roleName: session.roleName,
      permissions: Array.from(session.permissions),
      properties: user.propertyAccess.map((a) => ({
        id: a.property.id,
        code: a.property.code,
        name: a.property.name,
        roleCode: a.role.code,
        roleName: a.role.name,
      })),
    };
  }

  async switchProperty(session: AuthenticatedSession, propertyId: string) {
    const access = await this.prisma.userPropertyAccess.findUnique({
      where: { userId_propertyId: { userId: session.userId, propertyId } },
      include: { property: true, role: true },
    });
    if (!access) {
      throw new ForbiddenException('You do not have access to the selected property.');
    }

    await this.prisma.session.update({
      where: { id: session.sessionId },
      data: { activePropertyId: propertyId },
    });

    await this.audit.log({
      propertyId,
      userId: session.userId,
      action: 'PROPERTY_SWITCH',
      entityType: 'Property',
      entityId: propertyId,
      summary: `Switched active property to ${access.property.name}.`,
    });

    return {
      activePropertyId: propertyId,
      propertyName: access.property.name,
      roleCode: access.role.code,
    };
  }

  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || !user.isActive) {
      // Do not reveal account existence
      return {
        message: 'If the email is registered, a password reset token has been generated.',
      };
    }

    const { rawToken, tokenHash } = generateSessionToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash, expiresAt },
    });

    await this.audit.log({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.id,
      summary: `Password reset requested for ${user.email}.`,
    });

    return {
      message: 'If the email is registered, a password reset token has been generated.',
      ...(process.env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {}),
    };
  }

  async confirmPasswordReset(token: string, newPassword: string) {
    if (newPassword.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: hashPassword(newPassword) },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);

    return { success: true, message: 'Password updated. Please sign in with your new password.' };
  }
}
