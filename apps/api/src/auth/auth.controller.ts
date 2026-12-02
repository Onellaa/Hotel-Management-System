import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  AuthenticatedSession,
  CurrentSession,
  Public,
} from '../common/decorators/auth.decorators';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;
}

class SwitchPropertyDto {
  @IsString()
  propertyId: string;
}

class ResetRequestDto {
  @IsEmail()
  email: string;
}

class ResetConfirmDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto.email, dto.password, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    const cookieName = process.env.SESSION_COOKIE_NAME || 'ml_pms_session';
    res.cookie(cookieName, result.rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === 'true',
      expires: result.expiresAt,
      path: '/',
    });

    return { user: result.user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentSession() session: AuthenticatedSession,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(session);
    const cookieName = process.env.SESSION_COOKIE_NAME || 'ml_pms_session';
    res.clearCookie(cookieName, { path: '/' });
    return { success: true };
  }

  @Get('me')
  async me(@CurrentSession() session: AuthenticatedSession) {
    return { user: await this.authService.getMe(session) };
  }

  @Post('switch-property')
  @HttpCode(HttpStatus.OK)
  async switchProperty(
    @CurrentSession() session: AuthenticatedSession,
    @Body() dto: SwitchPropertyDto,
  ) {
    return this.authService.switchProperty(session, dto.propertyId);
  }

  @Public()
  @Post('password-reset/request')
  @HttpCode(HttpStatus.OK)
  async requestReset(@Body() dto: ResetRequestDto) {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmReset(@Body() dto: ResetConfirmDto) {
    return this.authService.confirmPasswordReset(dto.token, dto.newPassword);
  }
}
