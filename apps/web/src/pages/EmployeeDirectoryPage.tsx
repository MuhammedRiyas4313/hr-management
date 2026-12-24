import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, List, Plus, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  EmploymentStatus,
  EmploymentType,
  PermissionCode,
  type BranchDto,
  type DepartmentDto,
  type EmployeeSummaryDto,
  type PaginatedResponse,
} from '@hrms/shared';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function EmployeeDirectoryPage() {
  const user = useAuthStore((s) => s.user);
  const canCreate = user?.permissions.includes(PermissionCode.EMPLOYEE_CREATE);

  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'employeeCode' | 'displayName' | 'joiningDate'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const branchesQuery = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiFetch<BranchDto[]>('/branches'),
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiFetch<DepartmentDto[]>('/departments'),
  });

  const params = new URLSearchParams({
    page: String(page),
    limit: '12',
    sortBy,
    sortOrder,
  });
  if (search.trim()) params.set('search', search.trim());
  if (branchId) params.set('branchId', branchId);
  if (departmentId) params.set('departmentId', departmentId);
  if (employmentStatus) params.set('employmentStatus', employmentStatus);
  if (employmentType) params.set('employmentType', employmentType);

  const employeesQuery = useQuery({
    queryKey: ['employees', params.toString()],
    queryFn: () => apiFetch<PaginatedResponse<EmployeeSummaryDto>>(`/employees?${params.toString()}`),
  });

  const clearFilters = () => {
    setSearch('');
    setBranchId('');
    setDepartmentId('');
    setEmploymentStatus('');
    setEmploymentType('');
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Employee Directory</h2>
          <p className="text-sm text-muted-foreground">
            Search and manage employees across your permitted branches and departments.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border bg-card p-0.5">
            <Button
              type="button"
              variant={viewMode === 'table' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
            >
              <List className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={viewMode === 'card' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('card')}
              aria-label="Card view"
            >
              <LayoutGrid className="h-4 w-4" />
            </Button>
          </div>
          {canCreate && (
            <Link to="/employees/new">
              <Button>
                <Plus className="h-4 w-4 mr-1.5" />
                Add Employee
              </Button>
            </Link>
          )}
        </div>
      </div>

      <Card className="p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search name, code, email, mobile..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Branches</option>
            {branchesQuery.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Departments</option>
            {departmentsQuery.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Select
            value={employmentStatus}
            onChange={(e) => {
              setEmploymentStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            {Object.values(EmploymentStatus).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
          <Select
            value={employmentType}
            onChange={(e) => {
              setEmploymentType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Types</option>
            {Object.values(EmploymentType).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span>Sort:</span>
            <Select
              className="h-7 w-36 text-xs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
            >
              <option value="createdAt">Newest</option>
              <option value="displayName">Name</option>
              <option value="employeeCode">Employee Code</option>
              <option value="joiningDate">Joining Date</option>
            </Select>
            <Select
              className="h-7 w-24 text-xs"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as any)}
            >
              <option value="desc">Desc</option>
              <option value="asc">Asc</option>
            </Select>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            <X className="h-3.5 w-3.5 mr-1" />
            Clear Filters
          </Button>
        </div>
      </Card>

      {employeesQuery.isLoading && (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading employees...</Card>
      )}

      {employeesQuery.isError && (
        <Card className="p-8 text-center text-sm text-destructive">
          Failed to load employees. Please verify your permissions.
        </Card>
      )}

      {employeesQuery.data && employeesQuery.data.items.length === 0 && (
        <Card className="p-10 text-center space-y-2">
          <p className="font-medium">No employees found</p>
          <p className="text-sm text-muted-foreground">
            Try adjusting your search or filter criteria.
          </p>
        </Card>
      )}

      {employeesQuery.data && employeesQuery.data.items.length > 0 && viewMode === 'table' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b text-left">
                <tr>
                  <th className="p-3 font-medium">Employee</th>
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 font-medium">Branch / Dept</th>
                  <th className="p-3 font-medium">Designation</th>
                  <th className="p-3 font-medium">Manager</th>
                  <th className="p-3 font-medium">Type</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {employeesQuery.data.items.map((emp) => (
                  <tr key={emp.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="p-3">
                      <Link to={`/employees/${emp.id}`} className="flex items-center gap-2.5 group">
                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold">
                          {getInitials(emp.displayName)}
                        </div>
                        <div>
                          <div className="font-medium group-hover:underline">{emp.displayName}</div>
                          <div className="text-xs text-muted-foreground">{emp.officialEmail || '—'}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="p-3 font-mono text-xs">{emp.employeeCode}</td>
                    <td className="p-3">
                      <div>{emp.branch.name}</div>
                      <div className="text-xs text-muted-foreground">{emp.department.name}</div>
                    </td>
                    <td className="p-3">{emp.designation.title}</td>
                    <td className="p-3 text-muted-foreground">
                      {emp.reportingManager ? emp.reportingManager.displayName : '—'}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline">{emp.employmentType}</Badge>
                    </td>
                    <td className="p-3">
                      <Badge>{emp.employmentStatus}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {employeesQuery.data && employeesQuery.data.items.length > 0 && viewMode === 'card' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {employeesQuery.data.items.map((emp) => (
            <Link key={emp.id} to={`/employees/${emp.id}`}>
              <Card className="p-4 hover:bg-accent/30 transition-colors space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold">
                      {getInitials(emp.displayName)}
                    </div>
                    <div>
                      <div className="font-semibold">{emp.displayName}</div>
                      <div className="text-xs font-mono text-muted-foreground">{emp.employeeCode}</div>
                    </div>
                  </div>
                  <Badge>{emp.employmentStatus}</Badge>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <div>{emp.designation.title} · {emp.department.name}</div>
                  <div>{emp.branch.name}</div>
                  <div>Joined: {emp.joiningDate.slice(0, 10)}</div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {employeesQuery.data && employeesQuery.data.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {employeesQuery.data.page} of {employeesQuery.data.totalPages} ({employeesQuery.data.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= employeesQuery.data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
