import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthUserDto } from '@hrms/shared';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AllowPasswordChangePending } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AuthService } from './auth.service';
import { ActivateInvitationDto } from './dto/activate-invitation.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refresh(dto.refreshToken, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @AllowPasswordChangePending()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@CurrentUser() user: AuthUserDto, @Body() body: { refreshToken?: string }) {
    await this.authService.logout(user.id, body?.refreshToken);
    return { success: true };
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @AllowPasswordChangePending()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  changePassword(@CurrentUser() user: AuthUserDto, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, dto);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @AllowPasswordChangePending()
  @Get('me')
  me(@CurrentUser() user: AuthUserDto): AuthUserDto {
    return user;
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Get('invitations/validate')
  validateInvitation(@Query('token') token: string) {
    return this.authService.validateInvitation(token);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('invitations/activate')
  @HttpCode(HttpStatus.OK)
  activateInvitation(@Body() dto: ActivateInvitationDto, @Req() req: Request) {
    return this.authService.activateInvitation(dto.token, dto.password, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
}
