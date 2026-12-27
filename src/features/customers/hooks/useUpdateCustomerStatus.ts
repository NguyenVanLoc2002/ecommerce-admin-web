import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { customerService } from '../services/customerService';
import type { UpdateCustomerStatusRequest } from '../types/customer.types';

interface UpdateCustomerStatusVariables {
  id: string;
  body: UpdateCustomerStatusRequest;
}

export function useUpdateCustomerStatus() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ id, body }: UpdateCustomerStatusVariables) =>
      customerService.updateStatus(id, body),
    onSuccess: async (_data, { id }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.customers.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.customers.detail(id) }),
      ]);
    },
  });

  async function reloadCustomer(id: string) {
    try {
      return await queryClient.fetchQuery({
        queryKey: queryKeys.customers.detail(id),
        queryFn: () => customerService.getById(id),
        staleTime: 0,
      });
    } finally {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers.lists() });
    }
  }

  return { ...mutation, reloadCustomer };
}
