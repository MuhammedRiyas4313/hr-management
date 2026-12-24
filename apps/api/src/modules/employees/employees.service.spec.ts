import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AccessScope, AuthUserDto, PermissionCode, RoleCode } from '@hrms/shared';
import { EmployeeCodeService } from './employee-code.service';
import { EmployeeScopeService } from './employee-scope.helper';
import { EmployeesService } from './employees.service';

function makeActor(overrides: Partial<AuthUserDto> = {}): AuthUserDto {
  return {
    id: 'user-hr-1',
    email: 'hr@company.com',
    fullName: 'HR Exec',
    isActive: true,
    mustChangePassword: false,
    employeeId: null,
    primaryBranchId: 'branch-a',
    permittedBranchIds: ['branch-a'],
    permittedDepartmentIds: [],
    roles: [{ code: RoleCode.HR_EXECUTIVE, name: 'HR Executive', scope: AccessScope.BRANCH }],
    permissions: [
      PermissionCode.EMPLOYEE_VIEW,
      PermissionCode.EMPLOYEE_CREATE,
      PermissionCode.EMPLOYEE_UPDATE,
      PermissionCode.EMPLOYEE_MANAGE_EMPLOYMENT,
      PermissionCode.EMPLOYEE_TRANSFER,
    ],
    effectiveScope: AccessScope.BRANCH,
    ...overrides,
  };
}

describe('EmployeeCodeService & EmployeeScopeService & EmployeesService', () => {
  it('generates formatted employee codes atomically via sequence upsert', async () => {
    const tx: any = {
      employeeCodeSequence: {
        upsert: jest.fn().mockResolvedValueOnce({ year: 2026, lastSeq: 1 }).mockResolvedValueOnce({ year: 2026, lastSeq: 2 }),
      },
    };
    const svc = new EmployeeCodeService({} as any);
    expect(await svc.generateNextCode(tx, 2026)).toBe('EMP-2026-0001');
    expect(await svc.generateNextCode(tx, 2026)).toBe('EMP-2026-0002');
  });

  it('prevents IDOR by blocking branch-scoped user from accessing another branch employee', async () => {
    const scopeSvc = new EmployeeScopeService({} as any);
    const actor = makeActor({ effectiveScope: AccessScope.BRANCH, permittedBranchIds: ['branch-a'] });

    await expect(
      scopeSvc.assertCanAccessEmployee(actor, {
        id: 'emp-2',
        branchId: 'branch-b',
        departmentId: 'dept-1',
        reportingManagerId: null,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects setting an employee as their own reporting manager', async () => {
    const mockPrisma: any = {
      employee: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'emp-1',
          branchId: 'branch-a',
          departmentId: 'dept-1',
          reportingManagerId: null,
          branch: { id: 'branch-a', code: 'A', name: 'Branch A' },
          department: { id: 'dept-1', code: 'ENG', name: 'Engineering' },
          designation: { id: 'desig-1', code: 'SWE', title: 'Engineer' },
          reportingManager: null,
          sensitiveInfo: null,
        }),
      },
    };
    const scopeSvc = new EmployeeScopeService(mockPrisma);
    const svc = new EmployeesService(
      mockPrisma,
      { log: jest.fn() } as any,
      new EmployeeCodeService(mockPrisma),
      scopeSvc,
      {} as any,
      {} as any,
    );

    await expect(
      svc.updateEmployment(makeActor(), 'emp-1', { reportingManagerId: 'emp-1' }),
    ).rejects.toThrow(BadRequestException);
  });
});
