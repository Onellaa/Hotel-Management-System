import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleCode } from '@prisma/client';

export const IS_PUBLIC_KEY = 'isPublic';
export const PERMISSIONS_KEY = 'requiredPermissions';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export interface AuthenticatedSession {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  propertyId: string;
  roleCode: RoleCode;
  roleName: string;
  permissions: Set<string>;
}

export const CurrentSession = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedSession => {
    const request = ctx.switchToHttp().getRequest();
    return request.authSession as AuthenticatedSession;
  },
);
