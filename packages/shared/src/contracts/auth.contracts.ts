import { AccessScope, PermissionCode, RoleCode } from '../enums';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface AuthUserRoleSummary {
  code: RoleCode | string;
  name: string;
  scope: AccessScope;
}

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  employeeId: string | null;
  primaryBranchId: string | null;
  permittedBranchIds: string[];
  permittedDepartmentIds: string[];
  roles: AuthUserRoleSummary[];
  permissions: (PermissionCode | string)[];
  effectiveScope: AccessScope;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}
