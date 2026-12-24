import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('Phase 2 Employee Management & Lifecycle (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const createdIds = {
    employeeIds: [] as string[],
    userIds: [] as string[],
    branchIds: [] as string[],
    deptIds: [] as string[],
    desigIds: [] as string[],
    templateIds: [] as string[],
  };

  let hrAdminToken = '';
  let branchAHrToken = '';
  let empAToken = '';
  let branchAId = '';
  let branchBId = '';
  let deptId = '';
  let desigId = '';
  let empAId = '';
  let empBId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    const suffix = Date.now().toString().slice(-6);
    const [bA, bB, dept, desig] = await Promise.all([
      prisma.branch.create({ data: { code: `T-A-${suffix}`, name: 'Test Branch A' } }),
      prisma.branch.create({ data: { code: `T-B-${suffix}`, name: 'Test Branch B' } }),
      prisma.department.create({ data: { code: `T-D-${suffix}`, name: 'Test Engineering' } }),
      prisma.designation.create({ data: { code: `T-G-${suffix}`, title: 'Test Engineer' } }),
    ]);
    branchAId = bA.id;
    branchBId = bB.id;
    deptId = dept.id;
    desigId = desig.id;
    createdIds.branchIds.push(bA.id, bB.id);
    createdIds.deptIds.push(dept.id);
    createdIds.desigIds.push(desig.id);

    const passHash = await argon2.hash('TestPass123!', { type: argon2.argon2id });
    const [hrAdminRole, hrExecRole, empRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: 'HR_ADMIN' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'HR_EXECUTIVE' } }),
      prisma.role.findUniqueOrThrow({ where: { code: 'EMPLOYEE' } }),
    ]);

    const [hrAdminUser, branchAHrUser, empAUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: `hradmin.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test HR Admin',
          mustChangePassword: false,
          userRoles: { create: { roleId: hrAdminRole.id } },
        },
      }),
      prisma.user.create({
        data: {
          email: `hrexec.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test Branch A HR',
          mustChangePassword: false,
          primaryBranchId: branchAId,
          userRoles: { create: { roleId: hrExecRole.id } },
          branchScopes: { create: { branchId: branchAId } },
        },
      }),
      prisma.user.create({
        data: {
          email: `emp.${suffix}@test.local`,
          passwordHash: passHash,
          fullName: 'Test Self Employee',
          mustChangePassword: false,
          primaryBranchId: branchAId,
          userRoles: { create: { roleId: empRole.id } },
        },
      }),
    ]);
    createdIds.userIds.push(hrAdminUser.id, branchAHrUser.id, empAUser.id);

    const login = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password: 'TestPass123!' })
        .expect(200);
      return res.body.accessToken as string;
    };

    hrAdminToken = await login(hrAdminUser.email);
    branchAHrToken = await login(branchAHrUser.email);

    // Create Employee A (linked to empAUser) in Branch A
    const createARes = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({
        firstName: 'Alice',
        lastName: 'Tester',
        officialEmail: `alice.${suffix}@test.local`,
        joiningDate: '2026-06-01',
        employmentType: 'FULL_TIME',
        employmentStatus: 'PROBATION',
        branchId: branchAId,
        departmentId: deptId,
        designationId: desigId,
        userId: empAUser.id,
      })
      .expect(201);
    empAId = createARes.body.id;
    createdIds.employeeIds.push(empAId);

    // Create Employee B in Branch B
    const createBRes = await request(app.getHttpServer())
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({
        firstName: 'Bob',
        lastName: 'BranchB',
        officialEmail: `bob.${suffix}@test.local`,
        joiningDate: '2026-06-02',
        employmentType: 'CONTRACT',
        employmentStatus: 'ACTIVE',
        branchId: branchBId,
        departmentId: deptId,
        designationId: desigId,
      })
      .expect(201);
    empBId = createBRes.body.id;
    createdIds.employeeIds.push(empBId);

    // Login Employee A after linking employeeId
    empAToken = await login(empAUser.email);
  });

  afterAll(async () => {
    // Clean up test records in dependency order
    if (createdIds.employeeIds.length) {
      await prisma.employeeOnboardingTask.deleteMany({
        where: { onboarding: { employeeId: { in: createdIds.employeeIds } } },
      });
      await prisma.employeeOnboarding.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employeeDocument.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employeeLifecycleEvent.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employeeEmploymentHistory.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employeeBranchAssignment.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employeeSensitiveInfo.deleteMany({
        where: { employeeId: { in: createdIds.employeeIds } },
      });
      await prisma.employee.deleteMany({
        where: { id: { in: createdIds.employeeIds } },
      });
    }
    if (createdIds.templateIds.length) {
      await prisma.onboardingTemplate.deleteMany({ where: { id: { in: createdIds.templateIds } } });
    }
    if (createdIds.userIds.length) {
      await prisma.auditLog.deleteMany({ where: { actorUserId: { in: createdIds.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdIds.userIds } } });
    }
    if (createdIds.branchIds.length) {
      await prisma.branch.deleteMany({ where: { id: { in: createdIds.branchIds } } });
    }
    if (createdIds.deptIds.length) {
      await prisma.department.deleteMany({ where: { id: { in: createdIds.deptIds } } });
    }
    if (createdIds.desigIds.length) {
      await prisma.designation.deleteMany({ where: { id: { in: createdIds.desigIds } } });
    }
    await app.close();
  });

  it('enforces branch scope & prevents IDOR for branch-scoped HR', async () => {
    // Can view Branch A employee
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${empAId}`)
      .set('Authorization', `Bearer ${branchAHrToken}`)
      .expect(200);

    // Cannot view Branch B employee
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${empBId}`)
      .set('Authorization', `Bearer ${branchAHrToken}`)
      .expect(403);
  });

  it('enforces self-service restrictions on Employee role', async () => {
    // Own profile works
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${empAToken}`)
      .expect(200);
    expect(meRes.body.id).toBe(empAId);

    // Cannot view another employee
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${empBId}`)
      .set('Authorization', `Bearer ${empAToken}`)
      .expect(403);

    // Cannot update restricted employment fields via /me/profile
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${empAToken}`)
      .send({ branchId: branchBId })
      .expect(400);

    // Can update permitted contact info
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${empAToken}`)
      .send({ mobileNumber: '+91-9999999999' })
      .expect(200);
  });

  it('transfers employee between branches while preserving history and lifecycle events', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empAId}/transfer`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({
        newBranchId: branchBId,
        effectiveFrom: '2026-07-01',
        reason: 'Project relocation',
      })
      .expect(201);

    const assignments = await request(app.getHttpServer())
      .get(`/api/v1/employees/${empAId}/branch-assignments`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);

    expect(assignments.body.length).toBe(2);
    expect(assignments.body.some((a: any) => a.status === 'ACTIVE' && a.branchId === branchBId)).toBe(true);
    expect(assignments.body.some((a: any) => a.status === 'COMPLETED' && a.branchId === branchAId)).toBe(true);
  });

  it('handles document upload, unauthorized download block, and authorized download', async () => {
    const uploadRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empBId}/documents`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .field('documentType', 'ID_PROOF')
      .field('documentName', 'National ID')
      .attach('file', Buffer.from('%PDF-1.4 test'), { filename: 'id.pdf', contentType: 'application/pdf' })
      .expect(201);

    // Branch A HR cannot download Branch B employee document
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${empBId}/documents/${uploadRes.body.id}/download`)
      .set('Authorization', `Bearer ${branchAHrToken}`)
      .expect(403);

    // HR Admin can download
    await request(app.getHttpServer())
      .get(`/api/v1/employees/${empBId}/documents/${uploadRes.body.id}/download`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
  });

  it('calculates onboarding progress and archives without deleting history', async () => {
    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/onboarding/templates')
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({
        code: `TPL-${Date.now()}`,
        name: 'Quick Onboarding',
        tasks: [{ title: 'Task 1' }, { title: 'Task 2' }],
      })
      .expect(201);
    createdIds.templateIds.push(tplRes.body.id);

    const assignRes = await request(app.getHttpServer())
      .post(`/api/v1/employees/${empAId}/onboarding`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ templateId: tplRes.body.id })
      .expect(201);

    expect(assignRes.body.progressPercent).toBe(0);

    const task1Id = assignRes.body.tasks[0].id;
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/employees/${empAId}/onboarding/tasks/${task1Id}`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);

    expect(patchRes.body.progressPercent).toBe(50);

    // Archive employee & verify history still exists
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${empAId}/archive`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .send({ reason: 'End of contract' })
      .expect(201);

    const histRes = await request(app.getHttpServer())
      .get(`/api/v1/employees/${empAId}/history`)
      .set('Authorization', `Bearer ${hrAdminToken}`)
      .expect(200);
    expect(histRes.body.length).toBeGreaterThanOrEqual(3);
  });
});
