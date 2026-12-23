import { useQuery } from '@tanstack/react-query';
import type { BranchDto, DepartmentDto } from '@hrms/shared';
import { Badge, Card } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const branchesQuery = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiFetch<BranchDto[]>('/branches'),
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiFetch<DepartmentDto[]>('/departments'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Welcome, {user?.fullName}</h2>
        <p className="text-sm text-muted-foreground">
          Phase 1 Foundation — Authentication, RBAC & Multi-Branch Core
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5 space-y-1">
          <div className="text-sm text-muted-foreground">Accessible Branches</div>
          <div className="text-3xl font-bold">{branchesQuery.data?.length ?? '—'}</div>
        </Card>
        <Card className="p-5 space-y-1">
          <div className="text-sm text-muted-foreground">Departments</div>
          <div className="text-3xl font-bold">{departmentsQuery.data?.length ?? '—'}</div>
        </Card>
        <Card className="p-5 space-y-2">
          <div className="text-sm text-muted-foreground">Assigned Roles</div>
          <div className="flex flex-wrap gap-1.5">
            {user?.roles.map((r) => (
              <Badge key={r.code}>{r.name}</Badge>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
