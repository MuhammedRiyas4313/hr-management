import { ForbiddenException } from '@nestjs/common';
import { AccessScope, AuthUserDto, PermissionCode, RoleCode } from '@hrms/shared';
import { AccessDelegationService } from './access-delegation.service';

function makeActor(
  roleCode: RoleCode,
  permissions: string[],
  scope: AccessScope = AccessScope.ORGANIZATION,
): AuthUserDto {
  return {
    id: 'actor-1',
    email: 'actor@company.com',
    fullName: 'Actor',
    isActive: true,
    mustChangePassword: false,
    employeeId: null,
    primaryBranchId: null,
    permittedBranchIds: [],
    permittedDepartmentIds: [],
    roles: [{ code: roleCode, name: roleCode, scope }],
    permissions,
    effectiveScope: scope,
  };
}

describe('AccessDelegationService', () => {
  const svc = new AccessDelegationService({} as any);

  it('allows SUPER_ADMIN to assign any role and grant any permission', () => {
    const superAdmin = makeActor(RoleCode.SUPER_ADMIN, [PermissionCode.ROLES_MANAGE]);
    expect(svc.canAssignRole(superAdmin, RoleCode.SUPER_ADMIN)).toBe(true);
    expect(svc.canAssignRole(superAdmin, RoleCode.HR_ADMIN)).toBe(true);
    expect(svc.canGrantPermission(superAdmin, PermissionCode.ROLES_MANAGE)).toBe(true);
  });

  it('prevents HR_ADMIN from assigning SUPER_ADMIN or delegating ROLES_MANAGE', () => {
    const hrAdmin = makeActor(RoleCode.HR_ADMIN, [
      PermissionCode.EMPLOYEE_ACCESS_MANAGE,
      PermissionCode.EMPLOYEE_VIEW,
      PermissionCode.ROLES_MANAGE,
    ]);
    expect(svc.canAssignRole(hrAdmin, RoleCode.SUPER_ADMIN)).toBe(false);
    expect(svc.canAssignRole(hrAdmin, RoleCode.HR_EXECUTIVE)).toBe(true);
    expect(svc.canGrantPermission(hrAdmin, PermissionCode.ROLES_MANAGE)).toBe(false);
    expect(svc.canGrantPermission(hrAdmin, PermissionCode.EMPLOYEE_VIEW)).toBe(true);
  });

  it('restricts HR_EXECUTIVE to its allowlist of roles and permissions', () => {
    const hrExec = makeActor(
      RoleCode.HR_EXECUTIVE,
      [
        PermissionCode.EMPLOYEE_ACCESS_MANAGE,
        PermissionCode.EMPLOYEE_VIEW,
        PermissionCode.EMPLOYEE_TRANSFER,
      ],
      AccessScope.BRANCH,
    );
    expect(svc.canAssignRole(hrExec, RoleCode.EMPLOYEE)).toBe(true);
    expect(svc.canAssignRole(hrExec, RoleCode.HR_ADMIN)).toBe(false);
    expect(svc.canGrantPermission(hrExec, PermissionCode.EMPLOYEE_VIEW)).toBe(true);
    expect(svc.canGrantPermission(hrExec, PermissionCode.EMPLOYEE_TRANSFER)).toBe(false);
  });

  it('throws ForbiddenException in validateAndResolveDelegation for unauthorized role', async () => {
    const mockPrisma: any = {
      role: { findMany: jest.fn().mockResolvedValue([{ id: 'r1', code: RoleCode.SUPER_ADMIN }]) },
      permission: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svcWithDb = new AccessDelegationService(mockPrisma);
    const hrAdmin = makeActor(RoleCode.HR_ADMIN, [PermissionCode.EMPLOYEE_ACCESS_MANAGE]);

    await expect(
      svcWithDb.validateAndResolveDelegation(hrAdmin, [RoleCode.SUPER_ADMIN], []),
    ).rejects.toThrow(ForbiddenException);
  });
});
