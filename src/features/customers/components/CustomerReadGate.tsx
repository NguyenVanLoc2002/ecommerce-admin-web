import { useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { usePermission } from '@/constants/permissions';
import { queryKeys } from '@/constants/queryKeys';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';

export interface CustomerAccess {
  actorId: string;
  canWrite: boolean;
  canReadAddresses: boolean;
  canReadOrders: boolean;
  recheckWrite: () => Promise<boolean>;
}

export function CustomerReadGate({ children }: { children: (access: CustomerAccess) => ReactNode }) {
  // Customer pages can stay open between cases; refresh the one actor-level
  // grant set so a revoked read is not kept on screen until the next navigation.
  const permission = useStaffSessionPermissions({ refetchOnWindowFocus: true, refetchInterval: 30_000 });
  const roleCanWrite = usePermission('customers', 'write');
  const client = useQueryClient();
  const allowed = (code: string) =>
    permission.isSuccess && permission.data.active &&
    permission.data.permissions.some((grant) => grant.code === code && grant.allowed);
  const canRead = allowed('customer.read');
  const blocked = permission.isSuccess && !canRead;
  useEffect(() => {
    if (blocked) client.removeQueries({ queryKey: queryKeys.customers.all });
  }, [blocked, client]);

  if (permission.isError) {
    return <ErrorCard message="Không xác minh được quyền xem khách hàng." onRetry={() => void permission.refetch()} />;
  }
  if (permission.isPending) {
    return <div role="status" aria-label="Đang kiểm tra quyền xem khách hàng"><SkeletonDetail /></div>;
  }
  if (!canRead) {
    return <ErrorCard message="Bạn không có quyền xem dữ liệu khách hàng." />;
  }

  return children({
    actorId: permission.data.userId,
    canReadAddresses: allowed('customer.address.read'),
    canReadOrders: allowed('order.read'),
    canWrite: roleCanWrite && allowed('customer.write'),
    recheckWrite: async () => {
      if (!roleCanWrite) return false;
      const next = await permission.refetch();
      return next.isSuccess && next.data.active &&
        ['customer.read', 'customer.write'].every((code) =>
          next.data.permissions.some((grant) => grant.code === code && grant.allowed),
        );
    },
  });
}
