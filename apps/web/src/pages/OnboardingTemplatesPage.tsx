import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PermissionCode, type OnboardingTemplateDto } from '@hrms/shared';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/store/auth.store';

export function OnboardingTemplatesPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = user?.permissions.includes(PermissionCode.EMPLOYEE_ONBOARDING_MANAGE);
  const qc = useQueryClient();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [taskTitles, setTaskTitles] = useState<Record<string, string>>({});

  const templatesQuery = useQuery({
    queryKey: ['onboarding-templates'],
    queryFn: () => apiFetch<OnboardingTemplateDto[]>('/onboarding/templates'),
  });

  const createTemplate = useMutation({
    mutationFn: () =>
      apiFetch('/onboarding/templates', {
        method: 'POST',
        body: JSON.stringify({ code, name }),
      }),
    onSuccess: () => {
      setCode('');
      setName('');
      qc.invalidateQueries({ queryKey: ['onboarding-templates'] });
    },
  });

  const addTask = useMutation({
    mutationFn: ({ templateId, title }: { templateId: string; title: string }) =>
      apiFetch(`/onboarding/templates/${templateId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      }),
    onSuccess: (_data, vars) => {
      setTaskTitles((prev) => ({ ...prev, [vars.templateId]: '' }));
      qc.invalidateQueries({ queryKey: ['onboarding-templates'] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Onboarding Templates</h2>
        <p className="text-sm text-muted-foreground">
          Reusable checklists assigned to new employees.
        </p>
      </div>

      {canManage && (
        <Card className="p-5">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              createTemplate.mutate();
            }}
            className="grid gap-3 sm:grid-cols-3"
          >
            <Input placeholder="Template Code (ENG-ONB)" value={code} onChange={(e) => setCode(e.target.value)} required />
            <Input placeholder="Template Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Button type="submit" disabled={createTemplate.isPending}>Create Template</Button>
          </form>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {templatesQuery.data?.map((tpl) => (
          <Card key={tpl.id} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{tpl.name}</h3>
              <Badge variant="outline">{tpl.code}</Badge>
            </div>
            <div className="space-y-1.5 text-sm">
              {tpl.tasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between border rounded px-2.5 py-1.5">
                  <span>{t.title}</span>
                  <span className="text-xs text-muted-foreground">+{t.dueDaysFromStart}d</span>
                </div>
              ))}
            </div>
            {canManage && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = taskTitles[tpl.id]?.trim();
                  if (title) addTask.mutate({ templateId: tpl.id, title });
                }}
                className="flex gap-2 pt-2"
              >
                <Input
                  placeholder="Add task title..."
                  value={taskTitles[tpl.id] ?? ''}
                  onChange={(e) => setTaskTitles((prev) => ({ ...prev, [tpl.id]: e.target.value }))}
                />
                <Button type="submit" size="sm">Add</Button>
              </form>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
