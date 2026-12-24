import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUserDto, PermissionCode, RoleCode } from '@hrms/shared';
import {
  BranchAssignmentStatus,
  BranchAssignmentType,
  EmploymentStatus,
  Prisma,
  UserAccountStatus,
  UserPermissionEffect,
} from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import { EmailService } from '../../common/email/email.service';
import { assertBranchAccess } from '../../common/guards/branch-scope.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessDelegationService } from '../users/access-delegation.service';
import {
  ArchiveEmployeeDto,
  ChangeReportingManagerDto,
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  TransferEmployeeDto,
  UpdateEmployeeDto,
  UpdateEmploymentDto,
  UpdateSelfProfileDto,
} from './dto/employee.dto';
import { EmployeeCodeService } from './employee-code.service';
import { EmployeeScopeService } from './employee-scope.helper';

const INACTIVE_STATUSES: EmploymentStatus[] = [
  EmploymentStatus.ARCHIVED,
  EmploymentStatus.RESIGNED,
  EmploymentStatus.TERMINATED,
  EmploymentStatus.RETIRED,
];

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly codeService: EmployeeCodeService,
    private readonly scopeService: EmployeeScopeService,
    private readonly delegationService: AccessDelegationService,
    private readonly emailService: EmailService,
  ) {}

  private buildDisplayName(first: string, middle?: string | null, last?: string): string {
    return [first, middle, last].filter(Boolean).join(' ').trim();
  }

  private sanitizeEmployeeProfile(actor: AuthUserDto, emp: any, isSelf = false) {
    const canViewPersonal = isSelf || actor.permissions.includes(PermissionCode.EMPLOYEE_VIEW_PERSONAL);
    const canViewSensitive = actor.permissions.includes(PermissionCode.EMPLOYEE_VIEW_SENSITIVE_DATA);

    const base: any = {
      id: emp.id,
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      middleName: emp.middleName,
      lastName: emp.lastName,
      displayName: emp.displayName,
      profilePhoto: emp.profilePhoto,
      officialEmail: emp.officialEmail,
      mobileNumber: emp.mobileNumber,
      joiningDate: emp.joiningDate,
      confirmationDate: emp.confirmationDate,
      probationEndDate: emp.probationEndDate,
      employmentType: emp.employmentType,
      employmentStatus: emp.employmentStatus,
      workLocation: emp.workLocation,
      branch: emp.branch,
      department: emp.department,
      designation: emp.designation,
      reportingManager: emp.reportingManager,
      userId: emp.userId,
      archivedAt: emp.archivedAt,
      archiveReason: emp.archiveReason,
      createdAt: emp.createdAt,
      updatedAt: emp.updatedAt,
    };

    if (canViewPersonal) {
      base.dateOfBirth = emp.dateOfBirth;
      base.gender = emp.gender;
      base.maritalStatus = emp.maritalStatus;
      base.personalEmail = emp.personalEmail;
      base.alternateMobileNumber = emp.alternateMobileNumber;
      base.currentAddress = emp.currentAddress;
      base.permanentAddress = emp.permanentAddress;
      base.emergencyContactName = emp.emergencyContactName;
      base.emergencyContactRelationship = emp.emergencyContactRelationship;
      base.emergencyContactNumber = emp.emergencyContactNumber;
      base.bloodGroup = emp.bloodGroup;
    }

    if (canViewSensitive) {
      base.sensitiveInfo = emp.sensitiveInfo ?? null;
    }

    return base;
  }

  async getStats(actor: AuthUserDto) {
    const scopeWhere = await this.scopeService.buildScopeWhere(actor);
    const nonArchivedWhere: Prisma.EmployeeWhereInput = {
      AND: [scopeWhere, { employmentStatus: { not: EmploymentStatus.ARCHIVED } }],
    };

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [
      totalEmployees,
      activeEmployees,
      probationEmployees,
      noticePeriodEmployees,
      newJoinersThisMonth,
      branchGroups,
      deptGroups,
      typeGroups,
      branches,
      departments,
    ] = await Promise.all([
      this.prisma.employee.count({ where: nonArchivedWhere }),
      this.prisma.employee.count({
        where: { AND: [scopeWhere, { employmentStatus: EmploymentStatus.ACTIVE }] },
      }),
      this.prisma.employee.count({
        where: { AND: [scopeWhere, { employmentStatus: EmploymentStatus.PROBATION }] },
      }),
      this.prisma.employee.count({
        where: { AND: [scopeWhere, { employmentStatus: EmploymentStatus.NOTICE_PERIOD }] },
      }),
      this.prisma.employee.count({
        where: { AND: [nonArchivedWhere, { joiningDate: { gte: monthStart } }] },
      }),
      this.prisma.employee.groupBy({
        by: ['branchId'],
        where: nonArchivedWhere,
        _count: { _all: true },
      }),
      this.prisma.employee.groupBy({
        by: ['departmentId'],
        where: nonArchivedWhere,
        _count: { _all: true },
      }),
      this.prisma.employee.groupBy({
        by: ['employmentType'],
        where: nonArchivedWhere,
        _count: { _all: true },
      }),
      this.prisma.branch.findMany({ select: { id: true, name: true } }),
      this.prisma.department.findMany({ select: { id: true, name: true } }),
    ]);

    const branchMap = new Map(branches.map((b) => [b.id, b.name]));
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));

    return {
      totalEmployees,
      activeEmployees,
      probationEmployees,
      noticePeriodEmployees,
      newJoinersThisMonth,
      byBranch: branchGroups.map((g) => ({
        branchId: g.branchId,
        branchName: branchMap.get(g.branchId) ?? g.branchId,
        count: g._count._all,
      })),
      byDepartment: deptGroups.map((g) => ({
        departmentId: g.departmentId,
        departmentName: deptMap.get(g.departmentId) ?? g.departmentId,
        count: g._count._all,
      })),
      byEmploymentType: typeGroups.map((g) => ({
        employmentType: g.employmentType,
        count: g._count._all,
      })),
    };
  }

  async getNextCodePreview() {
    const nextCode = await this.codeService.previewNextCode();
    return { nextCode };
  }

  async listEmployees(actor: AuthUserDto, query: ListEmployeesQueryDto) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const scopeWhere = await this.scopeService.buildScopeWhere(actor);
    const filters: Prisma.EmployeeWhereInput[] = [scopeWhere];

    if (query.search?.trim()) {
      const term = query.search.trim();
      filters.push({
        OR: [
          { employeeCode: { contains: term, mode: 'insensitive' } },
          { displayName: { contains: term, mode: 'insensitive' } },
          { officialEmail: { contains: term, mode: 'insensitive' } },
          { personalEmail: { contains: term, mode: 'insensitive' } },
          { mobileNumber: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (query.branchId) filters.push({ branchId: query.branchId });
    if (query.departmentId) filters.push({ departmentId: query.departmentId });
    if (query.designationId) filters.push({ designationId: query.designationId });
    if (query.employmentStatus) filters.push({ employmentStatus: query.employmentStatus });
    if (query.employmentType) filters.push({ employmentType: query.employmentType });
    if (query.reportingManagerId) filters.push({ reportingManagerId: query.reportingManagerId });
    if (query.joiningDateFrom || query.joiningDateTo) {
      filters.push({
        joiningDate: {
          gte: query.joiningDateFrom ? new Date(query.joiningDateFrom) : undefined,
          lte: query.joiningDateTo ? new Date(query.joiningDateTo) : undefined,
        },
      });
    }

    const where: Prisma.EmployeeWhereInput = { AND: filters };
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const [items, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          middleName: true,
          lastName: true,
          displayName: true,
          profilePhoto: true,
          officialEmail: true,
          mobileNumber: true,
          joiningDate: true,
          employmentType: true,
          employmentStatus: true,
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      }),
      this.prisma.employee.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createEmployee(actor: AuthUserDto, dto: CreateEmployeeDto) {
    if (!this.scopeService.hasOrgWideEmployeeAccess(actor)) {
      assertBranchAccess(actor, dto.branchId);
    }

    if (dto.officialEmail) {
      const existingEmail = await this.prisma.employee.findUnique({
        where: { officialEmail: dto.officialEmail.trim().toLowerCase() },
      });
      if (existingEmail) {
        throw new ConflictException(`Official email ${dto.officialEmail} is already in use`);
      }
    }

    const [branch, department, designation] = await Promise.all([
      this.prisma.branch.findUnique({ where: { id: dto.branchId } }),
      this.prisma.department.findUnique({ where: { id: dto.departmentId } }),
      this.prisma.designation.findUnique({ where: { id: dto.designationId } }),
    ]);

    if (!branch) throw new BadRequestException('Invalid branchId');
    if (!department) throw new BadRequestException('Invalid departmentId');
    if (!designation) throw new BadRequestException('Invalid designationId');

    if (dto.reportingManagerId) {
      await this.validateReportingManager(actor, null, dto.reportingManagerId);
    }

    let resolvedDelegation:
      | Awaited<ReturnType<AccessDelegationService['validateAndResolveDelegation']>>
      | null = null;
    let rawInviteToken: string | null = null;
    let inviteTokenHash: string | null = null;
    let inviteExpiresAt: Date | null = null;

    if (dto.accessConfig?.provisionAccount) {
      if (!actor.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION)) {
        throw new ForbiddenException('Missing permission: employee.account.provision');
      }
      const roleCode = dto.accessConfig.roleCode || RoleCode.EMPLOYEE;
      const additionalPerms = dto.accessConfig.additionalPermissionCodes ?? [];
      if (roleCode !== RoleCode.EMPLOYEE || additionalPerms.length > 0) {
        if (!actor.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE)) {
          throw new ForbiddenException('Missing permission: employee.access.manage');
        }
      }
      const officialEmail = dto.officialEmail?.trim().toLowerCase();
      if (!officialEmail) {
        throw new BadRequestException('Official email is required when provisioning a login account');
      }
      const existingUser = await this.prisma.user.findUnique({ where: { email: officialEmail } });
      if (existingUser) {
        throw new ConflictException(`A user account with email ${officialEmail} already exists`);
      }

      resolvedDelegation = await this.delegationService.validateAndResolveDelegation(
        actor,
        [roleCode],
        additionalPerms,
      );

      rawInviteToken = randomBytes(32).toString('hex');
      inviteTokenHash = createHash('sha256').update(rawInviteToken).digest('hex');
      inviteExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }

    const joiningDate = new Date(dto.joiningDate);
    const displayName =
      dto.displayName?.trim() || this.buildDisplayName(dto.firstName, dto.middleName, dto.lastName);
    const status = dto.employmentStatus ?? EmploymentStatus.ONBOARDING;

    const created = await this.prisma.$transaction(async (tx) => {
      const employeeCode = await this.codeService.generateNextCode(tx, joiningDate.getUTCFullYear());

      const employee = await tx.employee.create({
        data: {
          employeeCode,
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName.trim(),
          displayName,
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
          gender: dto.gender ?? null,
          maritalStatus: dto.maritalStatus ?? null,
          personalEmail: dto.personalEmail?.trim().toLowerCase() || null,
          officialEmail: dto.officialEmail?.trim().toLowerCase() || null,
          mobileNumber: dto.mobileNumber?.trim() || null,
          alternateMobileNumber: dto.alternateMobileNumber?.trim() || null,
          currentAddress: dto.currentAddress?.trim() || null,
          permanentAddress: dto.permanentAddress?.trim() || null,
          emergencyContactName: dto.emergencyContactName?.trim() || null,
          emergencyContactRelationship: dto.emergencyContactRelationship?.trim() || null,
          emergencyContactNumber: dto.emergencyContactNumber?.trim() || null,
          bloodGroup: dto.bloodGroup?.trim() || null,
          joiningDate,
          confirmationDate: dto.confirmationDate ? new Date(dto.confirmationDate) : null,
          probationEndDate: dto.probationEndDate ? new Date(dto.probationEndDate) : null,
          employmentType: dto.employmentType,
          employmentStatus: status,
          workLocation: dto.workLocation?.trim() || null,
          branchId: dto.branchId,
          departmentId: dto.departmentId,
          designationId: dto.designationId,
          reportingManagerId: dto.reportingManagerId ?? null,
          userId: dto.userId ?? null,
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });

      if (
        dto.nationalIdNumber ||
        dto.taxIdNumber ||
        dto.passportNumber ||
        dto.bankAccountSummary ||
        dto.medicalNotes
      ) {
        await tx.employeeSensitiveInfo.create({
          data: {
            employeeId: employee.id,
            nationalIdNumber: dto.nationalIdNumber ?? null,
            taxIdNumber: dto.taxIdNumber ?? null,
            passportNumber: dto.passportNumber ?? null,
            bankAccountSummary: dto.bankAccountSummary ?? null,
            medicalNotes: dto.medicalNotes ?? null,
          },
        });
      }

      await tx.employeeBranchAssignment.create({
        data: {
          employeeId: employee.id,
          branchId: dto.branchId,
          assignmentType: BranchAssignmentType.PRIMARY,
          status: BranchAssignmentStatus.ACTIVE,
          effectiveFrom: joiningDate,
          reason: 'Initial joining assignment',
          createdByUserId: actor.id,
        },
      });

      await tx.employeeEmploymentHistory.create({
        data: {
          employeeId: employee.id,
          changeType: 'INITIAL_EMPLOYMENT',
          previousValue: Prisma.JsonNull,
          newValue: {
            branchId: dto.branchId,
            branchName: branch.name,
            departmentId: dto.departmentId,
            departmentName: department.name,
            designationId: dto.designationId,
            designationTitle: designation.title,
            employmentType: dto.employmentType,
            employmentStatus: status,
          },
          effectiveFrom: joiningDate,
          reason: 'Employee created',
          changedByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId: employee.id,
          eventType: 'EMPLOYEE_CREATED',
          title: 'Employee Record Created',
          description: `${employee.displayName} (${employee.employeeCode}) joined ${branch.name} as ${designation.title}.`,
          effectiveDate: joiningDate,
          metadata: {
            branchId: dto.branchId,
            departmentId: dto.departmentId,
            designationId: dto.designationId,
            employmentStatus: status,
          },
          performedByUserId: actor.id,
        },
      });

      if (dto.reportingManagerId) {
        await tx.employeeReportingHistory.create({
          data: {
            employeeId: employee.id,
            previousManagerId: null,
            newManagerId: dto.reportingManagerId,
            effectiveDate: joiningDate,
            reason: 'Initial reporting manager assignment',
            changedByUserId: actor.id,
          },
        });
      }

      if (resolvedDelegation && inviteTokenHash && inviteExpiresAt && employee.officialEmail) {
        const unusablePasswordSentinel = `PENDING_${randomBytes(32).toString('hex')}`;
        const user = await tx.user.create({
          data: {
            email: employee.officialEmail,
            passwordHash: unusablePasswordSentinel,
            fullName: employee.displayName,
            isActive: false,
            accountStatus: UserAccountStatus.PENDING_ACTIVATION,
            mustChangePassword: false,
            primaryBranchId: employee.branchId,
            userRoles: {
              create: resolvedDelegation.roles.map((r) => ({ roleId: r.id })),
            },
            userPermissions: resolvedDelegation.grantPermissions.length
              ? {
                  create: resolvedDelegation.grantPermissions.map((p) => ({
                    permissionId: p.id,
                    effect: UserPermissionEffect.GRANT,
                    grantedByUserId: actor.id,
                    reason: 'Granted during employee creation',
                  })),
                }
              : undefined,
          },
        });

        await tx.employee.update({
          where: { id: employee.id },
          data: { userId: user.id },
        });

        await tx.employeeInvitation.create({
          data: {
            userId: user.id,
            employeeId: employee.id,
            tokenHash: inviteTokenHash,
            expiresAt: inviteExpiresAt,
            createdByUserId: actor.id,
          },
        });

        await tx.employeeLifecycleEvent.create({
          data: {
            employeeId: employee.id,
            eventType: 'ACCOUNT_PROVISIONED',
            title: 'Login Account Provisioned',
            description: `Login account provisioned for ${employee.officialEmail} with role ${resolvedDelegation.roles.map((r) => r.code).join(', ')}.`,
            effectiveDate: new Date(),
            performedByUserId: actor.id,
          },
        });

        employee.userId = user.id;
      }

      return employee;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: created.id,
      branchId: created.branchId,
      afterJson: {
        employeeCode: created.employeeCode,
        displayName: created.displayName,
        provisioned: Boolean(resolvedDelegation),
      },
    });

    const sanitized = this.sanitizeEmployeeProfile(actor, created);

    if (resolvedDelegation && rawInviteToken && inviteExpiresAt && created.officialEmail) {
      const emailResult = await this.emailService.sendEmployeeInvitation({
        toEmail: created.officialEmail,
        employeeName: created.displayName,
        employeeCode: created.employeeCode,
        rawToken: rawInviteToken,
        expiresAt: inviteExpiresAt,
      });

      return {
        ...sanitized,
        provisionedAccount: {
          emailSent: emailResult.delivered,
          devInvitationPreview: emailResult.activationUrl
            ? {
                activationUrl: emailResult.activationUrl,
                expiresAt: inviteExpiresAt.toISOString(),
                note: 'SMTP is not configured. Use this development-only link to test account activation.',
              }
            : undefined,
        },
      };
    }

    return sanitized;
  }

  private async loadEmployeeOrThrow(id: string) {
    const emp = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        designation: { select: { id: true, code: true, title: true } },
        reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        sensitiveInfo: true,
      },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    return emp;
  }

  async getEmployeeById(actor: AuthUserDto, id: string) {
    const emp = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    const isSelf = actor.employeeId === emp.id;
    return this.sanitizeEmployeeProfile(actor, emp, isSelf);
  }

  async updateEmployee(actor: AuthUserDto, id: string, dto: UpdateEmployeeDto) {
    const existing = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, existing);

    const firstName = dto.firstName?.trim() ?? existing.firstName;
    const middleName = dto.middleName !== undefined ? dto.middleName?.trim() || null : existing.middleName;
    const lastName = dto.lastName?.trim() ?? existing.lastName;
    const displayName = dto.displayName?.trim() || this.buildDisplayName(firstName, middleName, lastName);

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        firstName,
        middleName,
        lastName,
        displayName,
        dateOfBirth:
          dto.dateOfBirth !== undefined
            ? dto.dateOfBirth
              ? new Date(dto.dateOfBirth)
              : null
            : existing.dateOfBirth,
        gender: dto.gender !== undefined ? dto.gender : existing.gender,
        maritalStatus: dto.maritalStatus !== undefined ? dto.maritalStatus : existing.maritalStatus,
        personalEmail:
          dto.personalEmail !== undefined
            ? dto.personalEmail?.trim().toLowerCase() || null
            : existing.personalEmail,
        officialEmail:
          dto.officialEmail !== undefined
            ? dto.officialEmail?.trim().toLowerCase() || null
            : existing.officialEmail,
        mobileNumber: dto.mobileNumber !== undefined ? dto.mobileNumber : existing.mobileNumber,
        alternateMobileNumber:
          dto.alternateMobileNumber !== undefined
            ? dto.alternateMobileNumber
            : existing.alternateMobileNumber,
        currentAddress: dto.currentAddress !== undefined ? dto.currentAddress : existing.currentAddress,
        permanentAddress:
          dto.permanentAddress !== undefined ? dto.permanentAddress : existing.permanentAddress,
        emergencyContactName:
          dto.emergencyContactName !== undefined
            ? dto.emergencyContactName
            : existing.emergencyContactName,
        emergencyContactRelationship:
          dto.emergencyContactRelationship !== undefined
            ? dto.emergencyContactRelationship
            : existing.emergencyContactRelationship,
        emergencyContactNumber:
          dto.emergencyContactNumber !== undefined
            ? dto.emergencyContactNumber
            : existing.emergencyContactNumber,
        bloodGroup: dto.bloodGroup !== undefined ? dto.bloodGroup : existing.bloodGroup,
        workLocation: dto.workLocation !== undefined ? dto.workLocation : existing.workLocation,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        designation: { select: { id: true, code: true, title: true } },
        reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        sensitiveInfo: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: id,
      branchId: updated.branchId,
      beforeJson: { displayName: existing.displayName, mobileNumber: existing.mobileNumber },
      afterJson: { displayName: updated.displayName, mobileNumber: updated.mobileNumber },
    });

    return this.sanitizeEmployeeProfile(actor, updated);
  }

  async updateEmployment(actor: AuthUserDto, id: string, dto: UpdateEmploymentDto) {
    const existing = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, existing);

    if (dto.reportingManagerId === id) {
      throw new BadRequestException('An employee cannot be their own reporting manager');
    }

    const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: {
          departmentId: dto.departmentId ?? existing.departmentId,
          designationId: dto.designationId ?? existing.designationId,
          reportingManagerId:
            dto.reportingManagerId !== undefined ? dto.reportingManagerId : existing.reportingManagerId,
          employmentType: dto.employmentType ?? existing.employmentType,
          employmentStatus: dto.employmentStatus ?? existing.employmentStatus,
          confirmationDate:
            dto.confirmationDate !== undefined
              ? dto.confirmationDate
                ? new Date(dto.confirmationDate)
                : null
              : existing.confirmationDate,
          probationEndDate:
            dto.probationEndDate !== undefined
              ? dto.probationEndDate
                ? new Date(dto.probationEndDate)
                : null
              : existing.probationEndDate,
          workLocation: dto.workLocation !== undefined ? dto.workLocation : existing.workLocation,
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });

      await tx.employeeEmploymentHistory.create({
        data: {
          employeeId: id,
          changeType: 'EMPLOYMENT_UPDATED',
          previousValue: {
            departmentId: existing.departmentId,
            designationId: existing.designationId,
            reportingManagerId: existing.reportingManagerId,
            employmentType: existing.employmentType,
            employmentStatus: existing.employmentStatus,
          },
          newValue: {
            departmentId: emp.departmentId,
            designationId: emp.designationId,
            reportingManagerId: emp.reportingManagerId,
            employmentType: emp.employmentType,
            employmentStatus: emp.employmentStatus,
          },
          effectiveFrom,
          reason: dto.reason ?? 'Employment details updated',
          changedByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId: id,
          eventType:
            dto.employmentStatus && dto.employmentStatus !== existing.employmentStatus
              ? 'EMPLOYMENT_STATUS_CHANGED'
              : 'EMPLOYMENT_UPDATED',
          title:
            dto.employmentStatus && dto.employmentStatus !== existing.employmentStatus
              ? `Status Changed to ${dto.employmentStatus}`
              : 'Employment Details Updated',
          description: dto.reason ?? 'Employment assignment or status updated',
          effectiveDate: effectiveFrom,
          metadata: {
            previousStatus: existing.employmentStatus,
            newStatus: emp.employmentStatus,
            departmentId: emp.departmentId,
            designationId: emp.designationId,
          },
          performedByUserId: actor.id,
        },
      });

      return emp;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_EMPLOYMENT_UPDATED',
      entityType: 'Employee',
      entityId: id,
      branchId: updated.branchId,
      beforeJson: {
        departmentId: existing.departmentId,
        designationId: existing.designationId,
        employmentStatus: existing.employmentStatus,
      },
      afterJson: {
        departmentId: updated.departmentId,
        designationId: updated.designationId,
        employmentStatus: updated.employmentStatus,
      },
    });

    return this.sanitizeEmployeeProfile(actor, updated);
  }

  async transferEmployee(actor: AuthUserDto, id: string, dto: TransferEmployeeDto) {
    const existing = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, existing);

    if (!this.scopeService.hasOrgWideEmployeeAccess(actor)) {
      assertBranchAccess(actor, dto.newBranchId);
    }

    if (dto.newBranchId === existing.branchId) {
      throw new BadRequestException('Employee is already assigned to this branch');
    }

    const targetBranch = await this.prisma.branch.findUnique({ where: { id: dto.newBranchId } });
    if (!targetBranch) throw new BadRequestException('Invalid newBranchId');

    const effectiveFrom = new Date(dto.effectiveFrom);

    const updated = await this.prisma.$transaction(async (tx) => {
      // Close active PRIMARY branch assignment(s) without deleting history
      await tx.employeeBranchAssignment.updateMany({
        where: {
          employeeId: id,
          assignmentType: BranchAssignmentType.PRIMARY,
          status: BranchAssignmentStatus.ACTIVE,
        },
        data: {
          status: BranchAssignmentStatus.COMPLETED,
          effectiveTo: effectiveFrom,
        },
      });

      await tx.employeeBranchAssignment.create({
        data: {
          employeeId: id,
          branchId: dto.newBranchId,
          assignmentType: BranchAssignmentType.PRIMARY,
          status: BranchAssignmentStatus.ACTIVE,
          effectiveFrom,
          reason: dto.reason,
          createdByUserId: actor.id,
        },
      });

      const emp = await tx.employee.update({
        where: { id },
        data: {
          branchId: dto.newBranchId,
          departmentId: dto.newDepartmentId ?? existing.departmentId,
          designationId: dto.newDesignationId ?? existing.designationId,
          reportingManagerId:
            dto.newReportingManagerId !== undefined
              ? dto.newReportingManagerId
              : existing.reportingManagerId,
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });

      await tx.employeeEmploymentHistory.create({
        data: {
          employeeId: id,
          changeType: 'BRANCH_TRANSFER',
          previousValue: { branchId: existing.branchId, branchName: existing.branch.name },
          newValue: { branchId: targetBranch.id, branchName: targetBranch.name },
          effectiveFrom,
          reason: dto.reason,
          changedByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId: id,
          eventType: 'BRANCH_TRANSFERRED',
          title: `Transferred to ${targetBranch.name}`,
          description: `Transferred from ${existing.branch.name} to ${targetBranch.name}. Reason: ${dto.reason}`,
          effectiveDate: effectiveFrom,
          metadata: {
            previousBranchId: existing.branchId,
            newBranchId: targetBranch.id,
            reason: dto.reason,
          },
          performedByUserId: actor.id,
        },
      });

      return emp;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_TRANSFERRED',
      entityType: 'Employee',
      entityId: id,
      branchId: dto.newBranchId,
      beforeJson: { branchId: existing.branchId },
      afterJson: { branchId: dto.newBranchId, reason: dto.reason },
    });

    return this.sanitizeEmployeeProfile(actor, updated);
  }

  async archiveEmployee(actor: AuthUserDto, id: string, dto: ArchiveEmployeeDto) {
    const existing = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, existing);

    const effectiveDate = dto.effectiveDate ? new Date(dto.effectiveDate) : new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: {
          employmentStatus: EmploymentStatus.ARCHIVED,
          archivedAt: new Date(),
          archiveReason: dto.reason,
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });

      await tx.employeeEmploymentHistory.create({
        data: {
          employeeId: id,
          changeType: 'EMPLOYEE_ARCHIVED',
          previousValue: { employmentStatus: existing.employmentStatus },
          newValue: { employmentStatus: EmploymentStatus.ARCHIVED },
          effectiveFrom: effectiveDate,
          reason: dto.reason,
          changedByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId: id,
          eventType: 'EMPLOYEE_ARCHIVED',
          title: 'Employee Archived',
          description: dto.reason,
          effectiveDate,
          performedByUserId: actor.id,
        },
      });

      return emp;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ARCHIVED',
      entityType: 'Employee',
      entityId: id,
      branchId: updated.branchId,
      beforeJson: { employmentStatus: existing.employmentStatus },
      afterJson: { employmentStatus: EmploymentStatus.ARCHIVED, reason: dto.reason },
    });

    return this.sanitizeEmployeeProfile(actor, updated);
  }

  async getHistory(actor: AuthUserDto, id: string) {
    const emp = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    return this.prisma.employeeEmploymentHistory.findMany({
      where: { employeeId: id },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getTimeline(actor: AuthUserDto, id: string) {
    const emp = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    return this.prisma.employeeLifecycleEvent.findMany({
      where: { employeeId: id },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async getBranchAssignments(actor: AuthUserDto, id: string) {
    const emp = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    return this.prisma.employeeBranchAssignment.findMany({
      where: { employeeId: id },
      include: { branch: { select: { id: true, code: true, name: true } } },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
    });
  }

  // Self-Service
  async getMyProfile(actor: AuthUserDto) {
    if (!actor.employeeId) {
      throw new NotFoundException('No employee profile linked to your user account');
    }
    const emp = await this.loadEmployeeOrThrow(actor.employeeId);
    return this.sanitizeEmployeeProfile(actor, emp, true);
  }

  async updateMyProfile(actor: AuthUserDto, dto: UpdateSelfProfileDto) {
    if (!actor.employeeId) {
      throw new NotFoundException('No employee profile linked to your user account');
    }
    const existing = await this.loadEmployeeOrThrow(actor.employeeId);

    // Strictly only permitted contact fields; employment/branch/code fields cannot be modified
    const updated = await this.prisma.employee.update({
      where: { id: actor.employeeId },
      data: {
        personalEmail:
          dto.personalEmail !== undefined
            ? dto.personalEmail?.trim().toLowerCase() || null
            : existing.personalEmail,
        mobileNumber: dto.mobileNumber !== undefined ? dto.mobileNumber : existing.mobileNumber,
        alternateMobileNumber:
          dto.alternateMobileNumber !== undefined
            ? dto.alternateMobileNumber
            : existing.alternateMobileNumber,
        currentAddress: dto.currentAddress !== undefined ? dto.currentAddress : existing.currentAddress,
        permanentAddress:
          dto.permanentAddress !== undefined ? dto.permanentAddress : existing.permanentAddress,
        emergencyContactName:
          dto.emergencyContactName !== undefined
            ? dto.emergencyContactName
            : existing.emergencyContactName,
        emergencyContactRelationship:
          dto.emergencyContactRelationship !== undefined
            ? dto.emergencyContactRelationship
            : existing.emergencyContactRelationship,
        emergencyContactNumber:
          dto.emergencyContactNumber !== undefined
            ? dto.emergencyContactNumber
            : existing.emergencyContactNumber,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        designation: { select: { id: true, code: true, title: true } },
        reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        sensitiveInfo: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_SELF_PROFILE_UPDATED',
      entityType: 'Employee',
      entityId: actor.employeeId,
      branchId: updated.branchId,
      afterJson: dto,
    });

    return this.sanitizeEmployeeProfile(actor, updated, true);
  }

  async listManagerOptions(actor: AuthUserDto, search?: string, excludeEmployeeId?: string) {
    const scopeWhere = await this.scopeService.buildScopeWhere(actor);
    const filters: Prisma.EmployeeWhereInput[] = [
      scopeWhere,
      { employmentStatus: { notIn: INACTIVE_STATUSES } },
    ];
    if (excludeEmployeeId) {
      filters.push({ id: { not: excludeEmployeeId } });
    }
    if (search?.trim()) {
      const term = search.trim();
      filters.push({
        OR: [
          { displayName: { contains: term, mode: 'insensitive' } },
          { employeeCode: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    const rows = await this.prisma.employee.findMany({
      where: { AND: filters },
      take: 50,
      orderBy: { displayName: 'asc' },
      select: {
        id: true,
        employeeCode: true,
        displayName: true,
        designation: { select: { title: true } },
        department: { select: { name: true } },
        branch: { select: { name: true } },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      employeeCode: r.employeeCode,
      displayName: r.displayName,
      designationTitle: r.designation.title,
      departmentName: r.department.name,
      branchName: r.branch.name,
    }));
  }

  private async validateReportingManager(
    actor: AuthUserDto,
    employeeId: string | null,
    newManagerId: string,
  ) {
    if (employeeId && newManagerId === employeeId) {
      throw new BadRequestException('An employee cannot be their own reporting manager');
    }

    const manager = await this.prisma.employee.findUnique({
      where: { id: newManagerId },
      select: {
        id: true,
        branchId: true,
        departmentId: true,
        reportingManagerId: true,
        employmentStatus: true,
      },
    });
    if (!manager) {
      throw new BadRequestException('Selected reporting manager does not exist');
    }
    if (INACTIVE_STATUSES.includes(manager.employmentStatus)) {
      throw new BadRequestException('Inactive or archived employees cannot be assigned as reporting managers');
    }

    await this.scopeService.assertCanAccessEmployee(actor, manager);

    if (employeeId) {
      // Walk up the reporting chain from newManagerId to detect cycles
      const visited = new Set<string>([newManagerId]);
      let cursor: string | null = manager.reportingManagerId;
      while (cursor) {
        if (cursor === employeeId) {
          throw new BadRequestException('Circular reporting hierarchy is not allowed');
        }
        if (visited.has(cursor)) break;
        visited.add(cursor);
        const parent = await this.prisma.employee.findUnique({
          where: { id: cursor },
          select: { reportingManagerId: true },
        });
        cursor = parent?.reportingManagerId ?? null;
      }
    }

    return manager;
  }

  async changeReportingManager(actor: AuthUserDto, id: string, dto: ChangeReportingManagerDto) {
    const existing = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, existing);

    const nextManagerId = dto.newManagerId ?? null;
    if (nextManagerId === existing.reportingManagerId) {
      throw new BadRequestException('Selected reporting manager is already assigned');
    }

    let newManagerSummary: { displayName: string; employeeCode: string } | null = null;
    if (nextManagerId) {
      await this.validateReportingManager(actor, id, nextManagerId);
      const m = await this.prisma.employee.findUnique({
        where: { id: nextManagerId },
        select: { displayName: true, employeeCode: true },
      });
      newManagerSummary = m;
    }

    const effectiveDate = new Date(dto.effectiveDate);

    const updated = await this.prisma.$transaction(async (tx) => {
      const emp = await tx.employee.update({
        where: { id },
        data: { reportingManagerId: nextManagerId },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          department: { select: { id: true, code: true, name: true } },
          designation: { select: { id: true, code: true, title: true } },
          reportingManager: { select: { id: true, employeeCode: true, displayName: true } },
        },
      });

      await tx.employeeReportingHistory.create({
        data: {
          employeeId: id,
          previousManagerId: existing.reportingManagerId,
          newManagerId: nextManagerId,
          effectiveDate,
          reason: dto.reason?.trim() || null,
          changedByUserId: actor.id,
        },
      });

      await tx.employeeEmploymentHistory.create({
        data: {
          employeeId: id,
          changeType: 'REPORTING_MANAGER_CHANGED',
          previousValue: existing.reportingManager
            ? {
                reportingManagerId: existing.reportingManager.id,
                displayName: existing.reportingManager.displayName,
              }
            : Prisma.JsonNull,
          newValue: newManagerSummary
            ? { reportingManagerId: nextManagerId, displayName: newManagerSummary.displayName }
            : Prisma.JsonNull,
          effectiveFrom: effectiveDate,
          reason: dto.reason?.trim() || 'Reporting manager updated',
          changedByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId: id,
          eventType: 'REPORTING_MANAGER_CHANGED',
          title: newManagerSummary
            ? `Reporting Manager Changed to ${newManagerSummary.displayName}`
            : 'Reporting Manager Unassigned',
          description: dto.reason?.trim() || 'Reporting hierarchy updated',
          effectiveDate,
          metadata: {
            previousManagerId: existing.reportingManagerId,
            newManagerId: nextManagerId,
          },
          performedByUserId: actor.id,
        },
      });

      return emp;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_REPORTING_MANAGER_CHANGED',
      entityType: 'Employee',
      entityId: id,
      branchId: updated.branchId,
      beforeJson: { reportingManagerId: existing.reportingManagerId },
      afterJson: { reportingManagerId: nextManagerId, effectiveDate: dto.effectiveDate, reason: dto.reason },
    });

    return this.sanitizeEmployeeProfile(actor, updated);
  }

  async getReportingHistory(actor: AuthUserDto, id: string) {
    const emp = await this.loadEmployeeOrThrow(id);
    await this.scopeService.assertCanAccessEmployee(actor, emp);

    return this.prisma.employeeReportingHistory.findMany({
      where: { employeeId: id },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        previousManager: { select: { id: true, employeeCode: true, displayName: true } },
        newManager: { select: { id: true, employeeCode: true, displayName: true } },
        changedBy: { select: { id: true, fullName: true } },
      },
    });
  }
}
