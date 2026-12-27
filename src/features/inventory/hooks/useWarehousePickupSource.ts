import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { useActiveWarehouseOptions } from '@/shared/hooks/useActiveWarehouseOptions';
import { warehouseService } from '../services/warehouseService';

export function useWarehousePickupSource(open: boolean, sourceId: string) {
  const sources = useActiveWarehouseOptions(open);
  const source = useQuery({
    queryKey: [...queryKeys.warehouses.all, 'pickup-source', sourceId],
    queryFn: () => warehouseService.getById(sourceId),
    enabled: open && Boolean(sourceId),
    retry: false,
  });
  return { sources, source };
}
