import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PermissionCode, type DepartmentDto, type DesignationDto } from '@hrms/shared';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function OrganizationPage() {
  const user = useAuthStore((s) => s.user);
  const canManageDepts = user?.permissions.includes(PermissionCode.DEPARTMENTS_MANAGE);
  const canManageDesig = user?.permissions.includes(PermissionCode.DESIGNATIONS_MANAGE);
  const qc = useQueryClient();

  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [desigCode, setDesigCode] = useState('');
  const [desigTitle, setDesigTitle] = useState('');

  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiFetch<DepartmentDto[]>('/departments'),
  });

  const designationsQuery = useQuery({
    queryKey: ['designations'],
    queryFn: () => apiFetch<DesignationDto[]>('/designations'),
  });

  const createDept = useMutation({
    mutationFn: () =>
      apiFetch('/departments', {
        method: 'POST',
        body: JSON.stringify({ code: deptCode, name: deptName }),
      }),
    onSuccess: () => {
      setDeptCode('');
      setDeptName('');
      qc.invalidateQueries({ queryKey: ['departments'] });
    },
  });

  const createDesig = useMutation({
    mutationFn: () =>
      apiFetch('/designations', {
        method: 'POST',
        body: JSON.stringify({ code: desigCode, title: desigTitle }),
      }),
    onSuccess: () => {
      setDesigCode('');
      setDesigTitle('');
      qc.invalidateQueries({ queryKey: ['designations'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Departments & Designations</h2>
        <p className="text-sm text-muted-foreground">Organization structure master data.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5 space-y-4">
          <h3 className="font-semibold">Departments</h3>
          {canManageDepts && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createDept.mutate();
              }}
              className="flex gap-2"
            >
              <Input placeholder="Code (ENG)" value={deptCode} onChange={(e) => setDeptCode(e.target.value)} required />
              <Input placeholder="Name" value={deptName} onChange={(e) => setDeptName(e.target.value)} required />
              <Button type="submit" size="sm">Add</Button>
            </form>
          )}
          <div className="space-y-2">
            {departmentsQuery.data?.map((d) => (
              <div key={d.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
                <span className="font-medium">{d.name}</span>
                <Badge variant="outline">{d.code}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="font-semibold">Designations</h3>
          {canManageDesig && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createDesig.mutate();
              }}
              className="flex gap-2"
            >
              <Input placeholder="Code (SWE)" value={desigCode} onChange={(e) => setDesigCode(e.target.value)} required />
              <Input placeholder="Title" value={desigTitle} onChange={(e) => setDesigTitle(e.target.value)} required />
              <Button type="submit" size="sm">Add</Button>
            </form>
          )}
          <div className="space-y-2">
            {designationsQuery.data?.map((d) => (
              <div key={d.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
                <span className="font-medium">{d.title}</span>
                <Badge variant="outline">{d.code}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
