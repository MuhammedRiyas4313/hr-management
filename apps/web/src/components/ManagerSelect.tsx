import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ManagerOptionDto } from '@hrms/shared';
import { Input, Select } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';

interface ManagerSelectProps {
  value: string;
  onChange: (managerId: string) => void;
  excludeEmployeeId?: string;
}

export function ManagerSelect({ value, onChange, excludeEmployeeId }: ManagerSelectProps) {
  const [search, setSearch] = useState('');

  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (excludeEmployeeId) params.set('excludeEmployeeId', excludeEmployeeId);

  const optionsQuery = useQuery({
    queryKey: ['manager-options', params.toString()],
    queryFn: () => apiFetch<ManagerOptionDto[]>(`/employees/manager-options?${params.toString()}`),
  });

  return (
    <div className="space-y-2">
      <Input
        placeholder="Filter active managers by name or code..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Unassigned (No Reporting Manager)</option>
        {optionsQuery.data?.map((m) => (
          <option key={m.id} value={m.id}>
            {m.displayName} ({m.employeeCode}) — {m.designationTitle} · {m.departmentName}
          </option>
        ))}
      </Select>
    </div>
  );
}
