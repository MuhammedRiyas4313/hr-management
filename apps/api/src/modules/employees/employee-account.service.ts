import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuthUserDto,
  EmployeeAccountAccessDto,
  EmployeeEffectiveAccessDto,
  ProvisionAccountResponseDto,
  RoleCode,
} from '@hrms/shared';
import { UserAccountStatus, UserPermissionEffect } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import { EmailService } from '../../common/email/email.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AccessDelegationService } from '../users/access-delegation.service';
import { UpdateEmployeeAccessDto } from './dto/employee.dto';
import { EmployeeScopeService } from './employee-scope.helper';

const INVITATION_TTL_HOURS = 24;

@Injectable()
export class EmployeeAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: EmployeeScopeService,
    private readonly emailService: EmailService,
    private readonly auditService: AuditService,
    private readonly delegationService: AccessDelegationService,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private getInvitationStatus(inv: {
    usedAt: Date | null;
    revokedAt: Date | null;
    expiresAt: Date;
  }): 'PENDING' | 'USED' | 'REVOKED' | 'EXPIRED' {
    if (inv.usedAt) return 'USED';
    if (inv.revokedAt) return 'REVOKED';
    if (inv.expiresAt <= new Date()) return 'EXPIRED';
    return 'PENDING';
  }

  private async loadScopedEmployee(actor: AuthUserDto, employeeId: string) {
    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        user: {
          include: {
            userRoles: { include: { role: { select: { code: true } } } },
          },
        },
        invitations: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    await this.scopeService.assertCanAccessEmployee(actor, emp);
    return emp;
  }

  private formatAccountAccess(emp: any): EmployeeAccountAccessDto {
    const latestInv = emp.invitations?.[0] ?? null;
    return {
      employeeId: emp.id,
      officialEmail: emp.officialEmail,
      hasUserAccount: Boolean(emp.userId && emp.user),
      userId: emp.userId ?? null,
      accountStatus: emp.user?.accountStatus ?? null,
      roles: emp.user?.userRoles?.map((ur: any) => ur.role.code) ?? [],
      activatedAt: emp.user?.activatedAt?.toISOString() ?? null,
      suspendedAt: emp.user?.suspendedAt?.toISOString() ?? null,
      lastLoginAt: emp.user?.lastLoginAt?.toISOString() ?? null,
      latestInvitation: latestInv
        ? {
            id: latestInv.id,
            status: this.getInvitationStatus(latestInv),
            sentAt: latestInv.createdAt.toISOString(),
            expiresAt: latestInv.expiresAt.toISOString(),
            usedAt: latestInv.usedAt?.toISOString() ?? null,
            revokedAt: latestInv.revokedAt?.toISOString() ?? null,
          }
        : null,
    };
  }

  async getAccountAccess(actor: AuthUserDto, employeeId: string): Promise<EmployeeAccountAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    return this.formatAccountAccess(emp);
  }

  async provisionAccount(actor: AuthUserDto, employeeId: string): Promise<ProvisionAccountResponseDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);

    if (emp.userId) {
      throw new ConflictException('Employee already has a linked user login account');
    }

    const officialEmail = emp.officialEmail?.trim().toLowerCase();
    if (!officialEmail) {
      throw new BadRequestException('Employee must have an officialEmail before provisioning a login account');
    }

    const existingEmailUser = await this.prisma.user.findUnique({ where: { email: officialEmail } });
    if (existingEmailUser) {
      throw new ConflictException(`A user account with email ${officialEmail} already exists`);
    }

    const employeeRole = await this.prisma.role.findUnique({ where: { code: RoleCode.EMPLOYEE } });
    if (!employeeRole) {
      throw new BadRequestException('EMPLOYEE role not configured. Run database seed.');
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);

    // Unusable placeholder hash until user activates and sets their own Argon2id password
    const unusablePasswordSentinel = `PENDING_${randomBytes(32).toString('hex')}`;

    const result = await this.prisma.$transaction(async (tx) => {
      // Re-check inside transaction to prevent race conditions
      const freshEmp = await tx.employee.findUniqueOrThrow({ where: { id: employeeId } });
      if (freshEmp.userId) {
        throw new ConflictException('Employee already has a linked user login account');
      }

      const user = await tx.user.create({
        data: {
          email: officialEmail,
          passwordHash: unusablePasswordSentinel,
          fullName: emp.displayName,
          isActive: false,
          accountStatus: UserAccountStatus.PENDING_ACTIVATION,
          mustChangePassword: false,
          primaryBranchId: emp.branchId,
          userRoles: { create: { roleId: employeeRole.id } },
        },
      });

      await tx.employee.update({
        where: { id: employeeId },
        data: { userId: user.id },
      });

      const invitation = await tx.employeeInvitation.create({
        data: {
          userId: user.id,
          employeeId,
          tokenHash,
          expiresAt,
          createdByUserId: actor.id,
        },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId,
          eventType: 'ACCOUNT_PROVISIONED',
          title: 'Login Account Provisioned',
          description: `Login account provisioned for ${officialEmail} and activation invitation generated.`,
          effectiveDate: new Date(),
          metadata: { userId: user.id, invitationId: invitation.id },
          performedByUserId: actor.id,
        },
      });

      return { user, invitation };
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ACCOUNT_PROVISIONED',
      entityType: 'Employee',
      entityId: employeeId,
      branchId: emp.branchId,
      afterJson: {
        userId: result.user.id,
        email: officialEmail,
        accountStatus: UserAccountStatus.PENDING_ACTIVATION,
        invitationId: result.invitation.id,
      },
    });

    const emailResult = await this.emailService.sendEmployeeInvitation({
      toEmail: officialEmail,
      employeeName: emp.displayName,
      employeeCode: emp.employeeCode,
      rawToken,
      expiresAt,
    });

    const updatedEmp = await this.loadScopedEmployee(actor, employeeId);
    return {
      accountAccess: this.formatAccountAccess(updatedEmp),
      emailSent: emailResult.delivered,
      devInvitationPreview: emailResult.activationUrl
        ? {
            activationUrl: emailResult.activationUrl,
            expiresAt: expiresAt.toISOString(),
            note: 'SMTP is not configured. Use this development-only link to test account activation.',
          }
        : undefined,
    };
  }

  async resendInvitation(actor: AuthUserDto, employeeId: string): Promise<ProvisionAccountResponseDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId || !emp.user) {
      throw new BadRequestException('Employee does not have a provisioned user account');
    }
    if (emp.user.accountStatus !== UserAccountStatus.PENDING_ACTIVATION) {
      throw new BadRequestException('Invitations can only be resent for accounts pending activation');
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);

    const invitation = await this.prisma.$transaction(async (tx) => {
      await tx.employeeInvitation.updateMany({
        where: { employeeId, usedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return tx.employeeInvitation.create({
        data: {
          userId: emp.userId!,
          employeeId,
          tokenHash,
          expiresAt,
          createdByUserId: actor.id,
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_INVITATION_RESENT',
      entityType: 'EmployeeInvitation',
      entityId: invitation.id,
      branchId: emp.branchId,
      afterJson: { employeeId, userId: emp.userId },
    });

    const emailResult = await this.emailService.sendEmployeeInvitation({
      toEmail: emp.user.email,
      employeeName: emp.displayName,
      employeeCode: emp.employeeCode,
      rawToken,
      expiresAt,
    });

    const updatedEmp = await this.loadScopedEmployee(actor, employeeId);
    return {
      accountAccess: this.formatAccountAccess(updatedEmp),
      emailSent: emailResult.delivered,
      devInvitationPreview: emailResult.activationUrl
        ? {
            activationUrl: emailResult.activationUrl,
            expiresAt: expiresAt.toISOString(),
            note: 'SMTP is not configured. Use this development-only link to test account activation.',
          }
        : undefined,
    };
  }

  async revokeInvitation(actor: AuthUserDto, employeeId: string): Promise<EmployeeAccountAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId) {
      throw new BadRequestException('Employee does not have a provisioned user account');
    }

    await this.prisma.employeeInvitation.updateMany({
      where: { employeeId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_INVITATION_REVOKED',
      entityType: 'Employee',
      entityId: employeeId,
      branchId: emp.branchId,
    });

    const updatedEmp = await this.loadScopedEmployee(actor, employeeId);
    return this.formatAccountAccess(updatedEmp);
  }

  async suspendAccount(actor: AuthUserDto, employeeId: string): Promise<EmployeeAccountAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId || !emp.user) {
      throw new BadRequestException('Employee does not have a linked user account');
    }
    if (emp.userId === actor.id) {
      throw new BadRequestException('You cannot suspend your own account');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: emp.userId! },
        data: {
          accountStatus: UserAccountStatus.SUSPENDED,
          isActive: false,
          suspendedAt: new Date(),
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId: emp.userId!, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ACCOUNT_SUSPENDED',
      entityType: 'User',
      entityId: emp.userId,
      branchId: emp.branchId,
      afterJson: { employeeId, accountStatus: UserAccountStatus.SUSPENDED },
    });

    const updatedEmp = await this.loadScopedEmployee(actor, employeeId);
    return this.formatAccountAccess(updatedEmp);
  }

  async reactivateAccount(actor: AuthUserDto, employeeId: string): Promise<EmployeeAccountAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId || !emp.user) {
      throw new BadRequestException('Employee does not have a linked user account');
    }
    if (emp.user.accountStatus === UserAccountStatus.PENDING_ACTIVATION) {
      throw new BadRequestException('Pending accounts must be activated by the employee via invitation');
    }

    await this.prisma.user.update({
      where: { id: emp.userId },
      data: {
        accountStatus: UserAccountStatus.ACTIVE,
        isActive: true,
        suspendedAt: null,
        activatedAt: emp.user.activatedAt ?? new Date(),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ACCOUNT_REACTIVATED',
      entityType: 'User',
      entityId: emp.userId,
      branchId: emp.branchId,
      afterJson: { employeeId, accountStatus: UserAccountStatus.ACTIVE },
    });

    const updatedEmp = await this.loadScopedEmployee(actor, employeeId);
    return this.formatAccountAccess(updatedEmp);
  }

  async getEmployeeAccess(actor: AuthUserDto, employeeId: string): Promise<EmployeeEffectiveAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId || !emp.user) {
      return {
        employeeId: emp.id,
        userId: null,
        roleCodes: [],
        inheritedPermissionCodes: [],
        additionalGrantCodes: [],
        explicitDenyCodes: [],
        effectivePermissionCodes: [],
        lastUpdatedAt: null,
        lastUpdatedBy: null,
      };
    }

    const userWithAccess = await this.prisma.user.findUniqueOrThrow({
      where: { id: emp.userId },
      include: {
        userRoles: {
          include: {
            role: { include: { rolePermissions: { include: { permission: true } } } },
          },
        },
        userPermissions: {
          include: {
            permission: { select: { code: true } },
            grantedBy: { select: { fullName: true } },
          },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });

    const roleCodes = userWithAccess.userRoles.map((ur) => ur.role.code);
    const inheritedSet = new Set<string>();
    for (const ur of userWithAccess.userRoles) {
      for (const rp of ur.role.rolePermissions) {
        inheritedSet.add(rp.permission.code);
      }
    }

    const additionalGrantCodes: string[] = [];
    const explicitDenyCodes: string[] = [];
    const effectiveSet = new Set<string>(inheritedSet);

    for (const up of userWithAccess.userPermissions) {
      if (up.effect === UserPermissionEffect.GRANT) {
        additionalGrantCodes.push(up.permission.code);
        effectiveSet.add(up.permission.code);
      } else {
        explicitDenyCodes.push(up.permission.code);
        effectiveSet.delete(up.permission.code);
      }
    }

    const latestPermChange = userWithAccess.userPermissions[0] ?? null;

    return {
      employeeId: emp.id,
      userId: emp.userId,
      roleCodes,
      inheritedPermissionCodes: Array.from(inheritedSet),
      additionalGrantCodes,
      explicitDenyCodes,
      effectivePermissionCodes: Array.from(effectiveSet),
      lastUpdatedAt: latestPermChange?.updatedAt.toISOString() ?? null,
      lastUpdatedBy: latestPermChange?.grantedBy?.fullName ?? null,
    };
  }

  async updateEmployeeAccess(
    actor: AuthUserDto,
    employeeId: string,
    dto: UpdateEmployeeAccessDto,
  ): Promise<EmployeeEffectiveAccessDto> {
    const emp = await this.loadScopedEmployee(actor, employeeId);
    if (!emp.userId || !emp.user) {
      throw new BadRequestException('Employee does not have a provisioned user account');
    }
    if (emp.userId === actor.id) {
      throw new BadRequestException('You cannot modify your own roles or permissions');
    }

    const additional = dto.additionalPermissionCodes ?? [];
    const denied = dto.deniedPermissionCodes ?? [];

    const resolved = await this.delegationService.validateAndResolveDelegation(
      actor,
      [dto.roleCode],
      additional,
      denied,
    );

    const beforeAccess = await this.getEmployeeAccess(actor, employeeId);

    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: emp.userId! } });
      await tx.userRole.createMany({
        data: resolved.roles.map((r) => ({ userId: emp.userId!, roleId: r.id })),
      });

      await tx.userPermission.deleteMany({ where: { userId: emp.userId! } });
      const rows = [
        ...resolved.grantPermissions.map((p) => ({
          userId: emp.userId!,
          permissionId: p.id,
          effect: UserPermissionEffect.GRANT,
          grantedByUserId: actor.id,
          reason: dto.reason?.trim() || 'Access updated by HR',
        })),
        ...resolved.denyPermissions.map((p) => ({
          userId: emp.userId!,
          permissionId: p.id,
          effect: UserPermissionEffect.DENY,
          grantedByUserId: actor.id,
          reason: dto.reason?.trim() || 'Explicit denial by HR',
        })),
      ];
      if (rows.length > 0) {
        await tx.userPermission.createMany({ data: rows });
      }

      // Revoke active refresh tokens so removed permissions cannot persist across token refresh
      await tx.refreshToken.updateMany({
        where: { userId: emp.userId!, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ACCESS_UPDATED',
      entityType: 'User',
      entityId: emp.userId,
      branchId: emp.branchId,
      beforeJson: {
        roleCodes: beforeAccess.roleCodes,
        additionalGrantCodes: beforeAccess.additionalGrantCodes,
        explicitDenyCodes: beforeAccess.explicitDenyCodes,
      },
      afterJson: {
        roleCode: dto.roleCode,
        additionalPermissionCodes: additional,
        deniedPermissionCodes: denied,
        reason: dto.reason,
      },
    });

    return this.getEmployeeAccess(actor, employeeId);
  }
}
