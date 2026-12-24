import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { BranchScopeGuard } from '../../common/guards/branch-scope.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  AssignOnboardingDto,
  CreateOnboardingTemplateDto,
  CreateTemplateTaskInput,
  UpdateOnboardingTaskDto,
} from './dto/onboarding.dto';
import { EmployeeOnboardingService } from './employee-onboarding.service';

@ApiTags('Onboarding')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard, BranchScopeGuard)
export class EmployeeOnboardingController {
  constructor(private readonly onboardingService: EmployeeOnboardingService) {}

  @Get('onboarding/templates')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_VIEW)
  listTemplates() {
    return this.onboardingService.listTemplates();
  }

  @Post('onboarding/templates')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE)
  createTemplate(@CurrentUser() user: AuthUserDto, @Body() dto: CreateOnboardingTemplateDto) {
    return this.onboardingService.createTemplate(user, dto);
  }

  @Post('onboarding/templates/:templateId/tasks')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE)
  addTemplateTask(
    @CurrentUser() user: AuthUserDto,
    @Param('templateId', ParseUUIDPipe) templateId: string,
    @Body() dto: CreateTemplateTaskInput,
  ) {
    return this.onboardingService.addTemplateTask(user, templateId, dto);
  }

  @Get('employees/:employeeId/onboarding')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_VIEW)
  getEmployeeOnboarding(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.onboardingService.getEmployeeOnboarding(user, employeeId);
  }

  @Post('employees/:employeeId/onboarding')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE)
  assignOnboarding(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: AssignOnboardingDto,
  ) {
    return this.onboardingService.assignOnboarding(user, employeeId, dto);
  }

  @Patch('employees/:employeeId/onboarding/tasks/:taskId')
  @RequirePermissions(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE)
  updateOnboardingTask(
    @CurrentUser() user: AuthUserDto,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() dto: UpdateOnboardingTaskDto,
  ) {
    return this.onboardingService.updateOnboardingTask(user, employeeId, taskId, dto);
  }

  @Get('me/onboarding')
  @RequirePermissions(PermissionCode.EMPLOYEE_SELF_VIEW)
  getMyOnboarding(@CurrentUser() user: AuthUserDto) {
    if (!user.employeeId) throw new NotFoundException('No employee profile linked to your account');
    return this.onboardingService.getEmployeeOnboarding(user, user.employeeId);
  }
}
