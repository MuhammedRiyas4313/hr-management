import { SetMetadata } from '@nestjs/common';
import { PermissionCode } from '@hrms/shared';

export const PERMISSIONS_KEY = 'required_permissions';
export const RequirePermissions = (...permissions: (PermissionCode | string)[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const ALLOW_PASSWORD_CHANGE_PENDING_KEY = 'allow_password_change_pending';
export const AllowPasswordChangePending = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_PENDING_KEY, true);
