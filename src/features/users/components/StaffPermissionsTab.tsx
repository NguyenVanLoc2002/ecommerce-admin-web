import { WarehouseAssignments } from './WarehouseAssignments';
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
  const session = useStaffSessionPermissions({
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const tokenRole = useAuthStore((state) => state.role);
  const [filters, setFilters] = useState({ code: '', group: '', source: '', access: '' });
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
  const canEditCode = (code: string) => canEditOverrides &&
    (!code.startsWith('shipping.policy.') || tokenRole === 'SUPER_ADMIN') &&
    (!['loyalty.assignment.manage', 'loyalty.preparation.write', 'loyalty.report.read'].includes(code) || (tokenRole === 'SUPER_ADMIN' && session.data?.userId !== userId &&
      !current?.roles.includes('CUSTOMER') && (
        current?.roles.some(role => role === 'ADMIN' || role === 'SUPER_ADMIN') ||
        code === 'loyalty.preparation.write' && current?.roles.includes('STAFF')
      ))) &&
    (code !== 'finance.read' || (tokenRole === 'SUPER_ADMIN' && current?.roles.some(role => role === 'ADMIN' || role === 'SUPER_ADMIN') && !current?.roles.includes('CUSTOMER'))) &&
    (!code.startsWith('payment.refund.cases.') || (tokenRole === 'SUPER_ADMIN' && current?.roles.some(role => role === 'ADMIN' || role === 'SUPER_ADMIN'))) &&
    (!code.startsWith('shipment.exceptions.') || (tokenRole === 'SUPER_ADMIN' && current?.roles.some(role => role === 'ADMIN' || role === 'SUPER_ADMIN')));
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
            ? 'Bạn không có quyền xem phân quyền của nhân viên này.'
            : 'Không thể tải phân quyền nhân viên.'
        }
        onRetry={() => void permissions.refetch()}
      />
    );
  }
  if (permissions.isPending || (permissions.isFetching && !permissions.isFetchedAfterMount)) {
    return <p role="status">Đang tải quyền nhân viên…</p>;
  }

  const decisions = permissions.data.permissions;
  const rows = decisions.filter(
    (row) =>
      (!onlyOverrides || row.override != null) &&
      row.code.toLowerCase().includes(filters.code.trim().toLowerCase()) &&
      (!filters.group || row.code.split('.')[0] === filters.group) &&
      (!filters.source || row.source === filters.source) &&
      (!filters.access || String(row.allowed) === filters.access),
  );
  const allowed = (permission: string) =>
    session.data?.permissions.some((item) => item.code === permission && item.allowed);
  const manage =
    canEditOverrides &&
    permissions.data.active &&
    allowed('warehouse.assignments.manage') &&
    (permissions.data.roles.includes('STAFF') ||
      (tokenRole === 'SUPER_ADMIN' && permissions.data.roles.includes('ADMIN')));

  return (
    <section className="space-y-5" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-base font-semibold text-gray-900">
            Vai trò đã gán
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
            Sửa vai trò
          </Button>
        )}
      </div>
      {manage && session.data ? (
        <WarehouseAssignments
          key={session.data.userId + '-' + userId}
          actor={session.data.userId}
          id={userId}
        />
      ) : (
        <section className="rounded-xl border bg-white p-4">
          <h3 className="font-semibold">Phân công kho</h3>
          <p className="text-sm text-gray-600">Không có quyền phân công kho cho tài khoản này.</p>
        </section>
      )}
      {session.isError && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700" role="status">
          Không xác minh được quyền chỉnh sửa.
          <Button size="sm" variant="secondary" onClick={() => void session.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-gray-900">Quyền toàn cục (GLOBAL)</h3>
          <Checkbox label="Chỉ hiện ghi đè" checked={onlyOverrides} onChange={setOnlyOverrides} />
        </div>
        <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            className="min-w-0 rounded-lg border p-2"
            aria-label="Mã quyền"
            placeholder="Mã quyền"
            value={filters.code}
            onChange={(e) => setFilters({ ...filters, code: e.target.value })}
          />
          {(['group', 'source', 'access'] as const).map((key) => {
            const title = { group: 'Nhóm', source: 'Nguồn', access: 'Hiệu lực' }[key];
            const options =
              key === 'access'
                ? ['true', 'false']
                : [
                    ...new Set(
                      decisions.map((row) =>
                        key === 'group' ? row.code.split('.')[0] : row.source,
                      ),
                    ),
                  ].sort();
            return (
              <select
                key={key}
                className="min-w-0 rounded-lg border p-2"
                aria-label={title}
                value={filters[key]}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
              >
                <option value="">{title}</option>
                {options.map((value) => (
                  <option key={value} value={value}>
                    {value === 'true' ? 'Cho phép' : value === 'false' ? 'Từ chối' : value}
                  </option>
                ))}
              </select>
            );
          })}
        </div>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-gray-600">
            {onlyOverrides
              ? 'Tài khoản này chưa có ghi đè quyền toàn cục.'
              : 'Không có quyền GLOBAL phù hợp.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className="w-full text-left text-sm text-gray-700"
              aria-label="Quyền toàn cục (GLOBAL)"
            >
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Quyền
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Nguồn
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Ghi đè
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Hiệu lực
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
                          <p className="mt-1 font-medium text-warning-700">Cần xem lại</p>
                        )}
                      </th>
                      <td className="px-4 py-3">
                        <PermissionSource decision={row} />
                      </td>
                      <td className="px-4 py-3">
                        {canEditCode(row.code) && (!limited || row.override) ? (
                          <Select
                            aria-label={`Ghi đè quyền ${row.code}`}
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
      {change && canEditOverrides && (change.draft.kind === 'override' ? canEditCode(change.draft.row.code) : canEditRoles) && (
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
