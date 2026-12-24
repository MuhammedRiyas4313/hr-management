import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DocumentType,
  type EmployeeDetailDto,
  type EmployeeDocumentDto,
  type EmployeeHistoryDto,
  type EmployeeOnboardingDto,
} from '@hrms/shared';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { apiDownload, apiFetch } from '@/lib/api';

export function MyProfilePage() {
  const qc = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['me-profile'],
    queryFn: () => apiFetch<EmployeeDetailDto>('/me/profile'),
  });
  const docsQuery = useQuery({
    queryKey: ['me-documents'],
    enabled: profileQuery.isSuccess,
    queryFn: () => apiFetch<EmployeeDocumentDto[]>('/me/documents'),
  });
  const historyQuery = useQuery({
    queryKey: ['me-history'],
    enabled: profileQuery.isSuccess,
    queryFn: () => apiFetch<EmployeeHistoryDto[]>('/me/history'),
  });
  const onboardingQuery = useQuery({
    queryKey: ['me-onboarding'],
    enabled: profileQuery.isSuccess,
    queryFn: () => apiFetch<EmployeeOnboardingDto | null>('/me/onboarding'),
  });

  const [mobileNumber, setMobileNumber] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [currentAddress, setCurrentAddress] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactNumber, setEmergencyContactNumber] = useState('');

  const [docType, setDocType] = useState<DocumentType>(DocumentType.ID_PROOF);
  const [docName, setDocName] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  useEffect(() => {
    if (profileQuery.data) {
      setMobileNumber(profileQuery.data.mobileNumber ?? '');
      setPersonalEmail(profileQuery.data.personalEmail ?? '');
      setCurrentAddress(profileQuery.data.currentAddress ?? '');
      setEmergencyContactName(profileQuery.data.emergencyContactName ?? '');
      setEmergencyContactNumber(profileQuery.data.emergencyContactNumber ?? '');
    }
  }, [profileQuery.data]);

  const updateProfile = useMutation({
    mutationFn: () =>
      apiFetch('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          mobileNumber: mobileNumber || null,
          personalEmail: personalEmail || null,
          currentAddress: currentAddress || null,
          emergencyContactName: emergencyContactName || null,
          emergencyContactNumber: emergencyContactNumber || null,
        }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me-profile'] }),
  });

  const uploadDoc = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      if (docFile) fd.append('file', docFile);
      fd.append('documentType', docType);
      fd.append('documentName', docName);
      return apiFetch('/me/documents', { method: 'POST', body: fd });
    },
    onSuccess: () => {
      setDocName('');
      setDocFile(null);
      qc.invalidateQueries({ queryKey: ['me-documents'] });
    },
  });

  if (profileQuery.isLoading) return <div className="text-sm text-muted-foreground">Loading your profile...</div>;
  if (profileQuery.isError || !profileQuery.data) {
    return (
      <Card className="p-6 text-sm text-muted-foreground">
        No employee profile is linked to your user account yet.
      </Card>
    );
  }

  const emp = profileQuery.data;

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{emp.displayName}</h2>
            <p className="text-sm text-muted-foreground">
              {emp.employeeCode} · {emp.designation.title} · {emp.department.name} · {emp.branch.name}
            </p>
          </div>
          <Badge>{emp.employmentStatus}</Badge>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5 space-y-4">
          <h3 className="font-semibold">Update Permitted Contact Info</h3>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              updateProfile.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-xs font-medium text-muted-foreground">Personal Email</label>
              <Input type="email" value={personalEmail} onChange={(e) => setPersonalEmail(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Mobile Number</label>
              <Input value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Current Address</label>
              <Input value={currentAddress} onChange={(e) => setCurrentAddress(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Emergency Contact</label>
                <Input value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Emergency Number</label>
                <Input value={emergencyContactNumber} onChange={(e) => setEmergencyContactNumber(e.target.value)} />
              </div>
            </div>
            <Button type="submit" disabled={updateProfile.isPending}>
              Save Contact Details
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <h3 className="font-semibold">My Onboarding Progress</h3>
          {onboardingQuery.data ? (
            <div className="space-y-2 text-sm">
              <div>
                Progress: <span className="font-semibold">{onboardingQuery.data.progressPercent}%</span>
              </div>
              {onboardingQuery.data.tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between border rounded-md p-2">
                  <span>{t.title}</span>
                  <Badge variant="outline">{t.status}</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No onboarding checklist assigned.</p>
          )}
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <h3 className="font-semibold">My Documents</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            uploadDoc.mutate();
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
          <Button type="submit" disabled={uploadDoc.isPending}>Upload</Button>
        </form>
        <div className="space-y-2">
          {docsQuery.data?.map((d) => (
            <div key={d.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
              <span>{d.documentName} ({d.documentType})</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{d.verificationStatus}</Badge>
                <Button size="sm" variant="outline" onClick={() => apiDownload(`/me/documents/${d.id}/download`, d.originalFileName)}>
                  Download
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="font-semibold">My Employment History</h3>
        {historyQuery.data?.map((h) => (
          <div key={h.id} className="flex items-center justify-between border rounded-md p-2.5 text-sm">
            <span>{h.changeType} — {h.reason || '—'}</span>
            <span className="text-xs text-muted-foreground">{h.effectiveFrom.slice(0, 10)}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}
