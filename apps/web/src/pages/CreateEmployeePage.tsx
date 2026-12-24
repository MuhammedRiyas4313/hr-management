import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import {
  DocumentType,
  EmploymentStatus,
  EmploymentType,
  Gender,
  PermissionCode,
  RoleCode,
  type AssignableRoleDto,
  type BranchDto,
  type DepartmentDto,
  type DesignationDto,
  type EmployeeDetailDto,
  type GrantablePermissionDto,
} from '@hrms/shared';
import { ManagerSelect } from '@/components/ManagerSelect';
import { PermissionPicker } from '@/components/PermissionPicker';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

const createEmployeeSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  middleName: z.string().optional(),
  lastName: z.string().min(1, 'Last name is required'),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  personalEmail: z.string().email('Invalid email').optional().or(z.literal('')),
  mobileNumber: z.string().optional(),
  currentAddress: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactRelationship: z.string().optional(),
  emergencyContactNumber: z.string().optional(),

  officialEmail: z.string().email('Invalid official email').optional().or(z.literal('')),
  joiningDate: z.string().min(1, 'Joining date is required'),
  employmentType: z.nativeEnum(EmploymentType),
  employmentStatus: z.nativeEnum(EmploymentStatus),
  branchId: z.string().min(1, 'Branch is required'),
  departmentId: z.string().min(1, 'Department is required'),
  designationId: z.string().min(1, 'Designation is required'),
  reportingManagerId: z.string().optional(),
});

type CreateEmployeeForm = z.infer<typeof createEmployeeSchema>;

interface StagedDoc {
  file: File;
  documentType: DocumentType;
  documentName: string;
  issueDate?: string;
  expiryDate?: string;
}

export function CreateEmployeePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canProvision = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCOUNT_PROVISION) ?? false;
  const canManageAccess = user?.permissions.includes(PermissionCode.EMPLOYEE_ACCESS_MANAGE) ?? false;

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stagedDocs, setStagedDocs] = useState<StagedDoc[]>([]);
  const [docType, setDocType] = useState<DocumentType>(DocumentType.ID_PROOF);
  const [docName, setDocName] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docIssueDate, setDocIssueDate] = useState('');
  const [docExpiryDate, setDocExpiryDate] = useState('');

  const [provisionAccount, setProvisionAccount] = useState(false);
  const [roleCode, setRoleCode] = useState<string>(RoleCode.EMPLOYEE);
  const [additionalPermissions, setAdditionalPermissions] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateEmployeeForm>({
    resolver: zodResolver(createEmployeeSchema),
    defaultValues: {
      employmentType: EmploymentType.FULL_TIME,
      employmentStatus: EmploymentStatus.ONBOARDING,
      joiningDate: new Date().toISOString().slice(0, 10),
    },
  });

  const nextCodeQuery = useQuery({
    queryKey: ['next-employee-code'],
    queryFn: () => apiFetch<{ nextCode: string }>('/employees/next-code'),
  });
  const branchesQuery = useQuery({
    queryKey: ['branches'],
    queryFn: () => apiFetch<BranchDto[]>('/branches'),
  });
  const departmentsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => apiFetch<DepartmentDto[]>('/departments'),
  });
  const designationsQuery = useQuery({
    queryKey: ['designations'],
    queryFn: () => apiFetch<DesignationDto[]>('/designations'),
  });
  const rolesQuery = useQuery({
    queryKey: ['assignable-roles'],
    queryFn: () => apiFetch<AssignableRoleDto[]>('/access/assignable-roles'),
  });
  const permsQuery = useQuery({
    queryKey: ['grantable-permissions'],
    queryFn: () => apiFetch<GrantablePermissionDto[]>('/access/grantable-permissions'),
  });

  const values = watch();

  const handleNext = async () => {
    if (step === 1) {
      const ok = await trigger(['firstName', 'lastName', 'personalEmail']);
      if (ok) setStep(2);
    } else if (step === 2) {
      const ok = await trigger([
        'officialEmail',
        'joiningDate',
        'employmentType',
        'employmentStatus',
        'branchId',
        'departmentId',
        'designationId',
      ]);
      if (ok) setStep(3);
    } else if (step === 3) {
      setStep(4);
    } else if (step === 4) {
      setStep(5);
    }
  };

  const addStagedDoc = () => {
    if (!docFile || !docName.trim()) return;
    setStagedDocs((prev) => [
      ...prev,
      {
        file: docFile,
        documentType: docType,
        documentName: docName.trim(),
        issueDate: docIssueDate || undefined,
        expiryDate: docExpiryDate || undefined,
      },
    ]);
    setDocName('');
    setDocFile(null);
    setDocIssueDate('');
    setDocExpiryDate('');
  };

  const onSubmit = async (data: CreateEmployeeForm) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = {
        ...data,
        gender: data.gender || undefined,
        personalEmail: data.personalEmail || undefined,
        officialEmail: data.officialEmail || undefined,
        reportingManagerId: data.reportingManagerId || undefined,
        accessConfig: provisionAccount
          ? {
              provisionAccount: true,
              roleCode,
              additionalPermissionCodes: additionalPermissions,
            }
          : undefined,
      };
      const created = await apiFetch<EmployeeDetailDto>('/employees', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      for (const doc of stagedDocs) {
        const fd = new FormData();
        fd.append('file', doc.file);
        fd.append('documentType', doc.documentType);
        fd.append('documentName', doc.documentName);
        if (doc.issueDate) fd.append('issueDate', doc.issueDate);
        if (doc.expiryDate) fd.append('expiryDate', doc.expiryDate);
        await apiFetch(`/employees/${created.id}/documents`, { method: 'POST', body: fd });
      }

      qc.invalidateQueries({ queryKey: ['employees'] });
      qc.invalidateQueries({ queryKey: ['employee-stats'] });
      navigate(`/employees/${created.id}`);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Failed to create employee');
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Create Employee</h2>
          <p className="text-sm text-muted-foreground">Step {step} of 5</p>
        </div>
        <Button type="button" variant="outline" onClick={() => navigate('/employees')}>
          Cancel
        </Button>
      </div>

      <div className="grid grid-cols-5 gap-2 text-xs">
        {['1. Personal', '2. Employment', '3. Documents', '4. Review', '5. Access & Reporting'].map(
          (label, idx) => (
            <div
              key={label}
              className={`rounded-md border px-2 py-2 font-medium text-center ${
                step === idx + 1
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground'
              }`}
            >
              {label}
            </div>
          ),
        )}
      </div>

      <form onSubmit={handleSubmit(onSubmit)}>
        <Card className="p-6 space-y-4">
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium">First Name *</label>
                <Input {...register('firstName')} />
                {errors.firstName && <p className="text-xs text-destructive mt-1">{errors.firstName.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Middle Name</label>
                <Input {...register('middleName')} />
              </div>
              <div>
                <label className="text-sm font-medium">Last Name *</label>
                <Input {...register('lastName')} />
                {errors.lastName && <p className="text-xs text-destructive mt-1">{errors.lastName.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Date of Birth</label>
                <Input type="date" {...register('dateOfBirth')} />
              </div>
              <div>
                <label className="text-sm font-medium">Gender</label>
                <Select {...register('gender')}>
                  <option value="">Select</option>
                  {Object.values(Gender).map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">Personal Email</label>
                <Input type="email" {...register('personalEmail')} />
                {errors.personalEmail && <p className="text-xs text-destructive mt-1">{errors.personalEmail.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Mobile Number</label>
                <Input {...register('mobileNumber')} />
              </div>
              <div>
                <label className="text-sm font-medium">Current Address</label>
                <Input {...register('currentAddress')} />
              </div>
              <div>
                <label className="text-sm font-medium">Emergency Contact Name</label>
                <Input {...register('emergencyContactName')} />
              </div>
              <div>
                <label className="text-sm font-medium">Emergency Contact Number</label>
                <Input {...register('emergencyContactNumber')} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium">Employee Code (Auto-generated)</label>
                <Input value={nextCodeQuery.data?.nextCode ?? 'EMP-2026-...'} readOnly disabled />
              </div>
              <div>
                <label className="text-sm font-medium">Official Email</label>
                <Input type="email" {...register('officialEmail')} />
                {errors.officialEmail && <p className="text-xs text-destructive mt-1">{errors.officialEmail.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Joining Date *</label>
                <Input type="date" {...register('joiningDate')} />
                {errors.joiningDate && <p className="text-xs text-destructive mt-1">{errors.joiningDate.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Employment Type *</label>
                <Select {...register('employmentType')}>
                  {Object.values(EmploymentType).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">Employment Status *</label>
                <Select {...register('employmentStatus')}>
                  {Object.values(EmploymentStatus).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">Branch *</label>
                <Select {...register('branchId')}>
                  <option value="">Select branch</option>
                  {branchesQuery.data?.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                  ))}
                </Select>
                {errors.branchId && <p className="text-xs text-destructive mt-1">{errors.branchId.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Department *</label>
                <Select {...register('departmentId')}>
                  <option value="">Select department</option>
                  {departmentsQuery.data?.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </Select>
                {errors.departmentId && <p className="text-xs text-destructive mt-1">{errors.departmentId.message}</p>}
              </div>
              <div>
                <label className="text-sm font-medium">Designation *</label>
                <Select {...register('designationId')}>
                  <option value="">Select designation</option>
                  {designationsQuery.data?.map((d) => (
                    <option key={d.id} value={d.id}>{d.title}</option>
                  ))}
                </Select>
                {errors.designationId && <p className="text-xs text-destructive mt-1">{errors.designationId.message}</p>}
              </div>
              <div className="sm:col-span-2">
                <label className="text-sm font-medium">Reporting Manager (optional — also configurable in Step 5)</label>
                <ManagerSelect
                  value={values.reportingManagerId ?? ''}
                  onChange={(val) => setValue('reportingManagerId', val)}
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)}>
                  {Object.values(DocumentType).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
                <Input placeholder="Document Name" value={docName} onChange={(e) => setDocName(e.target.value)} />
                <Input type="date" value={docIssueDate} onChange={(e) => setDocIssueDate(e.target.value)} title="Issue Date" />
                <Input type="date" value={docExpiryDate} onChange={(e) => setDocExpiryDate(e.target.value)} title="Expiry Date" />
                <Input type="file" className="sm:col-span-2" onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} />
                <Button type="button" variant="secondary" onClick={addStagedDoc} className="sm:col-span-2">
                  Add Document to Upload Queue
                </Button>
              </div>
              {stagedDocs.length > 0 && (
                <div className="space-y-2">
                  {stagedDocs.map((d, i) => (
                    <div key={i} className="flex items-center justify-between border rounded-md p-2 text-sm">
                      <span>{d.documentName} ({d.documentType})</span>
                      <Badge variant="outline">{d.file.name}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-sm">
              <h3 className="font-semibold text-base">Review Employee Details</h3>
              <div className="grid sm:grid-cols-2 gap-2 border rounded-md p-4">
                <div><span className="text-muted-foreground">Name:</span> {values.firstName} {values.middleName} {values.lastName}</div>
                <div><span className="text-muted-foreground">Joining Date:</span> {values.joiningDate}</div>
                <div><span className="text-muted-foreground">Type / Status:</span> {values.employmentType} / {values.employmentStatus}</div>
                <div><span className="text-muted-foreground">Official Email:</span> {values.officialEmail || '—'}</div>
                <div><span className="text-muted-foreground">Mobile:</span> {values.mobileNumber || '—'}</div>
                <div><span className="text-muted-foreground">Queued Documents:</span> {stagedDocs.length}</div>
              </div>
              {submitError && (
                <div className="rounded-md bg-destructive/10 p-3 text-destructive">{submitError}</div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="font-semibold text-base">Reporting Manager</h3>
                <ManagerSelect
                  value={values.reportingManagerId ?? ''}
                  onChange={(val) => setValue('reportingManagerId', val)}
                />
              </div>

              {canProvision && (
                <div className="space-y-4 pt-4 border-t">
                  <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={provisionAccount}
                      onChange={(e) => setProvisionAccount(e.target.checked)}
                    />
                    Provision login account &amp; send activation invitation
                  </label>
                  {provisionAccount && !values.officialEmail && (
                    <p className="text-xs text-destructive">
                      Official email (Step 2) is required to provision a login account.
                    </p>
                  )}

                  {provisionAccount && canManageAccess && rolesQuery.data && permsQuery.data && (
                    <PermissionPicker
                      roles={rolesQuery.data}
                      permissions={permsQuery.data}
                      selectedRoleCode={roleCode}
                      onRoleChange={setRoleCode}
                      additionalCodes={additionalPermissions}
                      onAdditionalChange={setAdditionalPermissions}
                    />
                  )}
                </div>
              )}

              {submitError && (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{submitError}</div>
              )}
            </div>
          )}

          <div className="flex justify-between pt-3 border-t">
            <Button type="button" variant="outline" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
            {step < 5 ? (
              <Button type="button" onClick={handleNext}>
                Next
              </Button>
            ) : (
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Creating Employee...' : 'Confirm & Create Employee'}
              </Button>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}
