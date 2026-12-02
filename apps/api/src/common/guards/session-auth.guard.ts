import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AuthenticatedSession,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
} from '../decorators/auth.decorators';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const cookieName = process.env.SESSION_COOKIE_NAME || 'ml_pms_session';
    const rawToken: string | undefined =
      request.cookies?.[cookieName] ||
      (typeof request.headers['x-session-token'] === 'string'
        ? request.headers['x-session-token']
        : undefined);

    if (!rawToken) {
      throw new UnauthorizedException('Authentication required. Please sign in.');
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            permissionOverrides: { include: { permission: true } },
            propertyAccess: {
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      throw new UnauthorizedException('Session expired or invalid. Please sign in again.');
    }

    // Optional explicit property header must match user's authorized property access
    const requestedPropertyId =
      typeof request.headers['x-property-id'] === 'string'
        ? request.headers['x-property-id']
        : session.activePropertyId;

    const access = session.user.propertyAccess.find(
      (a) => a.propertyId === requestedPropertyId,
    );
    if (!access) {
      throw new ForbiddenException(
        'Access denied: you do not have permission to access the requested property.',
      );
    }

    const permissions = new Set<string>(
      access.role.permissions.map((rp) => rp.permission.code),
    );
    for (const override of session.user.permissionOverrides) {
      if (override.granted) {
        permissions.add(override.permission.code);
      } else {
        permissions.delete(override.permission.code);
      }
    }

    const authSession: AuthenticatedSession = {
      sessionId: session.id,
      userId: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      isSuperAdmin: session.user.isSuperAdmin,
      propertyId: access.propertyId,
      roleCode: access.role.code,
      roleName: access.role.name,
      permissions,
    };

    request.authSession = authSession;

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasAll = requiredPermissions.every((perm) => permissions.has(perm));
      if (!hasAll) {
        throw new ForbiddenException(
          `Insufficient permissions. Required: ${requiredPermissions.join(', ')}`,
        );
      }
    }

    return true;
  }
}
