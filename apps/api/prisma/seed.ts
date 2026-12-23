import { AccessScope, PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ code: string; module: string; description: string }> = [
  { code: 'USERS_READ', module: 'auth', description: 'View user accounts' },
  { code: 'USERS_MANAGE', module: 'auth', description: 'Create and manage user accounts' },
  { code: 'ROLES_MANAGE', module: 'auth', description: 'Manage roles and permissions' },
  { code: 'AUDIT_READ', module: 'audit', description: 'View system audit logs' },
  { code: 'BRANCHES_READ', module: 'branches', description: 'View branches' },
  { code: 'BRANCHES_MANAGE', module: 'branches', description: 'Create and update branches' },
  { code: 'DEPARTMENTS_READ', module: 'departments', description: 'View departments' },
  { code: 'DEPARTMENTS_MANAGE', module: 'departments', description: 'Create and update departments' },
  { code: 'DESIGNATIONS_READ', module: 'designations', description: 'View designations' },
  { code: 'DESIGNATIONS_MANAGE', module: 'designations', description: 'Create and update designations' },
  { code: 'SHIFTS_READ', module: 'shifts', description: 'View branch shifts' },
  { code: 'SHIFTS_MANAGE', module: 'shifts', description: 'Create and update branch shifts' },
  { code: 'HOLIDAYS_READ', module: 'holidays', description: 'View branch holidays' },
  { code: 'HOLIDAYS_MANAGE', module: 'holidays', description: 'Create and update branch holidays' },
];

const ROLES: Array<{
  code: string;
  name: string;
  description: string;
  scope: AccessScope;
  permissions: string[];
}> = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: 'Organization-wide full system access',
    scope: AccessScope.ORGANIZATION,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'HR_ADMIN',
    name: 'HR Administrator',
    description: 'Organization-wide HR and branch setup access',
    scope: AccessScope.ORGANIZATION,
    permissions: [
      'USERS_READ',
      'USERS_MANAGE',
      'AUDIT_READ',
      'BRANCHES_READ',
      'BRANCHES_MANAGE',
      'DEPARTMENTS_READ',
      'DEPARTMENTS_MANAGE',
      'DESIGNATIONS_READ',
      'DESIGNATIONS_MANAGE',
      'SHIFTS_READ',
      'SHIFTS_MANAGE',
      'HOLIDAYS_READ',
      'HOLIDAYS_MANAGE',
    ],
  },
  {
    code: 'BRANCH_ADMIN',
    name: 'Branch Administrator',
    description: 'Branch-scoped administration for assigned branches',
    scope: AccessScope.BRANCH,
    permissions: [
      'USERS_READ',
      'BRANCHES_READ',
      'DEPARTMENTS_READ',
      'DESIGNATIONS_READ',
      'SHIFTS_READ',
      'SHIFTS_MANAGE',
      'HOLIDAYS_READ',
      'HOLIDAYS_MANAGE',
    ],
  },
  {
    code: 'DEPARTMENT_HEAD',
    name: 'Department Head',
    description: 'Department-scoped leadership access',
    scope: AccessScope.DEPARTMENT,
    permissions: ['BRANCHES_READ', 'DEPARTMENTS_READ', 'DESIGNATIONS_READ', 'SHIFTS_READ', 'HOLIDAYS_READ'],
  },
  {
    code: 'REPORTING_MANAGER',
    name: 'Reporting Manager',
    description: 'Reporting-tree scoped manager access',
    scope: AccessScope.REPORTING_TREE,
    permissions: ['BRANCHES_READ', 'DEPARTMENTS_READ', 'SHIFTS_READ', 'HOLIDAYS_READ'],
  },
  {
    code: 'FINANCE_ADMIN',
    name: 'Finance Administrator',
    description: 'Organization-wide finance & payroll access',
    scope: AccessScope.ORGANIZATION,
    permissions: ['BRANCHES_READ', 'DEPARTMENTS_READ', 'AUDIT_READ'],
  },
  {
    code: 'EMPLOYEE',
    name: 'Employee',
    description: 'Self-service employee access',
    scope: AccessScope.SELF,
    permissions: ['BRANCHES_READ', 'SHIFTS_READ', 'HOLIDAYS_READ'],
  },
];

async function seedRolesAndPermissions() {
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { module: perm.module, description: perm.description },
      create: perm,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  for (const roleDef of ROLES) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope,
        isSystem: true,
      },
      create: {
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope,
        isSystem: true,
      },
    });

    for (const permCode of roleDef.permissions) {
      const permissionId = permByCode.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }
}

async function seedDevSuperAdmin() {
  if (process.env.NODE_ENV === 'production') {
    console.log('[seed] Skipping default development Super Admin in production. Use `npm run bootstrap:admin`.');
    return;
  }

  const devEmail = 'admin@admin.com';
  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'SUPER_ADMIN' } });

  const existing = await prisma.user.findUnique({ where: { email: devEmail } });
  if (existing) {
    // Idempotent: never overwrite existing administrator password or mustChangePassword flag
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: existing.id, roleId: superAdminRole.id } },
      update: {},
      create: { userId: existing.id, roleId: superAdminRole.id },
    });
    console.log(`[seed] Existing admin (${devEmail}) preserved without modifying password.`);
    return;
  }

  const passwordHash = await argon2.hash('admin@1234', { type: argon2.argon2id });
  const admin = await prisma.user.create({
    data: {
      email: devEmail,
      passwordHash,
      fullName: 'System Super Admin',
      isActive: true,
      mustChangePassword: true,
      userRoles: {
        create: { roleId: superAdminRole.id },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: admin.id,
      action: 'SEED_DEV_SUPER_ADMIN',
      entityType: 'User',
      entityId: admin.id,
      afterJson: { email: admin.email, role: 'SUPER_ADMIN', mustChangePassword: true },
    },
  });

  console.log(`[seed] Created development Super Admin (${devEmail}) with mustChangePassword=true.`);
}

async function seedDevHeadOffice() {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  await prisma.branch.upsert({
    where: { code: 'HO-001' },
    update: {},
    create: {
      code: 'HO-001',
      name: 'Head Office',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      timezone: 'Asia/Kolkata',
      isActive: true,
    },
  });
}

async function main() {
  await seedRolesAndPermissions();
  await seedDevSuperAdmin();
  await seedDevHeadOffice();
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error('[seed] Failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
