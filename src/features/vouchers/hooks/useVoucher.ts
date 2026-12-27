import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { voucherService } from '../services/voucherService';

export function useVoucher(id?: string) {
  return useQuery({
    queryKey: queryKeys.vouchers.detail(id ?? ''),
    queryFn: () => voucherService.getById(id ?? ''),
    retry: false,
    staleTime: 0,
    enabled: Boolean(id),
  });
}
