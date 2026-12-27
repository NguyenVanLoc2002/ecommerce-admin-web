import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { PermissionDecision } from '../types/staffPermission.types';

const sourceLabels: Record<PermissionDecision['source'], string> = {
  INACTIVE: 'Tài khoản ngừng hoạt động',
  OUTSIDE_SCOPE: 'Ngoài phạm vi',
  ROLE_LIMIT: 'Giới hạn vai trò',
  DENY: 'Ghi đè từ chối',
  ALLOW: 'Ghi đè cho phép',
  ROLE: 'Theo vai trò',
  DEFAULT_DENY: 'Từ chối mặc định',
};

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
      <p>{sourceLabels[decision.source]}</p>
      {decision.inheritedFrom.length > 0 && (
        <p className="mt-0.5 text-xs text-gray-500">
          Vai trò cấp quyền:{' '}
          {decision.inheritedFrom.map((role) => formatEnumLabel(role)).join(', ')}
        </p>
      )}
    </>
  );
}
