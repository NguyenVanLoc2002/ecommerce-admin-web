import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { promotionService } from '../services/promotionService';

export function useDeletePromotion() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: (id: string) => promotionService.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.promotions.lists() });
      void queryClient.invalidateQueries({ queryKey: ['promotions', 'options'] });
    },
  });
}
