import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { warehouseService } from '@/features/inventory/services/warehouseService';
import { warehouseAssignments, type AssignmentChange } from '../services/staffPermissionService';

export function useWarehouseAssignments(actor: string, id: string, canList: boolean) {
  const cache = useQueryClient();
  const key = ['warehouse-assignments', actor, id];
  const view = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => warehouseAssignments.get(id, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: 15000,
  });
  const options = useQuery({
    queryKey: ['assignment-options', actor, id],
    queryFn: () => warehouseService.getList({ status: 'ACTIVE' }),
    enabled: canList && view.isSuccess,
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  const write = useMutation({
    mutationFn: (change: AssignmentChange) => warehouseAssignments.set(id, change),
    retry: false,
    onSuccess: async (data) => {
      await cache.cancelQueries({ queryKey: key });
      cache.setQueryData(key, data);
      await Promise.all(
        [
          queryKeys.users.permissions(id),
          queryKeys.users.detail(id),
          queryKeys.auditLog.list({ entityType: 'USER', entityId: id }),
        ].map((queryKey) => cache.invalidateQueries({ queryKey })),
      );
    },
  });
  return { view, options, write };
}
