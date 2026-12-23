import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AccessScope, AuthUserDto } from '@hrms/shared';

export function assertBranchAccess(user: AuthUserDto, branchId: string): void {
  if (user.effectiveScope === AccessScope.ORGANIZATION) {
    return;
  }
  if (user.permittedBranchIds.includes(branchId)) {
    return;
  }
  throw new ForbiddenException(`Access denied for branch ${branchId}`);
}

@Injectable()
export class BranchScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      user?: AuthUserDto;
      params?: Record<string, string>;
      query?: Record<string, string>;
      body?: Record<string, unknown>;
    }>();

    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    if (user.effectiveScope === AccessScope.ORGANIZATION) {
      return true;
    }

    const branchId =
      request.params?.branchId ||
      request.query?.branchId ||
      (typeof request.body?.branchId === 'string' ? request.body.branchId : undefined);

    if (branchId) {
      assertBranchAccess(user, branchId);
    }

    return true;
  }
}
