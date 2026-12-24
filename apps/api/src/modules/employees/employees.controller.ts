import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
  ArchiveEmployeeDto,
  ChangeReportingManagerDto,
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  TransferEmployeeDto,
  UpdateEmployeeDto,
  UpdateEmploymentDto,
} from './dto/employee.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
@UseGuards(JwtAuthGuard, PermissionsGuard, BranchScopeGuard)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get('stats')
  @RequirePermissions(PermissionCode.EMPLOYEE_REPORT_VIEW)
  getStats(@CurrentUser() user: AuthUserDto) {
    return this.employeesService.getStats(user);
  }

  @Get('next-code')
  @RequirePermissions(PermissionCode.EMPLOYEE_CREATE)
  getNextCode() {
    return this.employeesService.getNextCodePreview();
  }

  @Get('manager-options')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW)
  listManagerOptions(
    @CurrentUser() user: AuthUserDto,
    @Query('search') search?: string,
    @Query('excludeEmployeeId') excludeEmployeeId?: string,
  ) {
    return this.employeesService.listManagerOptions(user, search, excludeEmployeeId);
  }

  @Get()
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW)
  listEmployees(@CurrentUser() user: AuthUserDto, @Query() query: ListEmployeesQueryDto) {
    return this.employeesService.listEmployees(user, query);
  }

  @Post()
  @RequirePermissions(PermissionCode.EMPLOYEE_CREATE)
  createEmployee(@CurrentUser() user: AuthUserDto, @Body() dto: CreateEmployeeDto) {
    return this.employeesService.createEmployee(user, dto);
  }

  @Get(':id')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW)
  getEmployee(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.getEmployeeById(user, id);
  }

  @Patch(':id')
  @RequirePermissions(PermissionCode.EMPLOYEE_UPDATE)
  updateEmployee(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.employeesService.updateEmployee(user, id, dto);
  }

  @Patch(':id/employment')
  @RequirePermissions(PermissionCode.EMPLOYEE_MANAGE_EMPLOYMENT)
  updateEmployment(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmploymentDto,
  ) {
    return this.employeesService.updateEmployment(user, id, dto);
  }

  @Post(':id/transfer')
  @RequirePermissions(PermissionCode.EMPLOYEE_TRANSFER)
  transferEmployee(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferEmployeeDto,
  ) {
    return this.employeesService.transferEmployee(user, id, dto);
  }

  @Post(':id/archive')
  @RequirePermissions(PermissionCode.EMPLOYEE_ARCHIVE)
  archiveEmployee(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ArchiveEmployeeDto,
  ) {
    return this.employeesService.archiveEmployee(user, id, dto);
  }

  @Get(':id/history')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW_HISTORY)
  getHistory(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.getHistory(user, id);
  }

  @Get(':id/timeline')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW_HISTORY)
  getTimeline(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.getTimeline(user, id);
  }

  @Get(':id/branch-assignments')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW_HISTORY)
  getBranchAssignments(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.getBranchAssignments(user, id);
  }

  @Patch(':id/reporting-manager')
  @RequirePermissions(PermissionCode.EMPLOYEE_REPORTING_MANAGE)
  changeReportingManager(
    @CurrentUser() user: AuthUserDto,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeReportingManagerDto,
  ) {
    return this.employeesService.changeReportingManager(user, id, dto);
  }

  @Get(':id/reporting-history')
  @RequirePermissions(PermissionCode.EMPLOYEE_VIEW_HISTORY)
  getReportingHistory(@CurrentUser() user: AuthUserDto, @Param('id', ParseUUIDPipe) id: string) {
    return this.employeesService.getReportingHistory(user, id);
  }
}
