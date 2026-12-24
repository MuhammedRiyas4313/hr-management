import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('Employee Account Provisioning & Invitation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const cleanup = {
    employeeIds: [] as string[],
    userIds: [] as string[],
    branchIds: [] as string[],
    deptIds: [] as string[],
    desigIds: [] as string[],
  };

  let superAdminToken = '';
  let hrAdminToken = '';
  let managerToken = '';
  let financeToken = '';

  let branchId = '';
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

    const suffix = `p${Date.now().toString().slice(-6)}`;
    const [b, dept, desig] = await Promise.all([
      prisma.branch.create({ data: { code: `B-${suffix}`, name: 'Prov Branch' } }),
      prisma.department.create({ data: { code: `D-${suffix}`, name: 'Prov Dept' } }),
      prisma.designation.create({ data: { code: `G-${suffix}`, title: 'Prov Desig' } }),
    ]);
    branchId = b.id;
    deptId = dept.id;
    desigId = desig.id;
    cleanup.branchIds.push(b.id);
    cleanup.deptIds.push(dept.id);
    cleanup.desigIds.push(desig.id);

    const passHash = await argon2.hash('TestPass123!', { type: argon2.argon2id });
    const [superRole, hrRole, mgrRole, finRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'HR_ADMIN' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'REPORTING_MANAGER' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'FINANCE_ADMIN' } }),
    ]);

    const [superU, hrU, mgrU, finU] = await Promise.all([
      prisma.user.create({
        data: {
          email: `super.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test Super',
          mustChangePassword: false,
          userRoles: { create: { roleId: superRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `hr.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test HR',
          mustChangePassword: false,
          userRoles: { create: { roleId: hrRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `mgr.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test Mgr',
          mustChangePassword: false,
          userRoles: { create: { roleId: mgrRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `fin.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test Fin',
          mustChangePassword: false,
          userRoles: { create: { roleId: finRole.id } },
        },
      }),
    ]);
    cleanup.userIds.push(superU.id, hrU.id, mgrU.id, finU.id);

    const login = async (email: string) => {
      const r = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'TestPass123!' })
        .expect(200);
      return r.body.accessToken as string;
    };

    superAdminToken = await login(superU.email);
    hrAdminToken = await login(hrU.email);
    managerToken = await login(mgrU.email);
    financeToken = await login(finU.email);
  });

  afterAll(async () => {
    if (cleanup.employeeIds.length) {
      await prisma.employeeInvitation.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeLifecycleEvent.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeEmploymentHistory.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employeeBranchAssignment.deleteMany({ where: { employeeId: { in: cleanup.employeeIds } } });
      await prisma.employee.deleteMany({ where: { id: { in: cleanup.employeeIds } } });
    }
    if (cleanup.userIds.length) {
      await prisma.refreshToken.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: cleanup.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    }
    if (cleanup.branchIds.length) await prisma.branch.deleteMany({ where: { id: { in: cleanup.branchIds } } });
    if (cleanup.deptIds.length) await prisma.department.deleteMany({ where: { id: { in: cleanup.deptIds } } });
    if (cleanup.desigIds.length) await prisma.designation.deleteMany({ where: { id: { in: cleanup.desigIds } } });
    await app.close();
  });

  it('provisions existing employee without duplication, enforces RBAC, activates, and enforces login status', async () => {
    const email1 = `existing.${Date.now()}@test.local`;
    // 1. Existing employee created without a User account
    const empRes = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        firstName: 'Existing',
        lastName: 'Employee',
        officialEmail: email1,
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        branchId,
        departmentId: deptId,
        designationId: desigId,
      })
      .expect(201);
    const empId = empRes.body.id as string;
    cleanup.employeeIds.push(empId);

    // 2. MANAGER and FINANCE cannot provision accounts
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(403);

    // 3. HR_ADMIN provisions account -> creates linked User + hashed invitation
    const provRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(201);

    const userId = provRes.body.accountAccess.userId as string;
    cleanup.userIds.push(userId);
    expect(provRes.body.accountAccess.accountStatus).toBe('PENDING_ACTIVATION');
    const url1 = provRes.body.devInvitationPreview.activationUrl as string;
    const token1 = new URL(url1).searchParams.get('token')!;

    // Verify token is stored hashed in DB
    const inv1 = await prisma.employeeInvitation.findFirstOrThrow({ where: { employeeId: empId } });
    expect(inv1.tokenHash).toBe(createHash('sha256').update(token1).digest('hex'));

    // 4. Duplicate provisioning is prevented
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(409);

    // 5. Pending account cannot log in
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: email1, password: 'AnyPassword1!' })
      .expect(401);

    // 6. Resend invalidates previous invitation
    const resendRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/resend-invitation`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
    const token2 = new URL(resendRes.body.devInvitationPreview.activationUrl).searchParams.get('token')!;

    // Old token1 is now rejected
    const valOld = await request(app.getHttpServer())
      .get(`/api/v1/auth/invitations/validate?token=${token1}`)
      .expect(200);
    expect(valOld.body.valid).toBe(false);

    // New token2 is valid
    const valNew = await request(app.getHttpServer())
      .get(`/api/v1/auth/invitations/validate?token=${token2}`)
      .expect(200);
    expect(valNew.body.valid).toBe(true);

    // 7. Activate with token2
    await request(app.getHttpServer())
      .post('/api/v1/auth/invitations/activate')
      .send({ token: token2, password: 'EmpPassword1!' })
      .expect(200);

    // 8. Reused token2 is rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/invitations/activate')
      .send({ token: token2, password: 'EmpPassword2!' })
      .expect(400);

    // 9. Employee can now log in
    const empLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: email1, password: 'EmpPassword1!' })
      .expect(200);
    const empToken = empLogin.body.accessToken as string;

    // 10. EMPLOYEE cannot provision accounts or access another employee
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${empToken}`)
      .expect(403);

    // 11. Suspend blocks login; reactivate allows login
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/suspend`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: email1, password: 'EmpPassword1!' })
      .expect(401);

    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/activate`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: email1, password: 'EmpPassword1!' })
      .expect(200);
  });

  it('rejects expired and revoked invitations', async () => {
    const email2 = `exp.${Date.now()}@test.local`;
    const empRes = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        firstName: 'Expired',
        lastName: 'User',
        officialEmail: email2,
        joiningDate: '2026-07-01',
        employmentType: 'FULL_TIME',
        employmentStatus: 'ACTIVE',
        branchId,
        departmentId: deptId,
        designationId: desigId,
      })
      .expect(201);
    const empId = empRes.body.id as string;
    cleanup.employeeIds.push(empId);

    const provRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/provision`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(201);
    cleanup.userIds.push(provRes.body.accountAccess.userId);
    const token = new URL(provRes.body.devInvitationPreview.activationUrl).searchParams.get('token')!;

    // Revoke invitation -> rejected
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/revoke-invitation`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/invitations/activate')
      .send({ token, password: 'EmpPassword1!' })
      .expect(400);

    // Resend then manually expire in DB -> rejected
    const resendRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empId}/account/resend-invitation`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
    const token2 = new URL(resendRes.body.devInvitationPreview.activationUrl).searchParams.get('token')!;

    await prisma.employeeInvitation.updateMany({
      where: { employeeId: empId, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 60000) },
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/invitations/activate')
      .send({ token: token2, password: 'EmpPassword1!' })
      .expect(400);
  });
});
