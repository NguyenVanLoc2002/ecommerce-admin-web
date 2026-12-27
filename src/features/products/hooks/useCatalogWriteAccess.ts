import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';

export function useCatalogWriteAccess(resource: 'brand' | 'category') {
  const permissions = useStaffSessionPermissions();

  return {
    canWrite: Boolean(permissions.data?.active && permissions.data.permissions.some(
      (permission) => permission.code === `${resource}.write` && permission.allowed,
    )),
    isLoading: permissions.isLoading,
    isError: permissions.isError,
    refetch: permissions.refetch,
  };
}
