import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { staffPermissionSourceLabel } from '../staffPermissionLabels';
import type { PermissionDecision } from '../types/staffPermission.types';

export function PermissionResult({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="font-medium text-success-700">Cho phép</span>
  ) : (
    <span className="font-medium text-gray-700">Từ chối</span>
  );
}

export function PermissionSource({ decision }: { decision: PermissionDecision }) {
  return (
    <>
      <p>{staffPermissionSourceLabel(decision.source)}</p>
      {decision.inheritedFrom.length > 0 && (
        <p className="mt-0.5 text-xs text-gray-500">
          Vai trò cấp quyền:{' '}
          {decision.inheritedFrom.map((role) => formatEnumLabel(role)).join(', ')}
        </p>
      )}
    </>
  );
}
