import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { warehouseOptionService } from '@/shared/services/warehouseOptionService';

export function useActiveWarehouseOptions(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.warehouses.all, 'options'],
    queryFn: warehouseOptionService.getActive,
    enabled,
    staleTime: 5 * 60_000,
  });
}
