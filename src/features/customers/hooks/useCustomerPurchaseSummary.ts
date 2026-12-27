import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { customerService } from '../services/customerService';

export function useCustomerPurchaseSummary(customerId: string) {
  return useQuery({
    queryKey: queryKeys.customers.summary(customerId),
    queryFn: ({ signal }) => customerService.getSummary(customerId, signal),
    gcTime: 0,
  });
}
