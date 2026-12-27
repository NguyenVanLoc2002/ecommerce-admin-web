import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { carrierService } from '@/features/carriers/services/carrierService';

export function useShipmentCarrierOptions(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.carriers.activeOptions(),
    queryFn: () => carrierService.getActiveOptions(),
    staleTime: 30_000,
    enabled,
    retry: false,
  });
}
