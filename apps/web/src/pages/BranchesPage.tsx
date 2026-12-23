import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PermissionCode, type BranchDto, type BranchHolidayDto, type ShiftDto } from '@hrms/shared';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function BranchesPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = user?.permissions.includes(PermissionCode.BRANCHES_MANAGE);
  const canManageShifts = user?.permissions.includes(PermissionCode.SHIFTS_MANAGE);
  const canManageHolidays = user?.permissions.includes(PermissionCode.HOLIDAYS_MANAGE);
  const qc = useQueryClient();

  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');

  const [shiftCode, setShiftCode] = useState('');
  const [shiftName, setShiftName] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');

  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState('');

  const branchesQuery = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiFetch<BranchDto[]>('/branches'),
  });

  const activeBranchId = selectedBranchId || branchesQuery.data?.[0]?.id || null;

  const shiftsQuery = useQuery({
    queryKey: ['branch-shifts', activeBranchId],
    enabled: Boolean(activeBranchId),
    queryFn: () => apiFetch<ShiftDto[]>(`/branches/${activeBranchId}/shifts`),
  });

  const holidaysQuery = useQuery({
    queryKey: ['branch-holidays', activeBranchId],
    enabled: Boolean(activeBranchId),
    queryFn: () => apiFetch<BranchHolidayDto[]>(`/branches/${activeBranchId}/holidays`),
  });

  const createBranch = useMutation({
    mutationFn: () =>
      apiFetch('/branches', {
        method: 'POST',
        body: JSON.stringify({ code, name, city: city || undefined }),
      }),
    onSuccess: () => {
      setCode('');
      setName('');
      setCity('');
      qc.invalidateQueries({ queryKey: ['branches'] });
    },
  });

  const createShift = useMutation({
    mutationFn: () =>
      apiFetch(`/branches/${activeBranchId}/shifts`, {
        method: 'POST',
        body: JSON.stringify({ code: shiftCode, name: shiftName, startTime, endTime }),
      }),
    onSuccess: () => {
      setShiftCode('');
      setShiftName('');
      qc.invalidateQueries({ queryKey: ['branch-shifts', activeBranchId] });
    },
  });

  const createHoliday = useMutation({
    mutationFn: () =>
      apiFetch(`/branches/${activeBranchId}/holidays`, {
        method: 'POST',
        body: JSON.stringify({ name: holidayName, holidayDate }),
      }),
    onSuccess: () => {
      setHolidayName('');
      setHolidayDate('');
      qc.invalidateQueries({ queryKey: ['branch-holidays', activeBranchId] });
    },
  });

  const onCreateBranch = (e: FormEvent) => {
    e.preventDefault();
    createBranch.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Branches & Locations</h2>
        <p className="text-sm text-muted-foreground">
          Manage office locations, branch shifts, and branch holidays.
        </p>
      </div>

      {canManage && (
        <Card className="p-5">
          <h3 className="font-semibold mb-3">Add Branch</h3>
          <form onSubmit={onCreateBranch} className="grid gap-3 md:grid-cols-4">
            <Input
              placeholder="Code (e.g. BLR-01)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <Input
              placeholder="Branch Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Button type="submit" disabled={createBranch.isPending}>
              Create Branch
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {branchesQuery.data?.map((b) => (
          <Card
            key={b.id}
            onClick={() => setSelectedBranchId(b.id)}
            className={`p-4 cursor-pointer transition-colors ${
              activeBranchId === b.id ? 'ring-2 ring-primary' : 'hover:bg-accent/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">{b.name}</span>
              <Badge variant={b.isActive ? 'default' : 'secondary'}>{b.code}</Badge>
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              {b.city || 'No city'} · {b.timezone}
            </div>
          </Card>
        ))}
      </div>

      {activeBranchId && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h3 className="font-semibold">Branch Shifts</h3>
            {canManageShifts && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createShift.mutate();
                }}
                className="grid gap-2 sm:grid-cols-2"
              >
                <Input
                  placeholder="Shift Code (GEN)"
                  value={shiftCode}
                  onChange={(e) => setShiftCode(e.target.value)}
                  required
                />
                <Input
                  placeholder="Shift Name"
                  value={shiftName}
                  onChange={(e) => setShiftName(e.target.value)}
                  required
                />
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" className="sm:col-span-2" disabled={createShift.isPending}>
                  Add Shift
                </Button>
              </form>
            )}
            <div className="space-y-2">
              {shiftsQuery.data?.map((s) => (
                <div key={s.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
                  <div>
                    <span className="font-medium">{s.name}</span>{' '}
                    <span className="text-muted-foreground">({s.code})</span>
                  </div>
                  <Badge variant="outline">
                    {s.startTime} - {s.endTime}
                  </Badge>
                </div>
              ))}
              {shiftsQuery.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">No shifts configured for this branch.</p>
              )}
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <h3 className="font-semibold">Branch Holidays</h3>
            {canManageHolidays && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createHoliday.mutate();
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <Input
                  placeholder="Holiday Name"
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  required
                />
                <Input
                  type="date"
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" disabled={createHoliday.isPending}>
                  Add
                </Button>
              </form>
            )}
            <div className="space-y-2">
              {holidaysQuery.data?.map((h) => (
                <div key={h.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
                  <span className="font-medium">{h.name}</span>
                  <Badge variant="outline">{h.holidayDate.slice(0, 10)}</Badge>
                </div>
              ))}
              {holidaysQuery.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">No holidays configured for this branch.</p>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
