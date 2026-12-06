import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Select } from '@/shared/components/ui/Select';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { useStaffPermissions, useStaffSessionPermissions } from '../hooks/useStaffPermissions';
import { useUserAccountActions } from '../hooks/useUserAccountActions';
import {
  overrideLabels,
  type OverrideMode,
  type StaffPermissions,
} from '../types/staffPermission.types';
import type { AdminUser } from '../types/user.types';
import { UserRoleBadge } from './UserBadges';
import { PermissionResult, PermissionSource } from './StaffPermissionDecision';
import { StaffPermissionChangeDialog, type PermissionChange } from './StaffPermissionChangeDialog';

const overrideModes: OverrideMode[] = ['INHERIT', 'ALLOW', 'DENY'];

export function StaffPermissionsTab({ user }: { user: AdminUser }) {
  const userId = user.id;
  const headingId = useId();
  const queryClient = useQueryClient();
  const permissions = useStaffPermissions(userId);
  const session = useStaffSessionPermissions();
  const tokenRole = useAuthStore((state) => state.role);
  const [onlyOverrides, setOnlyOverrides] = useState(false);
  const [change, setChange] = useState<{ draft: PermissionChange; snapshot: StaffPermissions }>();
  const current = permissions.data;
  const { canManage } = useUserAccountActions(current && { ...user, roles: current.roles });
  const canEditOverrides =
    canManage &&
    session.isSuccess &&
    session.data.active &&
    tokenRole != null &&
    session.data.roles.includes(tokenRole);
  const canEditRoles =
    canEditOverrides &&
    tokenRole === 'SUPER_ADMIN' &&
    session.data?.permissions.some(
      ({ code, allowed }) => code === 'staff.accounts.write' && allowed,
    );
  const refreshing = permissions.isFetching || session.isFetching;

  if (permissions.isError) {
    const forbidden =
      permissions.error instanceof AppError && permissions.error.code === 'FORBIDDEN';
    return (
      <ErrorCard
        message={
          forbidden
            ? 'You do not have permission to view these staff permissions.'
            : 'Unable to load staff permissions.'
        }
        onRetry={() => void permissions.refetch()}
      />
    );
  }
  if (permissions.isPending || (permissions.isFetching && !permissions.isFetchedAfterMount)) {
    return <p role="status">Loading staff permissions…</p>;
  }

  const rows = permissions.data.permissions.filter((row) => !onlyOverrides || row.override != null);

  return (
    <section className="space-y-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-base font-semibold text-gray-900">
            Assigned roles
          </h2>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {permissions.data.roles.map((role) => (
              <li key={role}>
                <UserRoleBadge role={role} />
              </li>
            ))}
          </ul>
        </div>
        {canEditRoles && (
          <Button
            variant="secondary"
            size="sm"
            disabled={refreshing}
            onClick={() => setChange({ draft: { kind: 'roles' }, snapshot: permissions.data })}
          >
            Edit roles
          </Button>
        )}
      </div>
      {session.isError && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700" role="status">
          Unable to verify your editing access.
          <Button size="sm" variant="secondary" onClick={() => void session.refetch()}>
            Retry
          </Button>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-900">Global permissions</h3>
          <Checkbox label="Overrides only" checked={onlyOverrides} onChange={setOnlyOverrides} />
        </div>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-gray-600">
            {onlyOverrides
              ? 'This account has no global permission overrides.'
              : 'No global permissions are available.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-left text-sm text-gray-700"
              aria-label="Global permissions"
            >
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Permission
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Source
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Override
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Effective access
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => {
                  const mode = row.override ?? 'INHERIT';
                  const limited = row.source === 'ROLE_LIMIT' || row.source === 'OUTSIDE_SCOPE';
                  return (
                    <tr key={row.code}>
                      <th
                        scope="row"
                        className="w-1/4 break-all px-4 py-3 text-xs font-semibold text-gray-900"
                      >
                        {row.code}
                        {row.reviewRequired && (
                          <p className="mt-1 font-medium text-warning-700">Review required</p>
                        )}
                      </th>
                      <td className="px-4 py-3">
                        <PermissionSource decision={row} />
                      </td>
                      <td className="px-4 py-3">
                        {canEditOverrides && (!limited || row.override) ? (
                          <Select
                            aria-label={`Override for ${row.code}`}
                            disabled={refreshing}
                            value={mode}
                            options={overrideModes.map((value) => ({
                              value,
                              label: overrideLabels[value],
                              disabled: limited && value !== 'INHERIT' && value !== mode,
                            }))}
                            onChange={(event) => {
                              const nextMode = overrideModes.find(
                                (value) => value === event.target.value,
                              );
                              if (nextMode && nextMode !== mode) {
                                setChange({
                                  draft: { kind: 'override', row, mode: nextMode },
                                  snapshot: permissions.data,
                                });
                              }
                            }}
                          />
                        ) : (
                          overrideLabels[mode]
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <PermissionResult allowed={row.allowed} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {change && canEditOverrides && (change.draft.kind === 'override' || canEditRoles) && (
        <StaffPermissionChangeDialog
          change={change.draft}
          snapshot={change.snapshot}
          onClose={() => setChange(undefined)}
          onReload={async () => {
            setChange(undefined);
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: queryKeys.users.detail(userId) }),
              session.refetch(),
            ]);
          }}
        />
      )}
    </section>
  );
}
