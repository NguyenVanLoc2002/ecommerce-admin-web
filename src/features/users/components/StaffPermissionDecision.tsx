import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { PermissionDecision } from '../types/staffPermission.types';

const sourceLabels: Record<PermissionDecision['source'], string> = {
  INACTIVE: 'Inactive account',
  OUTSIDE_SCOPE: 'Outside scope',
  ROLE_LIMIT: 'Role limit',
  DENY: 'Deny override',
  ALLOW: 'Allow override',
  ROLE: 'Role grant',
  DEFAULT_DENY: 'Default deny',
};

export function PermissionResult({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <span className="font-medium text-success-700">Allowed</span>
  ) : (
    <span className="font-medium text-gray-700">Denied</span>
  );
}

export function PermissionSource({ decision }: { decision: PermissionDecision }) {
  return (
    <>
      <p>{sourceLabels[decision.source]}</p>
      {decision.inheritedFrom.length > 0 && (
        <p className="mt-0.5 text-xs text-gray-500">
          Role grants: {decision.inheritedFrom.map((role) => formatEnumLabel(role)).join(', ')}
        </p>
      )}
    </>
  );
}
