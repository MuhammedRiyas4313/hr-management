import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import {
  DocumentType,
  DocumentVerificationStatus,
  OnboardingTaskStatus,
  PermissionCode,
  type AssignableRoleDto,
  type BranchDto,
  type EmployeeAccountAccessDto,
  type EmployeeBranchAssignmentDto,
  type EmployeeDetailDto,
  type EmployeeDocumentDto,
  type EmployeeEffectiveAccessDto,
  type EmployeeHistoryDto,
  type EmployeeLifecycleEventDto,
  type EmployeeOnboardingDto,
  type GrantablePermissionDto,
  type OnboardingTemplateDto,
  type ProvisionAccountResponseDto,
  type ReportingHistoryItemDto,
} from '@hrms/shared';
import { ManagerSelect } from '@/components/ManagerSelect';
import { PermissionPicker } from '@/components/PermissionPicker';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { apiDownload, apiFetch, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

type TabKey = 'overview' | 'personal' | 'employment' | 'documents' | 'onboarding' | 'history' | 'timeline';

export function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();

  const [tab, setTab] = useState<TabKey>('overview');
  const [showTransfer, setShowTransfer] = useState(false);
  const [newBranchId, setNewBranchId] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [transferReason, setTransferReason] = useState('');

  const [docFile, setDocFile] = useState<File | null>(null);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState<DocumentType>(DocumentType.ID_PROOF);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  const canTransfer = user?.permissions.includes(PermissionCode.EMPLOYEE_TRANSFER);
  const canArchive = user?.permissions.includes(PermissionCode.EMPLOYEE_ARCHIVE);
  const canManageDocs = user?.permissions.includes(PermissionCode.EMPLOYEE_MANAGE_DOCUMENTS);
  const canVerifyDocs = user?.permissions.includes(PermissionCode.EMPLOYEE_VERIFY_DOCUMENTS);
  const canManageOnboarding = user?.permissions.includes(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE);
  const canViewAccount = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_VIEW);
  const canProvisionAccount = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION);
  const canResendInvite = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_RESEND_INVITATION);
  const canRevokeInvite = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_REVOKE_INVITATION);
  const canSuspendAccount = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_SUSPEND);
  const canActivateAccount = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_ACTIVATE);
  const canManageReporting = user?.permissions.includes(PermissionCode.EMPLOYEE_REPORTING_MANAGE);
  const canManageAccess = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE);
  const canViewHistory = user?.permissions.includes(PermissionCode.EMPLOYEE_VIEW_HISTORY);

  const [showChangeManager, setShowChangeManager] = useState(false);
  const [newManagerId, setNewManagerId] = useState('');
  const [managerEffDate, setManagerEffDate] = useState(new Date().toISOString().slice(0, 10));
  const [managerReason, setManagerReason] = useState('');
  const [managerError, setManagerError] = useState<string | null>(null);

  const [editingAccess, setEditingAccess] = useState(false);
  const [editRoleCode, setEditRoleCode] = useState('');
  const [editAdditionalPerms, setEditAdditionalPerms] = useState<string[]>([]);
  const [accessSaveError, setAccessSaveError] = useState<string | null>(null);

  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = useState<string | null>(null);

  const accountQuery = useQuery({
    queryKey: ['employee-account', id],
    enabled: Boolean(id) && Boolean(canViewAccount),
    queryFn: () => apiFetch<EmployeeAccountAccessDto>(`/employees/${id}/account`),
  });

  const effectiveAccessQuery = useQuery({
    queryKey: ['employee-effective-access', id],
    enabled: Boolean(id) && Boolean(canViewAccount),
    queryFn: () => apiFetch<EmployeeEffectiveAccessDto>(`/employees/${id}/account/access`),
  });

  const reportingHistoryQuery = useQuery({
    queryKey: ['employee-reporting-history', id],
    enabled: Boolean(id) && Boolean(canViewHistory || canManageReporting),
    queryFn: () => apiFetch<ReportingHistoryItemDto[]>(`/employees/${id}/reporting-history`),
  });

  const rolesQuery = useQuery({
    queryKey: ['assignable-roles'],
    enabled: editingAccess && Boolean(canManageAccess),
    queryFn: () => apiFetch<AssignableRoleDto[]>('/access/assignable-roles'),
  });

  const permsQuery = useQuery({
    queryKey: ['grantable-permissions'],
    enabled: editingAccess && Boolean(canManageAccess),
    queryFn: () => apiFetch<GrantablePermissionDto[]>('/access/grantable-permissions'),
  });

  const changeManagerMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/employees/${id}/reporting-manager`, {
        method: 'PATCH',
        body: JSON.stringify({
          newManagerId: newManagerId || null,
          effectiveDate: managerEffDate,
          reason: managerReason || undefined,
        }),
      }),
    onSuccess: () => {
      setShowChangeManager(false);
      setManagerReason('');
      setManagerError(null);
      qc.invalidateQueries({ queryKey: ['employee', id] });
      qc.invalidateQueries({ queryKey: ['employee-reporting-history', id] });
      qc.invalidateQueries({ queryKey: ['employee-history', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
    onError: (err) => setManagerError(err instanceof ApiError ? err.message : 'Failed to update manager'),
  });

  const saveAccessMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/employees/${id}/account/access`, {
        method: 'PATCH',
        body: JSON.stringify({
          roleCode: editRoleCode,
          additionalPermissionCodes: editAdditionalPerms,
        }),
      }),
    onSuccess: () => {
      setEditingAccess(false);
      setAccessSaveError(null);
      setAccountNotice('Employee role and permissions updated.');
      qc.invalidateQueries({ queryKey: ['employee-effective-access', id] });
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
    },
    onError: (err) => setAccessSaveError(err instanceof ApiError ? err.message : 'Failed to update access'),
  });

  const provisionMutation = useMutation({
    mutationFn: () => apiFetch<ProvisionAccountResponseDto>(`/employees/${id}/account/provision`, { method: 'POST' }),
    onSuccess: (res) => {
      setAccountError(null);
      setAccountNotice(
        res.emailSent
          ? 'Login account provisioned and invitation email sent.'
          : 'Login account provisioned (development invitation preview generated).',
      );
      setDevPreviewUrl(res.devInvitationPreview?.activationUrl ?? null);
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
      qc.invalidateQueries({ queryKey: ['employee', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
    onError: (err) => setAccountError(err instanceof ApiError ? err.message : 'Provisioning failed'),
  });

  const resendInviteMutation = useMutation({
    mutationFn: () => apiFetch<ProvisionAccountResponseDto>(`/employees/${id}/account/resend-invitation`, { method: 'POST' }),
    onSuccess: (res) => {
      setAccountError(null);
      setAccountNotice(
        res.emailSent
          ? 'Invitation resent via email.'
          : 'Invitation regenerated (development preview updated).',
      );
      setDevPreviewUrl(res.devInvitationPreview?.activationUrl ?? null);
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
    },
    onError: (err) => setAccountError(err instanceof ApiError ? err.message : 'Failed to resend invitation'),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: () => apiFetch(`/employees/${id}/account/revoke-invitation`, { method: 'POST' }),
    onSuccess: () => {
      setAccountError(null);
      setAccountNotice('Pending invitation revoked.');
      setDevPreviewUrl(null);
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
    },
    onError: (err) => setAccountError(err instanceof ApiError ? err.message : 'Failed to revoke invitation'),
  });

  const suspendMutation = useMutation({
    mutationFn: () => apiFetch(`/employees/${id}/account/suspend`, { method: 'POST' }),
    onSuccess: () => {
      setAccountError(null);
      setAccountNotice('User account suspended.');
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
    },
    onError: (err) => setAccountError(err instanceof ApiError ? err.message : 'Failed to suspend account'),
  });

  const reactivateMutation = useMutation({
    mutationFn: () => apiFetch(`/employees/${id}/account/activate`, { method: 'POST' }),
    onSuccess: () => {
      setAccountError(null);
      setAccountNotice('User account reactivated.');
      qc.invalidateQueries({ queryKey: ['employee-account', id] });
    },
    onError: (err) => setAccountError(err instanceof ApiError ? err.message : 'Failed to reactivate account'),
  });

  const empQuery = useQuery({
    queryKey: ['employee', id],
    enabled: Boolean(id),
    queryFn: () => apiFetch<EmployeeDetailDto>(`/employees/${id}`),
  });

  const branchesQuery = useQuery({
    queryKey: ['branches'],
    enabled: showTransfer,
    queryFn: () => apiFetch<BranchDto[]>('/branches'),
  });

  const docsQuery = useQuery({
    queryKey: ['employee-docs', id],
    enabled: Boolean(id) && (tab === 'documents' || tab === 'overview'),
    queryFn: () => apiFetch<EmployeeDocumentDto[]>(`/employees/${id}/documents`),
  });

  const onboardingQuery = useQuery({
    queryKey: ['employee-onboarding', id],
    enabled: Boolean(id) && (tab === 'onboarding' || tab === 'overview'),
    queryFn: () => apiFetch<EmployeeOnboardingDto | null>(`/employees/${id}/onboarding`),
  });

  const templatesQuery = useQuery({
    queryKey: ['onboarding-templates'],
    enabled: tab === 'onboarding' && Boolean(canManageOnboarding),
    queryFn: () => apiFetch<OnboardingTemplateDto[]>('/onboarding/templates'),
  });

  const historyQuery = useQuery({
    queryKey: ['employee-history', id],
    enabled: Boolean(id) && tab === 'history',
    queryFn: () => apiFetch<EmployeeHistoryDto[]>(`/employees/${id}/history`),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['employee-assignments', id],
    enabled: Boolean(id) && tab === 'history',
    queryFn: () => apiFetch<EmployeeBranchAssignmentDto[]>(`/employees/${id}/branch-assignments`),
  });

  const timelineQuery = useQuery({
    queryKey: ['employee-timeline', id],
    enabled: Boolean(id) && (tab === 'timeline' || tab === 'overview'),
    queryFn: () => apiFetch<EmployeeLifecycleEventDto[]>(`/employees/${id}/timeline`),
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/employees/${id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          newBranchId,
          effectiveFrom: transferDate,
          reason: transferReason,
        }),
      }),
    onSuccess: () => {
      setShowTransfer(false);
      setTransferReason('');
      qc.invalidateQueries({ queryKey: ['employee', id] });
      qc.invalidateQueries({ queryKey: ['employee-history', id] });
      qc.invalidateQueries({ queryKey: ['employee-assignments', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (reason: string) =>
      apiFetch(`/employees/${id}/archive`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
  });

  const uploadDocMutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      if (docFile) fd.append('file', docFile);
      fd.append('documentType', docType);
      fd.append('documentName', docName);
      return apiFetch(`/employees/${id}/documents`, { method: 'POST', body: fd });
    },
    onSuccess: () => {
      setDocFile(null);
      setDocName('');
      qc.invalidateQueries({ queryKey: ['employee-docs', id] });
    },
  });

  const verifyDocMutation = useMutation({
    mutationFn: ({ docId, status }: { docId: string; status: DocumentVerificationStatus }) =>
      apiFetch(`/employees/${id}/documents/${docId}/verify`, {
        method: 'POST',
        body: JSON.stringify({
          verificationStatus: status,
          rejectionReason: status === DocumentVerificationStatus.REJECTED ? 'Rejected by HR' : undefined,
        }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['employee-docs', id] }),
  });

  const assignOnboardingMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/employees/${id}/onboarding`, {
        method: 'POST',
        body: JSON.stringify({ templateId: selectedTemplateId }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-onboarding', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: OnboardingTaskStatus }) =>
      apiFetch(`/employees/${id}/onboarding/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee-onboarding', id] });
      qc.invalidateQueries({ queryKey: ['employee-timeline', id] });
    },
  });

  if (empQuery.isLoading) return <div className="text-sm text-muted-foreground">Loading profile...</div>;
  if (empQuery.isError || !empQuery.data) {
    return <Card className="p-6 text-sm text-destructive">Unable to load employee profile.</Card>;
  }

  const emp = empQuery.data;

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'personal', label: 'Personal Information' },
    { key: 'employment', label: 'Employment' },
    { key: 'documents', label: 'Documents' },
    { key: 'onboarding', label: 'Onboarding' },
    { key: 'history', label: 'Employment History' },
    { key: 'timeline', label: 'Lifecycle Timeline' },
  ];

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-2xl font-bold tracking-tight">{emp.displayName}</h2>
              <Badge variant="outline">{emp.employeeCode}</Badge>
              <Badge>{emp.employmentStatus}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {emp.designation.title} · {emp.department.name} · {emp.branch.name}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canTransfer && emp.employmentStatus !== 'ARCHIVED' && (
              <Button variant="outline" onClick={() => setShowTransfer((v) => !v)}>
                Transfer Branch
              </Button>
            )}
            {canArchive && emp.employmentStatus !== 'ARCHIVED' && (
              <Button
                variant="destructive"
                onClick={() => {
                  const reason = window.prompt('Enter archive reason:');
                  if (reason && reason.trim().length >= 3) {
                    archiveMutation.mutate(reason.trim());
                  }
                }}
              >
                Archive
              </Button>
            )}
          </div>
        </div>

        {showTransfer && (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              transferMutation.mutate();
            }}
            className="mt-5 pt-5 border-t grid gap-3 sm:grid-cols-4"
          >
            <Select value={newBranchId} onChange={(e) => setNewBranchId(e.target.value)} required>
              <option value="">Select New Branch</option>
              {branchesQuery.data
                ?.filter((b) => b.id !== emp.branch.id)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
            </Select>
            <Input type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required />
            <Input
              placeholder="Transfer reason"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              required
            />
            <Button type="submit" disabled={transferMutation.isPending}>
              Confirm Transfer
            </Button>
          </form>
        )}
      </Card>

      <div className="flex gap-1 overflow-x-auto border-b pb-2">
        {tabs.map((t) => (
          <Button
            key={t.key}
            size="sm"
            variant={tab === t.key ? 'default' : 'ghost'}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-5 space-y-2 text-sm">
            <h3 className="font-semibold text-base">Contact & Employment</h3>
            <div><span className="text-muted-foreground">Official Email:</span> {emp.officialEmail || '—'}</div>
            <div><span className="text-muted-foreground">Mobile:</span> {emp.mobileNumber || '—'}</div>
            <div><span className="text-muted-foreground">Joining Date:</span> {emp.joiningDate.slice(0, 10)}</div>
            <div><span className="text-muted-foreground">Reporting Manager:</span> {emp.reportingManager?.displayName || '—'}</div>
          </Card>

          <Card className="p-5 space-y-2 text-sm">
            <h3 className="font-semibold text-base">Onboarding & Recent Events</h3>
            <div>
              <span className="text-muted-foreground">Onboarding Progress:</span>{' '}
              {onboardingQuery.data ? `${onboardingQuery.data.progressPercent}% (${onboardingQuery.data.completedTasks}/${onboardingQuery.data.totalTasks})` : 'Not assigned'}
            </div>
            <div className="pt-2 space-y-1.5">
              {timelineQuery.data?.slice(0, 3).map((ev) => (
                <div key={ev.id} className="border-l-2 border-primary pl-2.5">
                  <div className="font-medium">{ev.title}</div>
                  <div className="text-xs text-muted-foreground">{ev.effectiveDate.slice(0, 10)}</div>
                </div>
              ))}
            </div>
          </Card>

          {canViewAccount && (
            <Card className="p-5 space-y-4 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base">Account Access &amp; Invitation</h3>
                  <p className="text-xs text-muted-foreground">
                    Manage employee login provisioning, activation invitations, and account status.
                  </p>
                </div>
                <Badge variant={accountQuery.data?.hasUserAccount ? 'default' : 'secondary'}>
                  {accountQuery.data?.accountStatus ?? 'NOT PROVISIONED'}
                </Badge>
              </div>

              {accountQuery.data && (
                <div className="grid gap-3 sm:grid-cols-3 text-sm">
                  <div>
                    <span className="text-muted-foreground">Official Email:</span>{' '}
                    {accountQuery.data.officialEmail || 'Not set'}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Assigned Roles:</span>{' '}
                    {accountQuery.data.roles.length ? accountQuery.data.roles.join(', ') : '—'}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Activated At:</span>{' '}
                    {accountQuery.data.activatedAt ? accountQuery.data.activatedAt.slice(0, 10) : '—'}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Last Login:</span>{' '}
                    {accountQuery.data.lastLoginAt ? accountQuery.data.lastLoginAt.slice(0, 16).replace('T', ' ') : '—'}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Invitation Status:</span>{' '}
                    {accountQuery.data.latestInvitation?.status ?? 'NONE'}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Invitation Expires:</span>{' '}
                    {accountQuery.data.latestInvitation?.expiresAt
                      ? accountQuery.data.latestInvitation.expiresAt.slice(0, 16).replace('T', ' ')
                      : '—'}
                  </div>
                </div>
              )}

              {accountNotice && (
                <div className="rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">{accountNotice}</div>
              )}
              {accountError && (
                <div className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{accountError}</div>
              )}
              {devPreviewUrl && (
                <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-1">
                  <div className="font-semibold">Development Invitation Preview (SMTP not configured):</div>
                  <div className="break-all font-mono">{devPreviewUrl}</div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {!accountQuery.data?.hasUserAccount && canProvisionAccount && (
                  <Button
                    size="sm"
                    disabled={!accountQuery.data?.officialEmail || provisionMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Provision login account and send invitation to ${emp.officialEmail}?`)) {
                        provisionMutation.mutate();
                      }
                    }}
                  >
                    Provision Account &amp; Send Invitation
                  </Button>
                )}

                {accountQuery.data?.accountStatus === 'PENDING_ACTIVATION' && canResendInvite && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resendInviteMutation.isPending}
                    onClick={() => {
                      if (window.confirm('Resend invitation? Any previous pending invitation will be invalidated.')) {
                        resendInviteMutation.mutate();
                      }
                    }}
                  >
                    Resend Invitation
                  </Button>
                )}

                {accountQuery.data?.accountStatus === 'PENDING_ACTIVATION' &&
                  accountQuery.data?.latestInvitation?.status === 'PENDING' &&
                  canRevokeInvite && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={revokeInviteMutation.isPending}
                      onClick={() => {
                        if (window.confirm('Revoke the pending invitation?')) {
                          revokeInviteMutation.mutate();
                        }
                      }}
                    >
                      Revoke Invitation
                    </Button>
                  )}

                {accountQuery.data?.accountStatus === 'ACTIVE' && canSuspendAccount && (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={suspendMutation.isPending}
                    onClick={() => {
                      if (window.confirm('Suspend this employee login account?')) {
                        suspendMutation.mutate();
                      }
                    }}
                  >
                    Suspend Account
                  </Button>
                )}

                {accountQuery.data?.accountStatus === 'SUSPENDED' && canActivateAccount && (
                  <Button
                    size="sm"
                    disabled={reactivateMutation.isPending}
                    onClick={() => {
                      if (window.confirm('Reactivate this employee login account?')) {
                        reactivateMutation.mutate();
                      }
                    }}
                  >
                    Reactivate Account
                  </Button>
                )}
              </div>
            </Card>
          )}

          <Card className="p-5 space-y-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-base">Reporting Manager &amp; Hierarchy</h3>
                <p className="text-xs text-muted-foreground">
                  Current reporting manager and historical hierarchy changes.
                </p>
              </div>
              {canManageReporting && emp.employmentStatus !== 'ARCHIVED' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setNewManagerId(emp.reportingManager?.id ?? '');
                    setManagerError(null);
                    setShowChangeManager((v) => !v);
                  }}
                >
                  Change Reporting Manager
                </Button>
              )}
            </div>

            <div className="text-sm">
              <span className="text-muted-foreground">Current Manager:</span>{' '}
              {emp.reportingManager
                ? `${emp.reportingManager.displayName} (${emp.reportingManager.employeeCode})`
                : 'Unassigned'}
            </div>

            {showChangeManager && (
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  changeManagerMutation.mutate();
                }}
                className="border rounded-md p-4 space-y-3 bg-muted/20"
              >
                <div className="text-xs font-medium">Select New Reporting Manager</div>
                <ManagerSelect
                  value={newManagerId}
                  onChange={setNewManagerId}
                  excludeEmployeeId={emp.id}
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    type="date"
                    value={managerEffDate}
                    onChange={(e) => setManagerEffDate(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Reason for change (optional)"
                    value={managerReason}
                    onChange={(e) => setManagerReason(e.target.value)}
                  />
                </div>
                {managerError && (
                  <div className="text-xs text-destructive">{managerError}</div>
                )}
                <div className="flex gap-2">
                  <Button type="submit" size="sm" disabled={changeManagerMutation.isPending}>
                    Confirm Change
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowChangeManager(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {reportingHistoryQuery.data && reportingHistoryQuery.data.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                <div className="text-xs font-semibold text-muted-foreground">Reporting History</div>
                {reportingHistoryQuery.data.map((rh) => (
                  <div key={rh.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border rounded p-2">
                    <div>
                      <span>
                        {rh.previousManager ? `${rh.previousManager.displayName} (${rh.previousManager.employeeCode})` : 'Unassigned'}
                      </span>
                      {' → '}
                      <span className="font-medium">
                        {rh.newManager ? `${rh.newManager.displayName} (${rh.newManager.employeeCode})` : 'Unassigned'}
                      </span>
                      {rh.reason && <span className="text-muted-foreground"> · {rh.reason}</span>}
                    </div>
                    <span className="text-muted-foreground">
                      {rh.effectiveDate.slice(0, 10)}
                      {rh.changedBy ? ` · by ${rh.changedBy.fullName}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {canViewAccount && effectiveAccessQuery.data?.userId && (
            <Card className="p-5 space-y-4 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base">Access &amp; Permissions</h3>
                  <p className="text-xs text-muted-foreground">
                    Role baseline permissions combined with additional grants.
                  </p>
                </div>
                {canManageAccess && !editingAccess && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditRoleCode(effectiveAccessQuery.data?.roleCodes[0] ?? 'EMPLOYEE');
                      setEditAdditionalPerms(effectiveAccessQuery.data?.additionalGrantCodes ?? []);
                      setAccessSaveError(null);
                      setEditingAccess(true);
                    }}
                  >
                    Edit Role &amp; Permissions
                  </Button>
                )}
              </div>

              {!editingAccess ? (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-muted-foreground font-medium">Role:</span>
                    {effectiveAccessQuery.data.roleCodes.map((rc) => (
                      <Badge key={rc}>{rc}</Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    <span className="text-muted-foreground font-medium">Additional Grants:</span>
                    {effectiveAccessQuery.data.additionalGrantCodes.length ? (
                      effectiveAccessQuery.data.additionalGrantCodes.map((p) => (
                        <Badge key={p} variant="outline">{p}</Badge>
                      ))
                    ) : (
                      <span className="text-muted-foreground">None</span>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground font-medium">
                      Effective Permissions ({effectiveAccessQuery.data.effectivePermissionCodes.length}):
                    </span>{' '}
                    <span className="font-mono">
                      {effectiveAccessQuery.data.effectivePermissionCodes.join(', ')}
                    </span>
                  </div>
                  {effectiveAccessQuery.data.lastUpdatedAt && (
                    <div className="text-muted-foreground">
                      Last updated: {effectiveAccessQuery.data.lastUpdatedAt.slice(0, 16).replace('T', ' ')}
                      {effectiveAccessQuery.data.lastUpdatedBy
                        ? ` by ${effectiveAccessQuery.data.lastUpdatedBy}`
                        : ''}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {rolesQuery.data && permsQuery.data ? (
                    <PermissionPicker
                      roles={rolesQuery.data}
                      permissions={permsQuery.data}
                      selectedRoleCode={editRoleCode}
                      onRoleChange={setEditRoleCode}
                      additionalCodes={editAdditionalPerms}
                      onAdditionalChange={setEditAdditionalPerms}
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground">Loading roles and permissions...</p>
                  )}
                  {accessSaveError && (
                    <div className="text-xs text-destructive">{accessSaveError}</div>
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={saveAccessMutation.isPending}
                      onClick={() => saveAccessMutation.mutate()}
                    >
                      Save Access Changes
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingAccess(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === 'personal' && (
        <Card className="p-5 grid gap-3 sm:grid-cols-2 text-sm">
          <div><span className="text-muted-foreground">Personal Email:</span> {emp.personalEmail || '—'}</div>
          <div><span className="text-muted-foreground">Date of Birth:</span> {emp.dateOfBirth?.slice(0, 10) || '—'}</div>
          <div><span className="text-muted-foreground">Gender:</span> {emp.gender || '—'}</div>
          <div><span className="text-muted-foreground">Marital Status:</span> {emp.maritalStatus || '—'}</div>
          <div><span className="text-muted-foreground">Current Address:</span> {emp.currentAddress || '—'}</div>
          <div><span className="text-muted-foreground">Emergency Contact:</span> {emp.emergencyContactName || '—'} ({emp.emergencyContactNumber || '—'})</div>
        </Card>
      )}

      {tab === 'employment' && (
        <Card className="p-5 grid gap-3 sm:grid-cols-2 text-sm">
          <div><span className="text-muted-foreground">Branch:</span> {emp.branch.name} ({emp.branch.code})</div>
          <div><span className="text-muted-foreground">Department:</span> {emp.department.name}</div>
          <div><span className="text-muted-foreground">Designation:</span> {emp.designation.title}</div>
          <div><span className="text-muted-foreground">Employment Type:</span> {emp.employmentType}</div>
          <div><span className="text-muted-foreground">Status:</span> {emp.employmentStatus}</div>
          <div><span className="text-muted-foreground">Joining Date:</span> {emp.joiningDate.slice(0, 10)}</div>
        </Card>
      )}

      {tab === 'documents' && (
        <Card className="p-5 space-y-4">
          {canManageDocs && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                uploadDocMutation.mutate();
              }}
              className="grid gap-2 sm:grid-cols-4 border-b pb-4"
            >
              <Select value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)}>
                {Object.values(DocumentType).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
              <Input placeholder="Document Name" value={docName} onChange={(e) => setDocName(e.target.value)} required />
              <Input type="file" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} required />
              <Button type="submit" disabled={uploadDocMutation.isPending}>Upload</Button>
            </form>
          )}
          <div className="space-y-2">
            {docsQuery.data?.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-md p-3 text-sm">
                <div>
                  <div className="font-medium">{doc.documentName}</div>
                  <div className="text-xs text-muted-foreground">
                    {doc.documentType} · {doc.originalFileName} · {Math.round(doc.fileSize / 1024)} KB
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{doc.verificationStatus}</Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => apiDownload(`/employees/${emp.id}/documents/${doc.id}/download`, doc.originalFileName)}
                  >
                    Download
                  </Button>
                  {canVerifyDocs && doc.verificationStatus === 'PENDING' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() =>
                          verifyDocMutation.mutate({
                            docId: doc.id,
                            status: DocumentVerificationStatus.VERIFIED,
                          })
                        }
                      >
                        Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() =>
                          verifyDocMutation.mutate({
                            docId: doc.id,
                            status: DocumentVerificationStatus.REJECTED,
                          })
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {docsQuery.data?.length === 0 && <p className="text-sm text-muted-foreground">No documents uploaded.</p>}
          </div>
        </Card>
      )}

      {tab === 'onboarding' && (
        <Card className="p-5 space-y-4">
          {!onboardingQuery.data && canManageOnboarding && (
            <div className="flex gap-2">
              <Select value={selectedTemplateId} onChange={(e) => setSelectedTemplateId(e.target.value)}>
                <option value="">Select Onboarding Template</option>
                {templatesQuery.data?.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </Select>
              <Button disabled={!selectedTemplateId} onClick={() => assignOnboardingMutation.mutate()}>
                Assign Checklist
              </Button>
            </div>
          )}

          {onboardingQuery.data && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold">Progress: {onboardingQuery.data.progressPercent}%</span>
                  <span className="text-xs text-muted-foreground ml-2">
                    ({onboardingQuery.data.completedTasks}/{onboardingQuery.data.totalTasks} tasks)
                  </span>
                </div>
                <Badge>{onboardingQuery.data.status}</Badge>
              </div>
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${onboardingQuery.data.progressPercent}%` }}
                />
              </div>
              <div className="space-y-2">
                {onboardingQuery.data.tasks.map((task) => (
                  <div key={task.id} className="flex items-center justify-between border rounded-md p-3 text-sm">
                    <div>
                      <div className="font-medium">{task.title}</div>
                      {task.dueDate && (
                        <div className="text-xs text-muted-foreground">Due: {task.dueDate.slice(0, 10)}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{task.status}</Badge>
                      {canManageOnboarding && task.status !== OnboardingTaskStatus.COMPLETED && (
                        <Button
                          size="sm"
                          onClick={() =>
                            toggleTaskMutation.mutate({
                              taskId: task.id,
                              status: OnboardingTaskStatus.COMPLETED,
                            })
                          }
                        >
                          Complete
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h3 className="font-semibold">Branch Assignment History</h3>
            {assignmentsQuery.data?.map((a) => (
              <div key={a.id} className="flex items-center justify-between border rounded-md p-3 text-sm">
                <div>
                  <div className="font-medium">{a.branch.name} ({a.assignmentType})</div>
                  <div className="text-xs text-muted-foreground">
                    {a.effectiveFrom.slice(0, 10)} → {a.effectiveTo ? a.effectiveTo.slice(0, 10) : 'Present'} · {a.reason || '—'}
                  </div>
                </div>
                <Badge variant="outline">{a.status}</Badge>
              </div>
            ))}
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-semibold">Employment Change Log</h3>
            {historyQuery.data?.map((h) => (
              <div key={h.id} className="border rounded-md p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{h.changeType}</span>
                  <span className="text-xs text-muted-foreground">{h.effectiveFrom.slice(0, 10)}</span>
                </div>
                {h.reason && <div className="text-xs text-muted-foreground">{h.reason}</div>}
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'timeline' && (
        <Card className="p-5 space-y-4">
          {timelineQuery.data?.map((ev) => (
            <div key={ev.id} className="border-l-2 border-primary pl-4 space-y-0.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{ev.title}</span>
                <span className="text-xs text-muted-foreground">{ev.effectiveDate.slice(0, 10)}</span>
              </div>
              {ev.description && <p className="text-xs text-muted-foreground">{ev.description}</p>}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
