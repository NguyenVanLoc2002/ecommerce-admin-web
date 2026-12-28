import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { returnStatusLabels } from '../components/returnDisplay';
import { toast } from '@/shared/stores/uiStore';
import { decideOrderReturn, type OrderReturn, type ReturnDecision } from '../services/orderReturnService';

export function useReturnDecision(entry: OrderReturn) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: { action: ReturnDecision; reason: string; key: string; deliveredAt?: string }) =>
      decideOrderReturn(entry, request.action, request.reason, request.key, request.deliveredAt),
    onSuccess: (result) => {
      toast.success(`Trạng thái đổi trả: ${returnStatusLabels[result.status] ?? 'Trạng thái chưa xác định'}.`);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnLists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnDetail(entry.id) }),
      ]);
    },
  });
}
