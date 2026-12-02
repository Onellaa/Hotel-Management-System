import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IntegrationsService } from './integrations.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

@ApiTags('Channel Management & Integrations (I01)')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get('status')
  @RequirePermissions('inventory:view')
  getStatus(@CurrentSession() session: AuthenticatedSession) {
    return this.integrationsService.getStatusAndLogs(session.propertyId);
  }

  @Post('sync/:provider')
  @RequirePermissions('inventory:view')
  triggerSync(
    @CurrentSession() session: AuthenticatedSession,
    @Param('provider') provider: string,
  ) {
    return this.integrationsService.triggerSimulatedSync(session, provider);
  }
}
