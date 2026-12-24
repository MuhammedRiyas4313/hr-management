import { ForbiddenException, Injectable, BadRequestException } from '@nestjs/common';
import {
  AssignableRoleDto,
  AuthUserDto,
  GrantablePermissionDto,
  PermissionCode,
  RoleCode,
} from '@hrms/shared';
import { PrismaService } from '../../common/prisma/prisma.service';

const MODULE_GROUP_LABELS: Record<string, string> = {
  employees: 'Employee Management',
  'employee-accounts': 'Employee Account Access',
  branches: 'Organization Management',
  departments: 'Organization Management',
  designations: 'Organization Management',
  shifts: 'Organization Management',
  holidays: 'Organization Management',
  onboarding: 'Onboarding',
  'self-service': 'Self-Service',
  auth: 'System Administration',
  audit: 'System Administration',
};

const RESTRICTED_ADMIN_PERMISSIONS = new Set<string>([
  PermissionCode.ROLES_MANAGE,
  PermissionCode.USERS_MANAGE,
  PermissionCode.AUDIT_READ,
]);

const HR_EXECUTIVE_ASSIGNABLE_ROLES = new Set<string>([
  RoleCode.EMPLOYEE,
  RoleCode.REPORTING_MANAGER,
  RoleCode.DEPARTMENT_HEAD,
]);

const HR_EXECUTIVE_GRANTABLE_ALLOWLIST = new Set<string>([
  PermissionCode.EMPLOYEE_VIEW,
  PermissionCode.EMPLOYEE_VIEW_PERSONAL,
  PermissionCode.EMPLOYEE_VIEW_HISTORY,
  PermissionCode.EMPLOYEE_ONBOARDING_VIEW,
  PermissionCode.EMPLOYEE_SELF_VIEW,
  PermissionCode.EMPLOYEE_SELF_UPDATE,
  PermissionCode.BRANCHES_READ,
  PermissionCode.DEPARTMENTS_READ,
  PermissionCode.DESIGNATIONS_READ,
  PermissionCode.SHIFTS_READ,
  PermissionCode.HOLIDAYS_READ,
]);

@Injectable()
export class AccessDelegationService {
  constructor(private readonly prisma: PrismaService) {}

  private isSuperAdmin(actor: AuthUserDto): boolean {
    return actor.roles.some((r) => r.code === RoleCode.SUPER_ADMIN);
  }

  private isHrAdmin(actor: AuthUserDto): boolean {
    return (
      actor.roles.some((r) => r.code === RoleCode.HR_ADMIN) &&
      (actor.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE) ||
        actor.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION))
    );
  }

  private isHrExecutive(actor: AuthUserDto): boolean {
    return (
      actor.roles.some((r) => r.code === RoleCode.HR_EXECUTIVE) &&
      (actor.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE) ||
        actor.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION))
    );
  }

  canAssignRole(actor: AuthUserDto, roleCode: string): boolean {
    if (this.isSuperAdmin(actor)) return true;
    if (roleCode === RoleCode.SUPER_ADMIN) return false;
    if (this.isHrAdmin(actor)) return true;
    if (this.isHrExecutive(actor)) return HR_EXECUTIVE_ASSIGNABLE_ROLES.has(roleCode);
    return false;
  }

  canGrantPermission(actor: AuthUserDto, permissionCode: string): boolean {
    if (this.isSuperAdmin(actor)) return true;
    if (!actor.permissions.includes(permissionCode)) return false;
    if (RESTRICTED_ADMIN_PERMISSIONS.has(permissionCode)) return false;

    if (this.isHrAdmin(actor)) return true;
    if (this.isHrExecutive(actor)) return HR_EXECUTIVE_GRANTABLE_ALLOWLIST.has(permissionCode);
    return false;
  }

  async listAssignableRoles(actor: AuthUserDto): Promise<AssignableRoleDto[]> {
    const roles = await this.prisma.role.findMany({
      orderBy: { code: 'asc' },
      include: {
        rolePermissions: { include: { permission: { select: { code: true } } } },
      },
    });

    return roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      scope: r.scope,
      assignable: this.canAssignRole(actor, r.code),
      permissionCodes: r.rolePermissions.map((rp) => rp.permission.code),
    }));
  }

  async listGrantablePermissions(actor: AuthUserDto): Promise<GrantablePermissionDto[]> {
    const perms = await this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });

    return perms.map((p) => ({
      id: p.id,
      code: p.code,
      module: p.module,
      groupLabel: MODULE_GROUP_LABELS[p.module] ?? 'General',
      description: p.description,
      grantable: this.canGrantPermission(actor, p.code),
    }));
  }

  async validateAndResolveDelegation(
    actor: AuthUserDto,
    roleCodes: string[],
    grantPermissionCodes: string[] = [],
    denyPermissionCodes: string[] = [],
  ) {
    if (roleCodes.length === 0) {
      throw new BadRequestException('At least one roleCode is required');
    }

    const roles = await this.prisma.role.findMany({ where: { code: { in: roleCodes } } });
    if (roles.length !== roleCodes.length) {
      throw new BadRequestException('One or more selected roles do not exist');
    }

    for (const r of roles) {
      if (!this.canAssignRole(actor, r.code)) {
        throw new ForbiddenException(`You are not authorized to assign the role ${r.code}`);
      }
    }

    const allPermCodes = Array.from(new Set([...grantPermissionCodes, ...denyPermissionCodes]));
    const permissions =
      allPermCodes.length > 0
        ? await this.prisma.permission.findMany({ where: { code: { in: allPermCodes } } })
        : [];

    if (permissions.length !== allPermCodes.length) {
      throw new BadRequestException('One or more selected permissions do not exist');
    }

    for (const code of allPermCodes) {
      if (!this.canGrantPermission(actor, code)) {
        throw new ForbiddenException(`You are not authorized to delegate permission ${code}`);
      }
    }

    const permByCode = new Map(permissions.map((p) => [p.code, p]));
    return {
      roles,
      grantPermissions: grantPermissionCodes.map((c) => permByCode.get(c)!),
      denyPermissions: denyPermissionCodes.map((c) => permByCode.get(c)!),
    };
  }
}
