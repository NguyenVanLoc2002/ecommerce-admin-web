import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/lib/axios';
import { useAuthStore } from '@/shared/stores/authStore';
import type { PaginatedResponse } from '@/shared/types/api.types';
import type { PromotionSummary } from '@/features/promotions/types/promotion.types';

export type VoucherPromotionOption = Pick<PromotionSummary, 'id' | 'name' | 'scope' | 'discountType' | 'discountValue' | 'maxDiscountAmount' | 'minimumOrderAmount'>;

export function useVoucherPromotionOptions(enabled: boolean, page: number, name: string, activeOnly = false) {
  const actorId = useAuthStore(({ user }) => user?.id);
  return useQuery({
    queryKey: ['vouchers', 'promotion-options', actorId, page, name, activeOnly],
    queryFn: ({ signal }) =>
      apiClient.get<PaginatedResponse<VoucherPromotionOption>>('/admin/promotions', {
        signal,
        params: { page, size: 40, sort: 'name,asc', name: name.trim() || undefined, active: activeOnly ? true : undefined },
      }),
    enabled: enabled && actorId != null,
    retry: false,
    staleTime: 0,
  });
}
