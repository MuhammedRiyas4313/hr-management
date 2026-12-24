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
  // Phase 2 — Employee Management & Lifecycle
  { code: 'employee.view', module: 'employees', description: 'View employee directory and profiles within scope' },
  { code: 'employee.create', module: 'employees', description: 'Create new employee records' },
  { code: 'employee.update', module: 'employees', description: 'Update employee basic/personal information' },
  { code: 'employee.archive', module: 'employees', description: 'Archive employee records' },
  { code: 'employee.view_personal', module: 'employees', description: 'View employee personal contact and demographic details' },
  { code: 'employee.manage_employment', module: 'employees', description: 'Update employment status, department, designation, manager' },
  { code: 'employee.transfer', module: 'employees', description: 'Transfer employees between branches' },
  { code: 'employee.view_history', module: 'employees', description: 'View employment history and lifecycle timeline' },
  { code: 'employee.view_all_branches', module: 'employees', description: 'View employees across all branches' },
  { code: 'employee.manage_documents', module: 'employees', description: 'Upload, download, and manage employee documents' },
  { code: 'employee.verify_documents', module: 'employees', description: 'Verify or reject employee documents' },
  { code: 'employee.view_sensitive_data', module: 'employees', description: 'View sensitive national/tax/passport/medical data' },
  { code: 'employee.onboarding.manage', module: 'onboarding', description: 'Manage onboarding templates and assign checklists' },
  { code: 'employee.onboarding.view', module: 'onboarding', description: 'View employee onboarding checklists' },
  { code: 'employee.self.view', module: 'self-service', description: 'View own employee profile, documents, and timeline' },
  { code: 'employee.self.update', module: 'self-service', description: 'Update permitted own contact information' },
  { code: 'employee.report.view', module: 'employees', description: 'View employee dashboard statistics and reports' },
  // Employee Account Provisioning & Invitations
  { code: 'employee.account.view', module: 'employee-accounts', description: 'View employee login account and invitation status' },
  { code: 'employee.account.provision', module: 'employee-accounts', description: 'Provision login account for an employee' },
  { code: 'employee.account.invite', module: 'employee-accounts', description: 'Send employee activation invitation' },
  { code: 'employee.account.resend_invitation', module: 'employee-accounts', description: 'Resend employee activation invitation' },
  { code: 'employee.account.revoke_invitation', module: 'employee-accounts', description: 'Revoke pending employee invitation' },
  { code: 'employee.account.suspend', module: 'employee-accounts', description: 'Suspend employee login account' },
  { code: 'employee.account.activate', module: 'employee-accounts', description: 'Reactivate suspended employee login account' },
  { code: 'employee.reporting.manage', module: 'employees', description: 'Assign and change employee reporting managers' },
  { code: 'employee.access.manage', module: 'employee-accounts', description: 'Assign roles and additional permissions to employees' },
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
      'employee.view',
      'employee.create',
      'employee.update',
      'employee.archive',
      'employee.view_personal',
      'employee.manage_employment',
      'employee.transfer',
      'employee.view_history',
      'employee.view_all_branches',
      'employee.manage_documents',
      'employee.verify_documents',
      'employee.view_sensitive_data',
      'employee.onboarding.manage',
      'employee.onboarding.view',
      'employee.self.view',
      'employee.self.update',
      'employee.report.view',
      'employee.account.view',
      'employee.account.provision',
      'employee.account.invite',
      'employee.account.resend_invitation',
      'employee.account.revoke_invitation',
      'employee.account.suspend',
      'employee.account.activate',
      'employee.reporting.manage',
      'employee.access.manage',
    ],
  },
  {
    code: 'HR_EXECUTIVE',
    name: 'HR Executive',
    description: 'Branch/department scoped HR operations',
    scope: AccessScope.BRANCH,
    permissions: [
      'BRANCHES_READ',
      'DEPARTMENTS_READ',
      'DESIGNATIONS_READ',
      'SHIFTS_READ',
      'HOLIDAYS_READ',
      'employee.view',
      'employee.create',
      'employee.update',
      'employee.view_personal',
      'employee.manage_employment',
      'employee.transfer',
      'employee.view_history',
      'employee.manage_documents',
      'employee.verify_documents',
      'employee.onboarding.manage',
      'employee.onboarding.view',
      'employee.self.view',
      'employee.self.update',
      'employee.report.view',
      'employee.account.view',
      'employee.account.provision',
      'employee.account.invite',
      'employee.account.resend_invitation',
      'employee.account.revoke_invitation',
      'employee.account.suspend',
      'employee.account.activate',
      'employee.reporting.manage',
      'employee.access.manage',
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
      'employee.view',
      'employee.view_history',
      'employee.onboarding.view',
      'employee.self.view',
      'employee.self.update',
      'employee.report.view',
    ],
  },
  {
    code: 'DEPARTMENT_HEAD',
    name: 'Department Head',
    description: 'Department-scoped leadership access',
    scope: AccessScope.DEPARTMENT,
    permissions: [
      'BRANCHES_READ',
      'DEPARTMENTS_READ',
      'DESIGNATIONS_READ',
      'SHIFTS_READ',
      'HOLIDAYS_READ',
      'employee.view',
      'employee.onboarding.view',
      'employee.self.view',
      'employee.self.update',
    ],
  },
  {
    code: 'REPORTING_MANAGER',
    name: 'Reporting Manager',
    description: 'Reporting-tree scoped manager access',
    scope: AccessScope.REPORTING_TREE,
    permissions: [
      'BRANCHES_READ',
      'DEPARTMENTS_READ',
      'SHIFTS_READ',
      'HOLIDAYS_READ',
      'employee.view',
      'employee.onboarding.view',
      'employee.self.view',
      'employee.self.update',
    ],
  },
  {
    code: 'FINANCE_ADMIN',
    name: 'Finance Administrator',
    description: 'Organization-wide finance & payroll access',
    scope: AccessScope.ORGANIZATION,
    permissions: [
      'BRANCHES_READ',
      'DEPARTMENTS_READ',
      'AUDIT_READ',
      'employee.view',
      'employee.self.view',
      'employee.self.update',
    ],
  },
  {
    code: 'EMPLOYEE',
    name: 'Employee',
    description: 'Self-service employee access',
    scope: AccessScope.SELF,
    permissions: [
      'BRANCHES_READ',
      'SHIFTS_READ',
      'HOLIDAYS_READ',
      'employee.self.view',
      'employee.self.update',
    ],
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

async function seedDefaultOnboardingTemplate() {
  const existing = await prisma.onboardingTemplate.findUnique({
    where: { code: 'DEFAULT-ONBOARDING' },
  });
  if (existing) return;

  await prisma.onboardingTemplate.create({
    data: {
      code: 'DEFAULT-ONBOARDING',
      name: 'Standard Employee Onboarding',
      description: 'Default checklist for new joiners across all branches',
      isActive: true,
      tasks: {
        create: [
          { title: 'Submit identity documents', defaultOwnerRole: 'EMPLOYEE', dueDaysFromStart: 3, sortOrder: 1, isRequired: true },
          { title: 'Submit education certificates', defaultOwnerRole: 'EMPLOYEE', dueDaysFromStart: 5, sortOrder: 2, isRequired: true },
          { title: 'Sign appointment letter', defaultOwnerRole: 'HR_ADMIN', dueDaysFromStart: 3, sortOrder: 3, isRequired: true },
          { title: 'Complete HR documentation', defaultOwnerRole: 'HR_EXECUTIVE', dueDaysFromStart: 5, sortOrder: 4, isRequired: true },
          { title: 'Receive employee ID', defaultOwnerRole: 'BRANCH_ADMIN', dueDaysFromStart: 2, sortOrder: 5, isRequired: true },
          { title: 'Receive assigned equipment', defaultOwnerRole: 'BRANCH_ADMIN', dueDaysFromStart: 7, sortOrder: 6, isRequired: false },
          { title: 'Complete policy acknowledgement', defaultOwnerRole: 'EMPLOYEE', dueDaysFromStart: 7, sortOrder: 7, isRequired: true },
        ],
      },
    },
  });
}

async function main() {
  await seedRolesAndPermissions();
  await seedDevSuperAdmin();
  await seedDevHeadOffice();
  await seedDefaultOnboardingTemplate();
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
