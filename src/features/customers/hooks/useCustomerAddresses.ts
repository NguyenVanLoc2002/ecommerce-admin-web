import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { customerService } from '../services/customerService';

export function useCustomerAddresses(customerId: string) {
  return useQuery({
    queryKey: queryKeys.customers.addresses(customerId),
    queryFn: ({ signal }) => customerService.getAddresses(customerId, signal),
    gcTime: 0,
  });
}
