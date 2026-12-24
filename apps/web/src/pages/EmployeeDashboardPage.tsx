import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { EmployeeStatsDto } from '@hrms/shared';
import { Card } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';

const PIE_COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2'];

export function EmployeeDashboardPage() {
  const statsQuery = useQuery({
    queryKey: ['employee-stats'],
    queryFn: () => apiFetch<EmployeeStatsDto>('/employees/stats'),
  });

  if (statsQuery.isLoading) {
    return <div className="text-sm text-muted-foreground">Loading employee analytics...</div>;
  }

  if (statsQuery.isError || !statsQuery.data) {
    return (
      <Card className="p-6 text-sm text-destructive">
        Failed to load employee statistics.
      </Card>
    );
  }

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Employee Overview</h2>
        <p className="text-sm text-muted-foreground">
          Real-time workforce distribution across branches and departments.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Total Employees</div>
          <div className="text-2xl font-bold mt-1">{stats.totalEmployees}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Active</div>
          <div className="text-2xl font-bold mt-1">{stats.activeEmployees}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">On Probation</div>
          <div className="text-2xl font-bold mt-1">{stats.probationEmployees}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Notice Period</div>
          <div className="text-2xl font-bold mt-1">{stats.noticePeriodEmployees}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">New Joiners (Month)</div>
          <div className="text-2xl font-bold mt-1">{stats.newJoinersThisMonth}</div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold mb-4">Employees by Branch</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byBranch}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="branchName" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold mb-4">Employees by Department</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.byDepartment}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="departmentName" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="font-semibold mb-4">Employment Type Distribution</h3>
        <div className="h-64 flex items-center justify-center">
          {stats.byEmploymentType.length === 0 ? (
            <p className="text-sm text-muted-foreground">No employee records yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.byEmploymentType}
                  dataKey="count"
                  nameKey="employmentType"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {stats.byEmploymentType.map((entry, idx) => (
                    <Cell key={entry.employmentType} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>
    </div>
  );
}
