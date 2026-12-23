import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const fullName = process.env.BOOTSTRAP_ADMIN_NAME?.trim() || 'Super Administrator';

  if (!email || !password) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD environment variables are required.');
  }

  if (password.length < 12 || password === 'admin@1234') {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters and must not use default credentials.');
  }

  const superAdminRole = await prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
  if (!superAdminRole) {
    throw new Error('SUPER_ADMIN role not found. Run `prisma db seed` for roles/permissions first.');
  }

  const existingSuperAdmin = await prisma.userRole.findFirst({
    where: { roleId: superAdminRole.id },
    include: { user: { select: { id: true, email: true } } },
  });

  if (existingSuperAdmin) {
    console.log(`[bootstrap] SUPER_ADMIN already exists (${existingSuperAdmin.user.email}). No changes made.`);
    return;
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) {
    throw new Error(`A user with email ${email} already exists.`);
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        isActive: true,
        mustChangePassword: true,
        userRoles: {
          create: { roleId: superAdminRole.id },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: user.id,
        action: 'BOOTSTRAP_SUPER_ADMIN',
        entityType: 'User',
        entityId: user.id,
        afterJson: { email: user.email, role: 'SUPER_ADMIN', mustChangePassword: true },
      },
    });

    return user;
  });

  console.log(`[bootstrap] Production Super Admin created: ${created.email}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error('[bootstrap] Error:', error instanceof Error ? error.message : error);
    await prisma.$disconnect();
    process.exit(1);
  });
