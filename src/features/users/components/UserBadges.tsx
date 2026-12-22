import { Badge } from '@/shared/components/ui/Badge';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import type { AdminUserStatus } from '../types/user.types';

const roleVariantMap: Partial<Record<string, 'default' | 'primary' | 'info'>> = {
  STAFF: 'default',
  ADMIN: 'info',
  SUPER_ADMIN: 'primary',
};

const statusVariantMap: Record<AdminUserStatus, 'success' | 'warning' | 'danger'> = {
  ACTIVE: 'success',
  INACTIVE: 'warning',
  LOCKED: 'danger',
};

export function UserStatusBadge({ status }: { status: AdminUserStatus }) {
  return (
    <Badge variant={statusVariantMap[status]}>
      {{ ACTIVE: 'Hoạt động', INACTIVE: 'Ngừng hoạt động', LOCKED: 'Đã khóa' }[status] ??
        formatEnumLabel(status)}
    </Badge>
  );
}

export function UserRoleBadge({ role }: { role: string }) {
  return <Badge variant={roleVariantMap[role] ?? 'default'}>{formatEnumLabel(role)}</Badge>;
}
