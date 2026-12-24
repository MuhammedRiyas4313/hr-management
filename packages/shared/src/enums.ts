export enum RoleCode {
  SUPER_ADMIN = 'SUPER_ADMIN',
  HR_ADMIN = 'HR_ADMIN',
  HR_EXECUTIVE = 'HR_EXECUTIVE',
  BRANCH_ADMIN = 'BRANCH_ADMIN',
  DEPARTMENT_HEAD = 'DEPARTMENT_HEAD',
  REPORTING_MANAGER = 'REPORTING_MANAGER',
  FINANCE_ADMIN = 'FINANCE_ADMIN',
  EMPLOYEE = 'EMPLOYEE',
}

export enum AccessScope {
  ORGANIZATION = 'ORGANIZATION',
  BRANCH = 'BRANCH',
  DEPARTMENT = 'DEPARTMENT',
  REPORTING_TREE = 'REPORTING_TREE',
  SELF = 'SELF',
}

export enum PermissionCode {
  // Auth & Users
  USERS_READ = 'USERS_READ',
  USERS_MANAGE = 'USERS_MANAGE',
  ROLES_MANAGE = 'ROLES_MANAGE',
  AUDIT_READ = 'AUDIT_READ',

  // Branches & Organization
  BRANCHES_READ = 'BRANCHES_READ',
  BRANCHES_MANAGE = 'BRANCHES_MANAGE',
  DEPARTMENTS_READ = 'DEPARTMENTS_READ',
  DEPARTMENTS_MANAGE = 'DEPARTMENTS_MANAGE',
  DESIGNATIONS_READ = 'DESIGNATIONS_READ',
  DESIGNATIONS_MANAGE = 'DESIGNATIONS_MANAGE',
  SHIFTS_READ = 'SHIFTS_READ',
  SHIFTS_MANAGE = 'SHIFTS_MANAGE',
  HOLIDAYS_READ = 'HOLIDAYS_READ',
  HOLIDAYS_MANAGE = 'HOLIDAYS_MANAGE',

  // Employee Management & Lifecycle (Phase 2)
  EMPLOYEE_VIEW = 'employee.view',
  EMPLOYEE_CREATE = 'employee.create',
  EMPLOYEE_UPDATE = 'employee.update',
  EMPLOYEE_ARCHIVE = 'employee.archive',
  EMPLOYEE_VIEW_PERSONAL = 'employee.view_personal',
  EMPLOYEE_MANAGE_EMPLOYMENT = 'employee.manage_employment',
  EMPLOYEE_TRANSFER = 'employee.transfer',
  EMPLOYEE_VIEW_HISTORY = 'employee.view_history',
  EMPLOYEE_VIEW_ALL_BRANCHES = 'employee.view_all_branches',
  EMPLOYEE_MANAGE_DOCUMENTS = 'employee.manage_documents',
  EMPLOYEE_VERIFY_DOCUMENTS = 'employee.verify_documents',
  EMPLOYEE_VIEW_SENSITIVE_DATA = 'employee.view_sensitive_data',
  EMPLOYEE_ONBOARDING_MANAGE = 'employee.onboarding.manage',
  EMPLOYEE_ONBOARDING_VIEW = 'employee.onboarding.view',
  EMPLOYEE_SELF_VIEW = 'employee.self.view',
  EMPLOYEE_SELF_UPDATE = 'employee.self.update',
  EMPLOYEE_REPORT_VIEW = 'employee.report.view',

  // Employee Account Provisioning & Invitations
  EMPLOYEE_ACCOUNT_VIEW = 'employee.account.view',
  EMPLOYEE_ACCOUNT_PROVISION = 'employee.account.provision',
  EMPLOYEE_ACCOUNT_INVITE = 'employee.account.invite',
  EMPLOYEE_ACCOUNT_RESEND_INVITATION = 'employee.account.resend_invitation',
  EMPLOYEE_ACCOUNT_REVOKE_INVITATION = 'employee.account.revoke_invitation',
  EMPLOYEE_ACCOUNT_SUSPEND = 'employee.account.suspend',
  EMPLOYEE_ACCOUNT_ACTIVATE = 'employee.account.activate',
  EMPLOYEE_REPORTING_MANAGE = 'employee.reporting.manage',
  EMPLOYEE_ACCESS_MANAGE = 'employee.access.manage',
}

export enum UserAccountStatus {
  PENDING_ACTIVATION = 'PENDING_ACTIVATION',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REVOKED = 'REVOKED',
}

export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
  INTERN = 'INTERN',
  TEMPORARY = 'TEMPORARY',
}

export enum EmploymentStatus {
  DRAFT = 'DRAFT',
  ONBOARDING = 'ONBOARDING',
  PROBATION = 'PROBATION',
  ACTIVE = 'ACTIVE',
  NOTICE_PERIOD = 'NOTICE_PERIOD',
  RESIGNED = 'RESIGNED',
  TERMINATED = 'TERMINATED',
  RETIRED = 'RETIRED',
  ARCHIVED = 'ARCHIVED',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  NON_BINARY = 'NON_BINARY',
  PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY',
}

export enum MaritalStatus {
  SINGLE = 'SINGLE',
  MARRIED = 'MARRIED',
  DIVORCED = 'DIVORCED',
  WIDOWED = 'WIDOWED',
  PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY',
}

export enum BranchAssignmentType {
  PRIMARY = 'PRIMARY',
  TEMPORARY = 'TEMPORARY',
}

export enum BranchAssignmentStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum DocumentType {
  PROFILE_PHOTO = 'PROFILE_PHOTO',
  RESUME = 'RESUME',
  OFFER_LETTER = 'OFFER_LETTER',
  APPOINTMENT_LETTER = 'APPOINTMENT_LETTER',
  ID_PROOF = 'ID_PROOF',
  ADDRESS_PROOF = 'ADDRESS_PROOF',
  EDUCATION_CERTIFICATE = 'EDUCATION_CERTIFICATE',
  EXPERIENCE_LETTER = 'EXPERIENCE_LETTER',
  CONTRACT = 'CONTRACT',
  OTHER = 'OTHER',
}

export enum DocumentVerificationStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  REJECTED = 'REJECTED',
}

export enum OnboardingStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum OnboardingTaskStatus {
  PENDING = 'PENDING',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  SKIPPED = 'SKIPPED',
}

export enum WeekDay {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY',
}

export interface PaginatedQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
