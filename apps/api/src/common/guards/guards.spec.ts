import { ForbiddenException } from '@nestjs/common';
import { AccessScope, AuthUserDto, PermissionCode, RoleCode } from '@hrms/shared';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { BranchScopeGuard, assertBranchAccess } from './branch-scope.guard';

function makeUser(overrides: Partial<AuthUserDto> = {}): AuthUserDto {
  return {
    id: 'user-1',
    email: 'user@company.com',
    fullName: 'Test User',
    isActive: true,
    mustChangePassword: false,
    employeeId: null,
    primaryBranchId: 'branch-1',
    permittedBranchIds: ['branch-1'],
    permittedDepartmentIds: [],
    roles: [{ code: RoleCode.BRANCH_ADMIN, name: 'Branch Admin', scope: AccessScope.BRANCH }],
    permissions: [PermissionCode.BRANCHES_READ, PermissionCode.SHIFTS_MANAGE],
    effectiveScope: AccessScope.BRANCH,
    ...overrides,
  };
}

describe('PermissionsGuard & BranchScopeGuard', () => {
  it('blocks access when mustChangePassword is true and route is not exempted', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValueOnce(false).mockReturnValueOnce([]),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: makeUser({ mustChangePassword: true }) }),
      }),
    } as any;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows access when mustChangePassword is true and route allows pending password change', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValueOnce(true).mockReturnValueOnce([]),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: makeUser({ mustChangePassword: true }) }),
      }),
    } as any;

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('denies BRANCH_ADMIN access to an unpermitted branch', () => {
    const user = makeUser({ effectiveScope: AccessScope.BRANCH, permittedBranchIds: ['branch-1'] });
    expect(() => assertBranchAccess(user, 'branch-2')).toThrow(ForbiddenException);
  });

  it('allows ORGANIZATION scope access to any branch', () => {
    const user = makeUser({ effectiveScope: AccessScope.ORGANIZATION, permittedBranchIds: [] });
    expect(() => assertBranchAccess(user, 'branch-999')).not.toThrow();

    const guard = new BranchScopeGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ user, params: { branchId: 'branch-999' } }),
      }),
    } as any;
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
