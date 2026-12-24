# Phase 1 — Foundation, Authentication, RBAC & Multi-Branch Core

## Implemented Scope
- **Monorepo:** `packages/shared`, `apps/api` (NestJS `/api/v1`), `apps/web` (React + Vite + TypeScript + React Router + Tailwind CSS + shadcn/ui primitives + TanStack Query + Zustand + Light/Dark themes).
- **Database & Prisma:** `User`, `Role`, `Permission`, `RolePermission`, `UserRole`, `UserBranchScope`, `UserDepartmentScope`, `RefreshToken`, `AuditLog`, `Branch`, `Department`, `BranchDepartment`, `Designation`, `Shift`, `BranchHoliday`.
- **Auth & RBAC:**
  - Argon2id password hashing (`argon2`).
  - JWT access tokens + SHA-256 hashed refresh tokens with rotation & reuse detection.
  - Mandatory `mustChangePassword` enforcement on first login (`403 MUST_CHANGE_PASSWORD` on non-auth routes until changed).
  - `PermissionsGuard` and `BranchScopeGuard` (`ORGANIZATION`, `BRANCH`, `DEPARTMENT`, `REPORTING_TREE`, `SELF`).
- **Seeding & Production Bootstrap:**
  - Development seed (`pnpm prisma:seed`): idempotently creates `admin@admin.com` / `admin@1234` (`SUPER_ADMIN`, `mustChangePassword=true`) in non-production environments without overwriting existing administrator passwords.
  - Production bootstrap (`pnpm bootstrap:admin`): requires `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` (min 12 chars, non-default) and creates the initial `SUPER_ADMIN` only if none exists.

---

## Local Development Setup (Local PostgreSQL)

Docker Desktop is **not required** for local development, migrations, seeding, or testing. (`docker-compose.yml` is retained only for optional containerized environments.)

### 1. Local PostgreSQL Installation
1. Install **PostgreSQL 16** (or 15+) on Windows/macOS/Linux and ensure the PostgreSQL service is running on `localhost:5432`.
2. Ensure you have a PostgreSQL role/user with privileges to create databases and tables (e.g., `postgres` or a dedicated local user).

### 2. Create the `hrms_dev` Database
Using `psql` (or pgAdmin):
```sql
CREATE DATABASE hrms_dev;
```

### 3. Environment Configuration
1. Copy `.env.example` to `apps/api/.env` (`.env` is gitignored; never commit real credentials):
   ```powershell
   Copy-Item .env.example apps/api/.env
   ```
2. Update `DATABASE_URL` in `apps/api/.env` with your local PostgreSQL credentials:
   ```env
   DATABASE_URL="postgresql://<pg_user>:<pg_password>@localhost:5432/hrms_dev?schema=public"
   ```
3. Set strong `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values in `apps/api/.env`.

### 4. Prisma Validation, Migrations, Client Generation & Seeding
```powershell
pnpm install
pnpm prisma:validate
pnpm prisma:migrate -- --name init
pnpm prisma:generate
pnpm prisma:seed
```
> Running `pnpm prisma:seed` multiple times is safe and idempotent: existing administrator passwords are never overwritten.

### 5. Running & Testing the Application
Start the backend API (`/api/v1`) and React Vite frontend in separate terminals:
```powershell
pnpm dev:api
pnpm dev:web
```
Run checks and tests:
```powershell
pnpm typecheck
pnpm test
pnpm test:e2e
```

---

## Authentication & Employee Account Provisioning
- Employees do **not** self-register. Authorized HR / `SUPER_ADMIN` users provision an account (`PENDING_ACTIVATION`) from the employee's profile, which sends a single-use 24-hour invitation link (`/activate-account?token=...`).
- Only SHA-256 hashes of invitation tokens are stored in `EmployeeInvitation`; passwords are set by the employee during activation and hashed with **Argon2id**.
- Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `APP_WEB_URL` in `apps/api/.env`. When `SMTP_HOST` is empty in development, authorized admins receive an in-UI activation link preview.
