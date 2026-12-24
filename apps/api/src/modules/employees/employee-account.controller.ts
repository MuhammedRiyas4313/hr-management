import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { BranchScopeGuard } from '../../common/guards/branch-scope.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { UpdateEmployeeAccessDto } from './dto/employee.dto';
import { EmployeeAccountService } from './employee-account.service';

@ApiTags('Employee Account Access')
@ApiBearerAuth()
@Controller('employees/:id/account')
@UseGuards(JwtAuthGuard, PermissionsGuard, BranchScopeGuard)
export class EmployeeAccountController {
  constructor(private readonly accountService: EmployeeAccountService) {}

  @Get()
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_VIEW)
  getAccountAccess(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.getAccountAccess(user, id);
  }

  @Post('provision')
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION)
  provisionAccount(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.provisionAccount(user, id);
  }

  @Post('resend-invitation')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_RESEND_INVITATION)
  resendInvitation(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.resendInvitation(user, id);
  }

  @Post('revoke-invitation')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_REVOKE_INVITATION)
  revokeInvitation(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.revokeInvitation(user, id);
  }

  @Post('suspend')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_SUSPEND)
  suspendAccount(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.suspendAccount(user, id);
  }

  @Post('activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_ACTIVATE)
  reactivateAccount(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.reactivateAccount(user, id);
  }

  @Get('access')
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCOUNT_VIEW)
  getEmployeeAccess(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.accountService.getEmployeeAccess(user, id);
  }

  @Patch('access')
  @RequirePermissions(PermissionCode.EMPLOYEE_ACCESS_MANAGE)
  updateEmployeeAccess(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeAccessDto,
  ) {
    return this.accountService.updateEmployeeAccess(user, id, dto);
  }
}
