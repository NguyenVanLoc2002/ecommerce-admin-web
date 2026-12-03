import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { warehouseService } from '../services/warehouseService';

export function useWarehouseOptions(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.warehouses.all, 'options'],
    queryFn: () =>
      warehouseService.getList({
        status: 'ACTIVE',
        deletedState: 'ACTIVE',
      }),
    enabled,
    staleTime: 5 * 60_000,
  });
}
