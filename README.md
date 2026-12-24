# Internal HRMS

Internal multi-branch Human Resource Management System built as a pnpm monorepo.

## Workspace Structure
- `apps/api` (`@hrms/api`): NestJS + TypeScript + Prisma + PostgreSQL REST API (`/api/v1`, Swagger at `/api/docs`)
- `apps/web` (`@hrms/web`): React + Vite + TypeScript + Tailwind CSS + TanStack Query + Zustand
- `packages/shared` (`@hrms/shared`): Shared TypeScript contracts and enums

## Development Commands

Start both the NestJS backend and React + Vite frontend together from the project root:

```powershell
pnpm dev
```

Logs are prefixed with `[API]` (blue) and `[WEB]` (green). Pressing `Ctrl+C` terminates both processes (`concurrently -k`).

To run each service individually:

```powershell
pnpm dev:api   # NestJS backend only (http://localhost:3000/api/v1)
pnpm dev:web   # React + Vite frontend only (http://localhost:5173)
```

## Database & Verification Commands

```powershell
pnpm prisma:validate   # Validate Prisma schema
pnpm prisma:migrate    # Run Prisma migrations (local PostgreSQL hrms_dev)
pnpm prisma:generate   # Generate Prisma Client
pnpm prisma:seed       # Idempotent dev seed
pnpm typecheck         # TypeScript check across all workspace packages
pnpm build             # Build all workspace packages
pnpm test              # Backend unit tests
pnpm test:e2e          # Backend E2E tests against hrms_dev
```

See [docs/phase-1-setup.md](docs/phase-1-setup.md) and [docs/phase-2-implementation-report.md](docs/phase-2-implementation-report.md) for detailed setup and verification documentation.

## Employee Account Provisioning & SMTP Email
- HR / `SUPER_ADMIN` can provision login accounts for existing employees from the **Account Access** card on `/employees/:id`.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `APP_WEB_URL`, and `ORGANIZATION_NAME` in `apps/api/.env`.
- In local development, if `SMTP_HOST` is left empty, provisioning and resending invitations return a **development-only invitation preview URL** in the API/UI response for authorized administrators (raw tokens are never logged or stored in PostgreSQL).
- Production (`NODE_ENV=production`) requires `SMTP_HOST` to be configured.

## HR Employee Creation, Reporting Manager & Permission Assignment
- **Employee Creation & Access (`Step 5: Access & Reporting`):** Authorized HR users (`SUPER_ADMIN`, `HR_ADMIN`, and branch-scoped `HR_EXECUTIVE`) can assign a reporting manager, select an assignable role, grant permitted additional permissions, and provision the login account + invitation atomically.
- **Permission Resolution & Delegation:**
  - Effective permissions = `(Union of RolePermissions) ∪ (UserPermission GRANT) \ (UserPermission DENY)`.
  - `SUPER_ADMIN` can assign any role and grant any permission.
  - `HR_ADMIN` cannot assign `SUPER_ADMIN` or delegate restricted system-admin permissions (`ROLES_MANAGE`, `USERS_MANAGE`, `AUDIT_READ`).
  - `HR_EXECUTIVE` can only assign `EMPLOYEE`, `REPORTING_MANAGER`, `DEPARTMENT_HEAD` and grant permissions within a restricted allowlist that they personally hold.
  - Updating an employee's role or permissions revokes active `RefreshToken`s and takes effect immediately on subsequent API requests.
- **Reporting Manager History:** `EmployeeReportingHistory` records every manager change with `previousManagerId`, `newManagerId`, `effectiveDate`, `reason`, and `changedByUserId`; self-reporting, inactive managers, cross-scope assignments, and circular hierarchies are blocked on the backend.
