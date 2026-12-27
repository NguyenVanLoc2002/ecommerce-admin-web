import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import type { StaffPermissions } from '@/features/users/types/staffPermission.types';
import { useAuthStore } from '@/shared/stores/authStore';
import { Role } from '@/shared/types/auth.types';
import type { AuthUser } from '@/shared/types/auth.types';

export type MarketingResource = 'promotion' | 'voucher';

export function marketingGrant(data: StaffPermissions | undefined, code: string) {
  return Boolean(data?.active && Array.isArray(data.permissions) && data.permissions.some((entry) => entry.code === code && entry.allowed));
}

export function marketingWrite(data: StaffPermissions | undefined, resource: MarketingResource, role: Role | null) {
  return (role === Role.ADMIN || role === Role.SUPER_ADMIN)
    && Boolean(data && Array.isArray(data.roles) && data.roles.some((name) => name === Role.ADMIN || name === Role.SUPER_ADMIN))
    && marketingGrant(data, `${resource}.read`)
    && marketingGrant(data, `${resource}.write`);
}

function actor(user: AuthUser | null) {
  return user?.id != null ? `id:${user.id}` : user?.email ? `email:${user.email}` : null;
}

export function useMarketingPermission(resource: MarketingResource, monitor = false) {
  const role = useAuthStore((state) => state.role);
  const actorKey = useAuthStore((state) => actor(state.user));
  const permission = useStaffSessionPermissions(monitor
    ? { refetchOnWindowFocus: true, refetchInterval: 15000 }
    : undefined);
  const data = permission.isSuccess ? permission.data : undefined;
  return {
    pending: permission.isPending,
    error: permission.isError,
    hasPermission: (code: string) => marketingGrant(data, code),
    canRead: marketingGrant(data, `${resource}.read`),
    canWrite: marketingWrite(data, resource, role),
    refetch: permission.refetch,
    recheckWrite: async () => {
      if (!actorKey) return false;
      const next = await permission.refetch();
      const session = useAuthStore.getState();
      return actor(session.user) === actorKey && next.isSuccess && marketingWrite(next.data, resource, session.role);
    },
  };
}

/** STAFF need discovery; retain existing admin links until a snapshot is already available.
 *  MarketingGuard independently verifies current effective permissions on entry. */
export function useMarketingNavigation() {
  const role = useAuthStore((state) => state.role);
  const isAdmin = role === Role.ADMIN || role === Role.SUPER_ADMIN;
  const query = useStaffSessionPermissions({ enabled: role === Role.STAFF });
  const data = query.isSuccess ? query.data : undefined;
  const legacyAdminLinks = isAdmin && query.isPending;
  return {
    canReadPromotions: legacyAdminLinks || marketingGrant(data, 'promotion.read'),
    canReadVouchers: legacyAdminLinks || marketingGrant(data, 'voucher.read'),
  };
}
