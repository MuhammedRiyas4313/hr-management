import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CreateUserDto, UpdateUserAccessDto } from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('roles')
  @RequirePermissions(PermissionCode.USERS_READ)
  listRoles() {
    return this.usersService.listRoles();
  }

  @Get()
  @RequirePermissions(PermissionCode.USERS_READ)
  listUsers(
    @CurrentUser() user: AuthUserDto,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.usersService.listUsers(user, Number(page) || 1, Math.min(Number(limit) || 20, 100));
  }

  @Post()
  @RequirePermissions(PermissionCode.USERS_MANAGE)
  createUser(@CurrentUser() user: AuthUserDto, @Body() dto: CreateUserDto) {
    return this.usersService.createUser(user, dto);
  }

  @Patch(':id/access')
  @RequirePermissions(PermissionCode.USERS_MANAGE)
  updateUserAccess(
    @CurrentUser() user: AuthUserDto,
    @Param('id') id: string,
    @Body() dto: UpdateUserAccessDto,
  ) {
    return this.usersService.updateUserAccess(user, id, dto);
  }
}
