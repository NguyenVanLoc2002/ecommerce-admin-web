import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import type { EntityId } from '@/shared/types/api.types';
import { warehouseService } from '../services/warehouseService';
import type { UpdateWarehouseRequest } from '../types/inventory.types';

export function useUpdateWarehouse() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, body }: { id: EntityId; body: UpdateWarehouseRequest }) =>
      warehouseService.update(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.warehouses.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.carriers.ahamoveIntegrations() });
    },
  });
}
