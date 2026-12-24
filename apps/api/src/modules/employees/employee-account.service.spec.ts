import { BadRequestException, ConflictException } from '@nestjs/common';
import { AccessScope, AuthUserDto, PermissionCode, RoleCode } from '@hrms/shared';
import { UserAccountStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { EmployeeAccountService } from './employee-account.service';
import { EmployeeScopeService } from './employee-scope.helper';

function makeHrActor(): AuthUserDto {
  return {
    id: 'hr-1',
    email: 'hr@company.com',
    fullName: 'HR Admin',
    isActive: true,
    mustChangePassword: false,
    employeeId: null,
    primaryBranchId: null,
    permittedBranchIds: [],
    permittedDepartmentIds: [],
    roles: [{ code: RoleCode.HR_ADMIN, name: 'HR Admin', scope: AccessScope.ORGANIZATION }],
    permissions: [
      PermissionCode.EMPLOYEE_ACCOUNT_VIEW,
      PermissionCode.EMPLOYEE_ACCOUNT_PROVISION,
      PermissionCode.EMPLOYEE_ACCOUNT_RESEND_INVITATION,
    ],
    effectiveScope: AccessScope.ORGANIZATION,
  };
}

describe('EmployeeAccountService', () => {
  it('prevents duplicate provisioning if employee already has userId', async () => {
    const mockPrisma: any = {
      employee: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'emp-1',
          userId: 'user-1',
          branchId: 'b-1',
          departmentId: 'd-1',
          reportingManagerId: null,
          officialEmail: 'alice@company.com',
        }),
      },
    };
    const svc = new EmployeeAccountService(
      mockPrisma,
      new EmployeeScopeService(mockPrisma),
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
    );

    await expect(svc.provisionAccount(makeHrActor(), 'emp-1')).rejects.toThrow(ConflictException);
  });

  it('requires officialEmail before provisioning', async () => {
    const mockPrisma: any = {
      employee: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'emp-1',
          userId: null,
          branchId: 'b-1',
          departmentId: 'd-1',
          reportingManagerId: null,
          officialEmail: null,
        }),
      },
    };
    const svc = new EmployeeAccountService(
      mockPrisma,
      new EmployeeScopeService(mockPrisma),
      {} as any,
      { log: jest.fn() } as any,
      {} as any,
    );

    await expect(svc.provisionAccount(makeHrActor(), 'emp-1')).rejects.toThrow(BadRequestException);
  });

  it('stores only SHA-256 hash of invitation token and never raw token', async () => {
    let capturedTokenHash = '';
    const mockPrisma: any = {
      employee: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'emp-1',
            employeeCode: 'EMP-2026-0001',
            displayName: 'Alice',
            userId: null,
            branchId: 'b-1',
            departmentId: 'd-1',
            reportingManagerId: null,
            officialEmail: 'alice@company.com',
            invitations: [],
          })
          .mockResolvedValueOnce({
            id: 'emp-1',
            officialEmail: 'alice@company.com',
            userId: 'u-1',
            user: {
              accountStatus: UserAccountStatus.PENDING_ACTIVATION,
              userRoles: [{ role: { code: 'EMPLOYEE' } }],
            },
            invitations: [
              {
                id: 'inv-1',
                usedAt: null,
                revokedAt: null,
                expiresAt: new Date(Date.now() + 86400000),
                createdAt: new Date(),
              },
            ],
          }),
      },
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      role: { findUnique: jest.fn().mockResolvedValue({ id: 'role-emp', code: 'EMPLOYEE' }) },
      $transaction: jest.fn(async (fn: any) =>
        fn({
          employee: {
            findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'emp-1', userId: null }),
            update: jest.fn().mockResolvedValue({}),
          },
          user: { create: jest.fn().mockResolvedValue({ id: 'u-1' }) },
          employeeInvitation: {
            create: jest.fn().mockImplementation(({ data }: any) => {
              capturedTokenHash = data.tokenHash;
              return { id: 'inv-1', ...data };
            }),
          },
          employeeLifecycleEvent: { create: jest.fn().mockResolvedValue({}) },
        }),
      ),
    };

    let rawTokenFromEmail = '';
    const mockEmail: any = {
      sendEmployeeInvitation: jest.fn().mockImplementation((input: any) => {
        rawTokenFromEmail = input.rawToken;
        return { delivered: false, activationUrl: `http://localhost:5173/activate-account?token=${input.rawToken}` };
      }),
    };

    const svc = new EmployeeAccountService(
      mockPrisma,
      new EmployeeScopeService(mockPrisma),
      mockEmail,
      { log: jest.fn() } as any,
      {} as any,
    );

    const res = await svc.provisionAccount(makeHrActor(), 'emp-1');
    expect(res.devInvitationPreview?.activationUrl).toContain(rawTokenFromEmail);
    expect(capturedTokenHash).not.toBe(rawTokenFromEmail);
    expect(capturedTokenHash).toBe(createHash('sha256').update(rawTokenFromEmail).digest('hex'));
  });
});
