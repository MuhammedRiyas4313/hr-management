import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessScope, AuthUserDto } from '@hrms/shared';
import { AuditService } from '../../common/audit/audit.service';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  CreateBranchDto,
  CreateBranchHolidayDto,
  CreateDepartmentDto,
  CreateDesignationDto,
  CreateShiftDto,
  UpdateBranchDto,
} from './dto/branch.dto';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listBranches(actor: AuthUserDto) {
    const where =
      actor.effectiveScope === AccessScope.ORGANIZATION
        ? {}
        : { id: { in: actor.permittedBranchIds } };

    return this.prisma.branch.findMany({
      where,
      orderBy: { code: 'asc' },
      include: {
        manager: { select: { id: true, fullName: true, email: true } },
        _count: { select: { branchDepartments: true, shifts: true, holidays: true } },
      },
    });
  }

  async getBranch(actor: AuthUserDto, branchId: string) {
    assertBranchAccess(actor, branchId);
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        manager: { select: { id: true, fullName: true, email: true } },
        branchDepartments: { include: { department: true } },
        shifts: { orderBy: { code: 'asc' } },
        holidays: { orderBy: { holidayDate: 'asc' } },
      },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async createBranch(actor: AuthUserDto, dto: CreateBranchDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.branch.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Branch code ${code} already exists`);
    }

    const branch = await this.prisma.branch.create({
      data: { ...dto, code },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'BRANCH_CREATED',
      entityType: 'Branch',
      entityId: branch.id,
      branchId: branch.id,
      afterJson: branch,
    });

    return branch;
  }

  async updateBranch(actor: AuthUserDto, branchId: string, dto: UpdateBranchDto) {
    assertBranchAccess(actor, branchId);
    const existing = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!existing) throw new NotFoundException('Branch not found');

    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: dto,
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'BRANCH_UPDATED',
      entityType: 'Branch',
      entityId: branchId,
      branchId,
      beforeJson: existing,
      afterJson: updated,
    });

    return updated;
  }

  // Departments
  async listDepartments() {
    return this.prisma.department.findMany({ orderBy: { code: 'asc' } });
  }

  async createDepartment(actor: AuthUserDto, dto: CreateDepartmentDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.department.findUnique({ where: { code } });
    if (existing) throw new ConflictException(`Department code ${code} already exists`);

    const dept = await this.prisma.department.create({ data: { ...dto, code } });
    await this.auditService.log({
      actorUserId: actor.id,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: dept.id,
      afterJson: dept,
    });
    return dept;
  }

  async assignDepartmentToBranch(actor: AuthUserDto, branchId: string, departmentId: string) {
    assertBranchAccess(actor, branchId);
    const assignment = await this.prisma.branchDepartment.upsert({
      where: { branchId_departmentId: { branchId, departmentId } },
      update: { isActive: true },
      create: { branchId, departmentId, isActive: true },
      include: { department: true },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'BRANCH_DEPARTMENT_ASSIGNED',
      entityType: 'BranchDepartment',
      entityId: assignment.id,
      branchId,
      afterJson: { branchId, departmentId },
    });
    return assignment;
  }

  // Designations
  async listDesignations() {
    return this.prisma.designation.findMany({ orderBy: [{ level: 'asc' }, { code: 'asc' }] });
  }

  async createDesignation(actor: AuthUserDto, dto: CreateDesignationDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.designation.findUnique({ where: { code } });
    if (existing) throw new ConflictException(`Designation code ${code} already exists`);

    const designation = await this.prisma.designation.create({ data: { ...dto, code } });
    await this.auditService.log({
      actorUserId: actor.id,
      action: 'DESIGNATION_CREATED',
      entityType: 'Designation',
      entityId: designation.id,
      afterJson: designation,
    });
    return designation;
  }

  // Shifts
  async listBranchShifts(actor: AuthUserDto, branchId: string) {
    assertBranchAccess(actor, branchId);
    return this.prisma.shift.findMany({
      where: { branchId },
      orderBy: { code: 'asc' },
    });
  }

  async createBranchShift(actor: AuthUserDto, branchId: string, dto: CreateShiftDto) {
    assertBranchAccess(actor, branchId);
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.shift.findUnique({
      where: { branchId_code: { branchId, code } },
    });
    if (existing) throw new ConflictException(`Shift ${code} already exists in this branch`);

    const shift = await this.prisma.shift.create({
      data: { ...dto, code, branchId },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'SHIFT_CREATED',
      entityType: 'Shift',
      entityId: shift.id,
      branchId,
      afterJson: shift,
    });
    return shift;
  }

  // Holidays
  async listBranchHolidays(actor: AuthUserDto, branchId: string) {
    assertBranchAccess(actor, branchId);
    return this.prisma.branchHoliday.findMany({
      where: { branchId },
      orderBy: { holidayDate: 'asc' },
    });
  }

  async createBranchHoliday(actor: AuthUserDto, branchId: string, dto: CreateBranchHolidayDto) {
    assertBranchAccess(actor, branchId);
    const holiday = await this.prisma.branchHoliday.create({
      data: {
        branchId,
        name: dto.name.trim(),
        holidayDate: new Date(dto.holidayDate),
        isOptional: dto.isOptional ?? false,
        description: dto.description,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'BRANCH_HOLIDAY_CREATED',
      entityType: 'BranchHoliday',
      entityId: holiday.id,
      branchId,
      afterJson: holiday,
    });
    return holiday;
  }
}
