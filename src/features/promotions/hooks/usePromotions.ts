import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { promotionService } from '../services/promotionService';
import type { PromotionListParams } from '../types/promotion.types';

export function usePromotions(params: PromotionListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.promotions.list(params),
    queryFn: () => promotionService.getList(params),
    staleTime: 0,
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
  });
}
