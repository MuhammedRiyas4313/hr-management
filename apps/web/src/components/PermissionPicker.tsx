import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { AssignableRoleDto, GrantablePermissionDto } from '@hrms/shared';
import { Badge, Select } from '@/components/ui/primitives';

interface PermissionPickerProps {
  roles: AssignableRoleDto[];
  permissions: GrantablePermissionDto[];
  selectedRoleCode: string;
  onRoleChange: (roleCode: string) => void;
  additionalCodes: string[];
  onAdditionalChange: (codes: string[]) => void;
  disabled?: boolean;
}

export function PermissionPicker({
  roles,
  permissions,
  selectedRoleCode,
  onRoleChange,
  additionalCodes,
  onAdditionalChange,
  disabled = false,
}: PermissionPickerProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const selectedRole = useMemo(
    () => roles.find((r) => r.code === selectedRoleCode),
    [roles, selectedRoleCode],
  );

  const inheritedSet = useMemo(
    () => new Set(selectedRole?.permissionCodes ?? []),
    [selectedRole],
  );
  const additionalSet = useMemo(() => new Set(additionalCodes), [additionalCodes]);

  const grouped = useMemo(() => {
    const map = new Map<string, GrantablePermissionDto[]>();
    for (const p of permissions) {
      const list = map.get(p.groupLabel) ?? [];
      list.push(p);
      map.set(p.groupLabel, list);
    }
    return Array.from(map.entries());
  }, [permissions]);

  const effectiveCount = useMemo(() => {
    const combined = new Set<string>([...inheritedSet, ...additionalSet]);
    return combined.size;
  }, [inheritedSet, additionalSet]);

  const toggleGroup = (group: string) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !(prev[group] ?? true) }));
  };

  const toggleAdditional = (code: string) => {
    if (additionalSet.has(code)) {
      onAdditionalChange(additionalCodes.filter((c) => c !== code));
    } else {
      onAdditionalChange([...additionalCodes, code]);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-medium">System Role</label>
        <Select
          value={selectedRoleCode}
          onChange={(e) => onRoleChange(e.target.value)}
          disabled={disabled}
        >
          {roles.map((r) => (
            <option key={r.code} value={r.code} disabled={!r.assignable}>
              {r.name} ({r.code}){!r.assignable ? ' — Restricted' : ''}
            </option>
          ))}
        </Select>
        {selectedRole?.description && (
          <p className="text-xs text-muted-foreground mt-1">{selectedRole.description}</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Permissions by Module</span>
          <Badge variant="secondary">Effective Permissions: {effectiveCount}</Badge>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {grouped.map(([groupLabel, items]) => {
            const isOpen = expandedGroups[groupLabel] ?? true;
            const toggleableCodes = items
              .filter((p) => !disabled && p.grantable && !inheritedSet.has(p.code))
              .map((p) => p.code);
            const allSelected =
              toggleableCodes.length > 0 && toggleableCodes.every((c) => additionalSet.has(c));
            const someSelected =
              toggleableCodes.some((c) => additionalSet.has(c)) && !allSelected;
            const allInherited =
              items.length > 0 && items.every((p) => inheritedSet.has(p.code));

            const handleToggleGroupAll = () => {
              if (toggleableCodes.length === 0) return;
              if (allSelected) {
                const toRemove = new Set(toggleableCodes);
                onAdditionalChange(additionalCodes.filter((c) => !toRemove.has(c)));
              } else {
                const merged = new Set([...additionalCodes, ...toggleableCodes]);
                onAdditionalChange(Array.from(merged));
              }
            };

            return (
              <div key={groupLabel} className="border rounded-md overflow-hidden">
                <div className="w-full flex items-center justify-between px-3 py-2 bg-muted/40 text-sm font-medium hover:bg-muted/60">
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="checkbox"
                      aria-label={`Select all in ${groupLabel}`}
                      checked={allSelected || allInherited}
                      disabled={toggleableCodes.length === 0}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected;
                      }}
                      onChange={handleToggleGroupAll}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <button
                      type="button"
                      onClick={() => toggleGroup(groupLabel)}
                      className="flex items-center gap-1.5 flex-1 text-left"
                    >
                      {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      {groupLabel}
                    </button>
                  </div>
                  <span className="text-xs text-muted-foreground">{items.length}</span>
                </div>
                {isOpen && (
                  <div className="divide-y">
                    {items.map((perm) => {
                      const isInherited = inheritedSet.has(perm.code);
                      const isAdditional = additionalSet.has(perm.code);
                      const checked = isInherited || isAdditional;
                      const canToggle = !disabled && perm.grantable && !isInherited;

                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start justify-between gap-3 px-3 py-2 text-xs ${
                            canToggle ? 'cursor-pointer hover:bg-muted/20' : 'opacity-80'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={checked}
                              disabled={!canToggle}
                              onChange={() => toggleAdditional(perm.code)}
                            />
                            <div>
                              <div className="font-mono font-medium">{perm.code}</div>
                              {perm.description && (
                                <div className="text-muted-foreground">{perm.description}</div>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            {isInherited && <Badge variant="secondary">Role</Badge>}
                            {!isInherited && isAdditional && <Badge>Additional</Badge>}
                            {!perm.grantable && !isInherited && (
                              <Badge variant="outline">Restricted</Badge>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
