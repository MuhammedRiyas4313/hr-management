import { useQuery } from '@tanstack/react-query';
import type { PaginatedResponse } from '@hrms/shared';
import { Badge, Card } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  userRoles: Array<{ role: { code: string; name: string; scope: string } }>;
}

export function UsersPage() {
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () => apiFetch<PaginatedResponse<UserRow>>('/users'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Users & Access Control</h2>
        <p className="text-sm text-muted-foreground">
          Role-based and branch-scoped user accounts.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b">
              <tr className="text-left">
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Email</th>
                <th className="p-3 font-medium">Roles</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {usersQuery.data?.items.map((u) => (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="p-3 font-medium">{u.fullName}</td>
                  <td className="p-3 text-muted-foreground">{u.email}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1">
                      {u.userRoles.map((ur) => (
                        <Badge key={ur.role.code} variant="secondary">
                          {ur.role.code}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="p-3">
                    <Badge variant={u.isActive ? 'default' : 'outline'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
