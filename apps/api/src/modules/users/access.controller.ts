import { Controller, ForbiddenException, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AccessDelegationService } from './access-delegation.service';

@ApiTags('Access & Delegation')
@ApiBearerAuth()
@Controller('access')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AccessController {
  constructor(private readonly delegationService: AccessDelegationService) {}

  private assertCanViewDelegation(user: AuthUserDto) {
    const allowed =
      user.permissions.includes(PermissionCode.EMPLOYEE_CREATE) ||
      user.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE) ||
      user.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION) ||
      user.permissions.includes(PermissionCode.USERS_MANAGE);
    if (!allowed) {
      throw new ForbiddenException('Insufficient permissions to view assignable roles or permissions');
    }
  }

  @Get('assignable-roles')
  listAssignableRoles(@CurrentUser() user: AuthUserDto) {
    this.assertCanViewDelegation(user);
    return this.delegationService.listAssignableRoles(user);
  }

  @Get('grantable-permissions')
  listGrantablePermissions(@CurrentUser() user: AuthUserDto) {
    this.assertCanViewDelegation(user);
    return this.delegationService.listGrantablePermissions(user);
  }
}
