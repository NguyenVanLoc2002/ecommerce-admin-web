import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { userService } from '../services/userService';

export function useDeleteUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => userService.remove(id, reason),
    onSuccess: (_, { id }) => {
      queryClient.removeQueries({ queryKey: queryKeys.users.detail(id), exact: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.users.lists() });
    },
  });
}
