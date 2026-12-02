import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApprovalStatus, RoleCode } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { AdminService } from './admin.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  fullName: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsEnum(RoleCode)
  roleCode: RoleCode;
}

class ToggleUserDto {
  @IsBoolean()
  isActive: boolean;
}

class DecideApprovalDto {
  @IsEnum(['APPROVED', 'REJECTED'])
  decision: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  decisionNotes?: string;
}

class CreatePropertyDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

@ApiTags('Admin (S01)')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('users')
  @RequirePermissions('users:view')
  listUsers(@CurrentSession() session: AuthenticatedSession) {
    return this.adminService.listUsers(session);
  }

  @Post('users')
  @RequirePermissions('users:manage')
  createUser(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateUserDto,
  ) {
    return this.adminService.createUser(session, dto);
  }

  @Patch('users/:id/status')
  @RequirePermissions('users:manage')
  toggleUser(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: ToggleUserDto,
  ) {
    return this.adminService.toggleUserStatus(session, id, dto.isActive);
  }

  @Get('roles')
  @RequirePermissions('users:view')
  listRoles() {
    return this.adminService.listRoles();
  }

  @Get('property')
  @RequirePermissions('dashboard:view')
  getProperty(@CurrentSession() session: AuthenticatedSession) {
    return this.adminService.getPropertySettings(session);
  }

  @Post('properties')
  @RequirePermissions('property:manage')
  createProperty(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreatePropertyDto,
  ) {
    return this.adminService.createProperty(session, dto);
  }

  @Patch('policies')
  @RequirePermissions('policies:manage')
  updatePolicies(
    @CurrentSession() session: AuthenticatedSession,
    @Body() body: Record<string, unknown>,
  ) {
    return this.adminService.updatePropertyPolicy(session, body);
  }

  @Get('approvals')
  @RequirePermissions('approvals:view')
  listApprovals(
    @CurrentSession() session: AuthenticatedSession,
    @Query('status') status?: ApprovalStatus,
  ) {
    return this.adminService.listApprovals(session, status);
  }

  @Post('approvals/:id/decide')
  @RequirePermissions('approvals:view')
  decideApproval(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: DecideApprovalDto,
  ) {
    return this.adminService.decideApproval(
      session,
      id,
      dto.decision,
      dto.decisionNotes,
    );
  }

  @Get('audit-logs')
  @RequirePermissions('audit:view')
  listAuditLogs(
    @CurrentSession() session: AuthenticatedSession,
    @Query('limit') limit?: string,
  ) {
    return this.adminService.listAuditLogs(session, limit ? Number(limit) : 50);
  }
}
