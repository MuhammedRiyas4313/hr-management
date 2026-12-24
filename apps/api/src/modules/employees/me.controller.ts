import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { UpdateSelfProfileDto } from './dto/employee.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Self-Service')
@ApiBearerAuth()
@Controller('me')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MeController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get('profile')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  getMyProfile(@CurrentUser() user: AuthUserDto) {
    return this.employeesService.getMyProfile(user);
  }

  @Patch('profile')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_UPDATE)
  updateMyProfile(@CurrentUser() user: AuthUserDto, @Body() dto: UpdateSelfProfileDto) {
    return this.employeesService.updateMyProfile(user, dto);
  }

  @Get('history')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  getMyHistory(@CurrentUser() user: AuthUserDto) {
    if (!user.employeeId) return [];
    return this.employeesService.getHistory(user, user.employeeId);
  }

  @Get('timeline')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  getMyTimeline(@CurrentUser() user: AuthUserDto) {
    if (!user.employeeId) return [];
    return this.employeesService.getTimeline(user, user.employeeId);
  }
}
