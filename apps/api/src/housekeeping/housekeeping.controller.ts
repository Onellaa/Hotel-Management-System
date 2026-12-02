import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RoomHousekeepingStatus, TaskStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { HousekeepingService } from './housekeeping.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class CreateTaskDto {
  @IsString()
  physicalRoomId: string;

  @IsOptional()
  @IsString()
  taskType?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

class UpdateTaskDto {
  @IsEnum(TaskStatus)
  status: TaskStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

class UpdateRoomStatusDto {
  @IsEnum(RoomHousekeepingStatus)
  housekeepingStatus: RoomHousekeepingStatus;
}

class CreateMaintenanceDto {
  @IsOptional()
  @IsString()
  physicalRoomId?: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  priority?: string;
}

@ApiTags('Housekeeping (O01)')
@Controller('housekeeping')
export class HousekeepingController {
  constructor(private readonly housekeepingService: HousekeepingService) {}

  @Get('board')
  @RequirePermissions('housekeeping:view')
  getBoard(@CurrentSession() session: AuthenticatedSession) {
    return this.housekeepingService.getBoard(session.propertyId);
  }

  @Post('tasks')
  @RequirePermissions('housekeeping:manage')
  createTask(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateTaskDto,
  ) {
    return this.housekeepingService.createTask(session, dto);
  }

  @Patch('tasks/:id')
  @RequirePermissions('housekeeping:manage')
  updateTask(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.housekeepingService.updateTaskStatus(session, id, dto.status, dto.notes);
  }

  @Patch('rooms/:roomId/status')
  @RequirePermissions('housekeeping:manage')
  updateRoomStatus(
    @CurrentSession() session: AuthenticatedSession,
    @Param('roomId') roomId: string,
    @Body() dto: UpdateRoomStatusDto,
  ) {
    return this.housekeepingService.updateRoomStatus(session, roomId, dto.housekeepingStatus);
  }

  @Post('maintenance')
  @RequirePermissions('housekeeping:view')
  createMaintenance(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: CreateMaintenanceDto,
  ) {
    return this.housekeepingService.createMaintenanceRequest(session, dto);
  }

  @Patch('maintenance/:id')
  @RequirePermissions('housekeeping:manage')
  updateMaintenance(
    @CurrentSession() session: AuthenticatedSession,
    @Param('id') id: string,
    @Body() body: { status: TaskStatus },
  ) {
    return this.housekeepingService.updateMaintenanceStatus(session, id, body.status);
  }
}
