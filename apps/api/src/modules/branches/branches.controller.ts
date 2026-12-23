import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthUserDto, PermissionCode } from '@hrms/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { BranchScopeGuard } from '../../common/guards/branch-scope.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { BranchesService } from './branches.service';
import {
  AssignBranchDepartmentDto,
  CreateBranchDto,
  CreateBranchHolidayDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  CreateShiftDto,
  UpdateBranchDto,
} from './dto/branch.dto';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard, BranchScopeGuard)
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Get('branches')
  @RequirePermissions(PermissionCode.BRANCHES_READ)
  listBranches(@CurrentUser() user: AuthUserDto) {
    return this.branchesService.listBranches(user);
  }

  @Get('branches/:branchId')
  @RequirePermissions(PermissionCode.BRANCHES_READ)
  getBranch(@CurrentUser() user: AuthUserDto, @Param('branchId') branchId: string) {
    return this.branchesService.getBranch(user, branchId);
  }

  @Post('branches')
  @RequirePermissions(PermissionCode.BRANCHES_MANAGE)
  createBranch(@CurrentUser() user: AuthUserDto, @Body() dto: CreateBranchDto) {
    return this.branchesService.createBranch(user, dto);
  }

  @Patch('branches/:branchId')
  @RequirePermissions(PermissionCode.BRANCHES_MANAGE)
  updateBranch(
    @CurrentUser() user: AuthUserDto,
    @Param('branchId') branchId: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.branchesService.updateBranch(user, branchId, dto);
  }

  @Get('departments')
  @RequirePermissions(PermissionCode.DEPARTMENTS_READ)
  listDepartments() {
    return this.branchesService.listDepartments();
  }

  @Post('departments')
  @RequirePermissions(PermissionCode.DEPARTMENTS_MANAGE)
  createDepartment(@CurrentUser() user: AuthUserDto, @Body() dto: CreateDepartmentDto) {
    return this.branchesService.createDepartment(user, dto);
  }

  @Post('branches/:branchId/departments')
  @RequirePermissions(PermissionCode.BRANCHES_MANAGE)
  assignDepartmentToBranch(
    @CurrentUser() user: AuthUserDto,
    @Param('branchId') branchId: string,
    @Body() dto: AssignBranchDepartmentDto,
  ) {
    return this.branchesService.assignDepartmentToBranch(user, branchId, dto.departmentId);
  }

  @Get('designations')
  @RequirePermissions(PermissionCode.DESIGNATIONS_READ)
  listDesignations() {
    return this.branchesService.listDesignations();
  }

  @Post('designations')
  @RequirePermissions(PermissionCode.DESIGNATIONS_MANAGE)
  createDesignation(@CurrentUser() user: AuthUserDto, @Body() dto: CreateDesignationDto) {
    return this.branchesService.createDesignation(user, dto);
  }

  @Get('branches/:branchId/shifts')
  @RequirePermissions(PermissionCode.SHIFTS_READ)
  listBranchShifts(@CurrentUser() user: AuthUserDto, @Param('branchId') branchId: string) {
    return this.branchesService.listBranchShifts(user, branchId);
  }

  @Post('branches/:branchId/shifts')
  @RequirePermissions(PermissionCode.SHIFTS_MANAGE)
  createBranchShift(
    @CurrentUser() user: AuthUserDto,
    @Param('branchId') branchId: string,
    @Body() dto: CreateShiftDto,
  ) {
    return this.branchesService.createBranchShift(user, branchId, dto);
  }

  @Get('branches/:branchId/holidays')
  @RequirePermissions(PermissionCode.HOLIDAYS_READ)
  listBranchHolidays(@CurrentUser() user: AuthUserDto, @Param('branchId') branchId: string) {
    return this.branchesService.listBranchHolidays(user, branchId);
  }

  @Post('branches/:branchId/holidays')
  @RequirePermissions(PermissionCode.HOLIDAYS_MANAGE)
  createBranchHoliday(
    @CurrentUser() user: AuthUserDto,
    @Param('branchId') branchId: string,
    @Body() dto: CreateBranchHolidayDto,
  ) {
    return this.branchesService.createBranchHoliday(user, branchId, dto);
  }
}
