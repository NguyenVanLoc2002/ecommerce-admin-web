import { useAuthStore } from '@/shared/stores/authStore';
import type { AdminUser } from '../types/user.types';

export type UserAccountAction = 'lock' | 'unlock' | 'delete';

export function useUserAccountActions(user?: AdminUser) {
  const currentUser = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const canManage =
    Boolean(currentUser) &&
    user !== undefined &&
    String(currentUser?.id) !== user.id &&
    (role === 'SUPER_ADMIN' ||
      (role === 'ADMIN' &&
        user.roles.every((targetRole) => targetRole === 'STAFF' || targetRole === 'CUSTOMER')));

  const statusAction: 'lock' | 'unlock' | undefined = !canManage
    ? undefined
    : user?.status === 'ACTIVE'
      ? 'lock'
      : user?.status === 'LOCKED'
        ? 'unlock'
        : undefined;
  return { canManage, statusAction };
}
