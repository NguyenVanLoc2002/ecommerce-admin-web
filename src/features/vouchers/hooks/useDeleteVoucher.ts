import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { voucherService } from '../services/voucherService';

export function useDeleteVoucher() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => voucherService.remove(id),
    retry: false,
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.vouchers.detail(id) });
      return queryClient.invalidateQueries({ queryKey: queryKeys.vouchers.lists() });
    },
  });
}
