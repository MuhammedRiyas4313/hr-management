import {
  BranchAssignmentStatus,
  BranchAssignmentType,
  DocumentType,
  DocumentVerificationStatus,
  EmploymentStatus,
  EmploymentType,
  Gender,
  MaritalStatus,
  OnboardingStatus,
  OnboardingTaskStatus,
} from '../enums';

export interface EmployeeSummaryDto {
  id: string;
  employeeCode: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  displayName: string;
  profilePhoto: string | null;
  officialEmail: string | null;
  mobileNumber: string | null;
  joiningDate: string;
  employmentType: EmploymentType;
  employmentStatus: EmploymentStatus;
  branch: { id: string; code: string; name: string };
  department: { id: string; code: string; name: string };
  designation: { id: string; code: string; title: string };
  reportingManager: { id: string; employeeCode: string; displayName: string } | null;
}

export interface EmployeeDetailDto extends EmployeeSummaryDto {
  workLocation: string | null;
  confirmationDate: string | null;
  probationEndDate: string | null;
  userId: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
  createdAt: string;
  updatedAt: string;
  // Personal fields (present only when authorized)
  dateOfBirth?: string | null;
  gender?: Gender | null;
  maritalStatus?: MaritalStatus | null;
  personalEmail?: string | null;
  alternateMobileNumber?: string | null;
  currentAddress?: string | null;
  permanentAddress?: string | null;
  emergencyContactName?: string | null;
  emergencyContactRelationship?: string | null;
  emergencyContactNumber?: string | null;
  bloodGroup?: string | null;
  // Sensitive fields (present only when employee.view_sensitive_data is granted)
  sensitiveInfo?: {
    nationalIdNumber: string | null;
    taxIdNumber: string | null;
    passportNumber: string | null;
    bankAccountSummary: string | null;
    medicalNotes: string | null;
  } | null;
}

export interface EmployeeStatsDto {
  totalEmployees: number;
  activeEmployees: number;
  probationEmployees: number;
  noticePeriodEmployees: number;
  newJoinersThisMonth: number;
  byBranch: Array<{ branchId: string; branchName: string; count: number }>;
  byDepartment: Array<{ departmentId: string; departmentName: string; count: number }>;
  byEmploymentType: Array<{ employmentType: EmploymentType; count: number }>;
}

export interface EmployeeHistoryDto {
  id: string;
  employeeId: string;
  changeType: string;
  previousValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
  changedByUserId: string | null;
  createdAt: string;
}

export interface EmployeeBranchAssignmentDto {
  id: string;
  employeeId: string;
  branchId: string;
  branch: { id: string; code: string; name: string };
  assignmentType: BranchAssignmentType;
  status: BranchAssignmentStatus;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
  createdAt: string;
}

export interface EmployeeLifecycleEventDto {
  id: string;
  employeeId: string;
  eventType: string;
  title: string;
  description: string | null;
  effectiveDate: string;
  metadata: Record<string, unknown> | null;
  performedByUserId: string | null;
  createdAt: string;
}

export interface EmployeeDocumentDto {
  id: string;
  employeeId: string;
  documentType: DocumentType;
  documentName: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  issueDate: string | null;
  expiryDate: string | null;
  uploadedAt: string;
  verificationStatus: DocumentVerificationStatus;
  verifiedAt: string | null;
  rejectionReason: string | null;
  isSuperseded: boolean;
}

export interface OnboardingTemplateTaskDto {
  id: string;
  title: string;
  description: string | null;
  defaultOwnerRole: string | null;
  dueDaysFromStart: number;
  sortOrder: number;
  isRequired: boolean;
}

export interface OnboardingTemplateDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  tasks: OnboardingTemplateTaskDto[];
}

export interface EmployeeOnboardingTaskDto {
  id: string;
  title: string;
  description: string | null;
  assignedToUserId: string | null;
  dueDate: string | null;
  status: OnboardingTaskStatus;
  completedAt: string | null;
  notes: string | null;
  sortOrder: number;
}

export interface EmployeeOnboardingDto {
  id: string;
  employeeId: string;
  templateId: string | null;
  status: OnboardingStatus;
  startDate: string;
  completedAt: string | null;
  notes: string | null;
  progressPercent: number;
  completedTasks: number;
  totalTasks: number;
  tasks: EmployeeOnboardingTaskDto[];
}

export interface EmployeeAccountAccessDto {
  employeeId: string;
  officialEmail: string | null;
  hasUserAccount: boolean;
  userId: string | null;
  accountStatus: string | null;
  roles: string[];
  activatedAt: string | null;
  suspendedAt: string | null;
  lastLoginAt: string | null;
  latestInvitation: {
    id: string;
    status: 'PENDING' | 'USED' | 'REVOKED' | 'EXPIRED';
    sentAt: string;
    expiresAt: string;
    usedAt: string | null;
    revokedAt: string | null;
  } | null;
}

export interface ProvisionAccountResponseDto {
  accountAccess: EmployeeAccountAccessDto;
  emailSent: boolean;
  devInvitationPreview?: {
    activationUrl: string;
    expiresAt: string;
    note: string;
  };
}

export interface ValidateInvitationResponseDto {
  valid: boolean;
  reason?: string;
  expiresAt?: string;
  employeeName?: string;
  officialEmailMasked?: string;
}

export interface ManagerOptionDto {
  id: string;
  employeeCode: string;
  displayName: string;
  designationTitle: string;
  departmentName: string;
  branchName: string;
}

export interface ReportingHistoryItemDto {
  id: string;
  employeeId: string;
  previousManager: { id: string; employeeCode: string; displayName: string } | null;
  newManager: { id: string; employeeCode: string; displayName: string } | null;
  effectiveDate: string;
  reason: string | null;
  changedBy: { id: string; fullName: string } | null;
  createdAt: string;
}

export interface AssignableRoleDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: string;
  assignable: boolean;
  permissionCodes: string[];
}

export interface GrantablePermissionDto {
  id: string;
  code: string;
  module: string;
  groupLabel: string;
  description: string | null;
  grantable: boolean;
}

export interface EmployeeEffectiveAccessDto {
  employeeId: string;
  userId: string | null;
  roleCodes: string[];
  inheritedPermissionCodes: string[];
  additionalGrantCodes: string[];
  explicitDenyCodes: string[];
  effectivePermissionCodes: string[];
  lastUpdatedAt: string | null;
  lastUpdatedBy: string | null;
}
