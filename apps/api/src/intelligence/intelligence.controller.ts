import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { IntelligenceService } from './intelligence.service';
import {
  AuthenticatedSession,
  CurrentSession,
  RequirePermissions,
} from '../common/decorators/auth.decorators';

class AskAssistantDto {
  @IsString()
  @MinLength(2)
  question: string;
}

@ApiTags('AI Assistant & Multi-Property BI')
@Controller('intelligence')
export class IntelligenceController {
  constructor(private readonly intelligenceService: IntelligenceService) {}

  @Post('assistant')
  @RequirePermissions('dashboard:view')
  ask(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: AskAssistantDto,
  ) {
    return this.intelligenceService.askAssistant(session, dto.question);
  }

  @Get('multi-property')
  @RequirePermissions('dashboard:financial:view')
  multiProperty(@CurrentSession() session: AuthenticatedSession) {
    return this.intelligenceService.getMultiPropertyConsolidation(session);
  }
}
