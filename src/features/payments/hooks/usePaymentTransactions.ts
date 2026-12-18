import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { paymentService } from '../services/paymentService';

export function usePaymentTransactions(paymentId?: string, authorized = true) {
  return useQuery({
    queryKey: queryKeys.payments.transactions(paymentId ?? ''),
    queryFn: () => paymentService.getTransactions(paymentId ?? ''),
    staleTime: 60_000,
    enabled: Boolean(paymentId && authorized),
    retry: false,
  });
}
