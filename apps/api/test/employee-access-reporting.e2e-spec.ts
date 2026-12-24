import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('HR Employee Creation, Reporting Manager & Permission Assignment (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const cleanup = {
    employeeIds: [] as string[],
    userIds: [] as string[],
    branchIds: [] as string[],
    deptIds: [] as string[],
    desigIds: [] as string[],
  };

  let superToken = '';
  let hrAdminToken = '';
  let hrExecAToken = '';
  let mgrToken = '';

  let branchAId = '';
  let branchBId = '';
  let deptId = '';
  let desigId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const suffix = `ar${Date.now().toString().slice(-6)}`;
    const [bA, bB, dept, desig] = await Promise.all([
      prisma.branch.create({ data: { code: `BA-${suffix}`, name: 'Branch A' } }),
      prisma.branch.create({ data: { code: `BB-${suffix}`, name: 'Branch B' } }),
      prisma.department.create({ data: { code: `D-${suffix}`, name: 'Eng' } }),
      prisma.designation.create({ data: { code: `G-${suffix}`, title: 'SWE' } }),
    ]);
    branchAId = bA.id;
    branchBId = bB.id;
    deptId = dept.id;
    desigId = desig.id;
    cleanup.branchIds.push(bA.id, bB.id);
    cleanup.deptIds.push(dept.id);
    cleanup.desigIds.push(desig.id);

    const passHash = await argon2.hash('TestPass123!', { type: argon2.argon2id });
    const [superRole, hrRole, hrExecRole, mgrRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'HR_ADMIN' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'HR_EXECUTIVE' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'REPORTING_MANAGER' } }),
    ]);

    const [superU, hrU, hrExecU, mgrU] = await Promise.all([
      prisma.user.create({
        data: {
          email: `super.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Super',
          mustChangePassword: false,
          userRoles: { create: { roleId: superRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `hr.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'HR Admin',
          mustChangePassword: false,
          userRoles: { create: { roleId: hrRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `hrexec.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'HR Exec A',
          mustChangePassword: false,
          primaryBranchId: branchAId,
          userRoles: { create: { roleId: hrExecRole.id } },
          branchScopes: { create: { branchId: branchAId } },
        },
      }),
      prisma.user.create({
        data: {
          email: `mgr.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Manager',
          mustChangePassword: false,
          userRoles: { create: { roleId: mgrRole.id } },
        },
      }),
    ]);
    cleanup.userIds.push(superU.id, hrU.id, hrExecU.id, mgrU.id);

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'TestPass123!' })
        .expect(200);
      return r.body.accessToken as string;
    };

    superToken = await login(superU.email);
    hrAdminToken = await login(hrU.email);
    hrExecAToken = await login(hrExecU.email);
    mgrToken = await login(mgrU.email);
  });

  afterAll(async () => {
    if (cleanup.employeeIds.length) {
      await prisma.employeeReportingHistory.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeInvitation.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeLifecycleEvent.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeEmploymentHistory.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeBranchAssignment.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employee.deleteMany({ where: { id: { in: cleanup.employeeIds } } });
    }
    if (cleanup.userIds.length) {
      await prisma.userPermission.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: cleanup.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    }
    if (cleanup.branchIds.length) await prisma.branch.deleteMany({ where: { id: { in: cleanup.branchIds } } });
    if (cleanup.deptIds.length) await prisma.department.deleteMany({ where: { id: { in: cleanup.deptIds } } });
    if (cleanup.desigIds.length) await prisma.designation.deleteMany({ where: { id: { in: cleanup.desigIds } } });
    await app.close();
  });

  it('enforces creation authorization, role delegation restrictions, and combined effective permissions', async () => {
    const ts = Date.now();
    // Manager cannot create employees
    await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({
        firstName: 'No',
        lastName: 'Access',
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        branchId: branchAId,
        departmentId: deptId,
        designationId: desigId,
      })
      .expect(403);

    // HR_EXECUTIVE cannot assign SUPER_ADMIN
    await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${hrExecAToken}`)
      .send({
        firstName: 'Esc',
        lastName: 'Attempt',
        officialEmail: `esc.${ts}@test.local`,
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        branchId: branchAId,
        departmentId: deptId,
        designationId: desigId,
        accessConfig: { provisionAccount: true, roleCode: 'SUPER_ADMIN' },
      })
      .expect(403);

    // HR_EXECUTIVE cannot grant permissions outside allowlist (e.g. employee.transfer)
    await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${hrExecAToken}`)
      .send({
        firstName: 'Perm',
        lastName: 'Attempt',
        officialEmail: `perm.${ts}@test.local`,
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        branchId: branchAId,
        departmentId: deptId,
        designationId: desigId,
        accessConfig: {
          provisionAccount: true,
          roleCode: 'EMPLOYEE',
          additionalPermissionCodes: ['employee.transfer'],
        },
      })
      .expect(403);

    // HR_ADMIN creates employee with EMPLOYEE role + additional employee.view_history grant
    const createdRes = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({
        firstName: 'Valid',
        lastName: 'Joiner',
        officialEmail: `joiner.${ts}@test.local`,
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        branchId: branchAId,
        departmentId: deptId,
        designationId: desigId,
        accessConfig: {
          provisionAccount: true,
          roleCode: 'EMPLOYEE',
          additionalPermissionCodes: ['employee.view_history'],
        },
      })
      .expect(201);

    const empId = createdRes.body.id as string;
    cleanup.employeeIds.push(empId);
    const accRes = await request(app.getHttpServer())
      .get(`/api/v1/employees/${empId}/account`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
    cleanup.userIds.push(accRes.body.userId);

    const effRes = await request(app.getHttpServer())
      .get(`/api/v1/employees/${empId}/account/access`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);

    expect(effRes.body.roleCodes).toEqual(['EMPLOYEE']);
    expect(effRes.body.additionalGrantCodes).toContain('employee.view_history');
    expect(effRes.body.effectivePermissionCodes).toContain('employee.view_history');
    expect(effRes.body.effectivePermissionCodes).toContain('employee.self.view');
  });

  it('validates reporting hierarchy (no self, inactive, circular, cross-scope) and preserves history', async () => {
    const ts = Date.now();
    const createEmp = async (firstName: string, bId: string, status = 'ACTIVE') => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/employees')
        .set('Authorization', `Bearer ${superToken}`)
        .send({
          firstName,
          lastName: 'Emp',
          officialEmail: `${firstName.toLowerCase()}.${ts}@test.local`,
          joiningDate: '2026-07-01',
          employmentType: 'FULL_TIME',
          employmentStatus: status,
          branchId: bId,
          departmentId: deptId,
          designationId: desigId,
        })
        .expect(201);
      cleanup.employeeIds.push(r.body.id);
      return r.body.id as string;
    };

    const empA = await createEmp('MgrA', branchAId, 'ACTIVE');
    const empB = await createEmp('EmpB', branchAId, 'ACTIVE');
    const empArchived = await createEmp('Arch', branchAId, 'ARCHIVED');
    const empBranchB = await createEmp('BranchB', branchBId, 'ACTIVE');

    // Self-reporting rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empB}/reporting-manager`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ newManagerId: empB, effectiveDate: '2026-07-02' })
      .expect(400);

    // Inactive manager rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empB}/reporting-manager`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ newManagerId: empArchived, effectiveDate: '2026-07-02' })
      .expect(400);

    // Cross-branch unauthorized manager assignment by Branch A HR_EXECUTIVE rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empB}/reporting-manager`)
      .set('Authorization', `Bearer ${hrExecAToken}`)
      .send({ newManagerId: empBranchB, effectiveDate: '2026-07-02' })
      .expect(403);

    // Valid: empB reports to empA
    await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empB}/reporting-manager`)
      .set('Authorization', `Bearer ${hrExecAToken}`)
      .send({ newManagerId: empA, effectiveDate: '2026-07-02', reason: 'Team alignment' })
      .expect(200);

    // Circular: empA cannot report to empB
    await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empA}/reporting-manager`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ newManagerId: empB, effectiveDate: '2026-07-03' })
      .expect(400);

    // History preserved
    const histRes = await request(app.getHttpServer())
      .get(`/api/v1/employees/${empB}/reporting-history`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
    expect(histRes.body.length).toBe(1);
    expect(histRes.body[0].newManager.id).toBe(empA);
    expect(histRes.body[0].reason).toBe('Team alignment');
  });
});
