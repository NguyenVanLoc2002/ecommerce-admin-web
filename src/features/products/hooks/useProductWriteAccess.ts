import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { staffPermissionService } from '@/features/users/services/staffPermissionService';

export function useProductWriteAccess() {
  const query = useStaffSessionPermissions();
  return !query.isError && Boolean(query.data?.active && query.data.permissions.some(
    (permission) => permission.code === 'product.write' && permission.allowed,
  ));
}

export async function requireProductWrite() {
  const current = await staffPermissionService.getOwn(new AbortController().signal);
  if (!current.active || !current.permissions.some((permission) => permission.code === 'product.write' && permission.allowed)) {
    throw new Error('Bạn không còn quyền chỉnh sửa sản phẩm.');
  }
}
