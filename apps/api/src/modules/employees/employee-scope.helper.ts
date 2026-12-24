import { ForbiddenException, Injectable } from '@nestjs/common';
import { AccessScope, AuthUserDto, PermissionCode } from '@hrms/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class EmployeeScopeService {
  constructor(private readonly prisma: PrismaService) {}

  hasOrgWideEmployeeAccess(actor: AuthUserDto): boolean {
    return (
      actor.effectiveScope === AccessScope.ORGANIZATION ||
      actor.permissions.includes(PermissionCode.EMPLOYEE_VIEW_ALL_BRANCHES)
    );
  }

  async getReportingSubtreeIds(managerEmployeeId: string): Promise<string[]> {
    const visited = new Set<string>();
    let frontier = [managerEmployeeId];

    while (frontier.length > 0) {
      const reports = await this.prisma.employee.findMany({
        where: { reportingManagerId: { in: frontier } },
        select: { id: true },
      });
      const next: string[] = [];
      for (const r of reports) {
        if (!visited.has(r.id) && r.id !== managerEmployeeId) {
          visited.add(r.id);
          next.push(r.id);
        }
      }
      frontier = next;
    }

    return Array.from(visited);
  }

  async buildScopeWhere(actor: AuthUserDto): Promise<Prisma.EmployeeWhereInput> {
    if (this.hasOrgWideEmployeeAccess(actor)) {
      return {};
    }

    switch (actor.effectiveScope) {
      case AccessScope.BRANCH:
        return { branchId: { in: actor.permittedBranchIds } };
      case AccessScope.DEPARTMENT: {
        const filters: Prisma.EmployeeWhereInput[] = [];
        if (actor.permittedDepartmentIds.length > 0) {
          filters.push({ departmentId: { in: actor.permittedDepartmentIds } });
        }
        if (actor.permittedBranchIds.length > 0) {
          filters.push({ branchId: { in: actor.permittedBranchIds } });
        }
        return filters.length > 0 ? { AND: filters } : { id: '__none__' };
      }
      case AccessScope.REPORTING_TREE: {
        if (!actor.employeeId) return { id: '__none__' };
        const reportIds = await this.getReportingSubtreeIds(actor.employeeId);
        return { id: { in: [actor.employeeId, ...reportIds] } };
      }
      case AccessScope.SELF:
      default:
        return actor.employeeId ? { id: actor.employeeId } : { id: '__none__' };
    }
  }

  async assertCanAccessEmployee(
    actor: AuthUserDto,
    employee: { id: string; branchId: string; departmentId: string; reportingManagerId: string | null },
  ): Promise<void> {
    if (this.hasOrgWideEmployeeAccess(actor)) {
      return;
    }

    if (actor.employeeId && actor.employeeId === employee.id) {
      return;
    }

    switch (actor.effectiveScope) {
      case AccessScope.BRANCH:
        if (actor.permittedBranchIds.includes(employee.branchId)) return;
        break;
      case AccessScope.DEPARTMENT:
        if (
          actor.permittedDepartmentIds.includes(employee.departmentId) &&
          (actor.permittedBranchIds.length === 0 || actor.permittedBranchIds.includes(employee.branchId))
        ) {
          return;
        }
        break;
      case AccessScope.REPORTING_TREE:
        if (actor.employeeId) {
          const reportIds = await this.getReportingSubtreeIds(actor.employeeId);
          if (reportIds.includes(employee.id)) return;
        }
        break;
      default:
        break;
    }

    throw new ForbiddenException('You are not authorized to access this employee record');
  }
}
