import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { isConcurrencyErrorCode } from '@/shared/utils/adminPhase3Errors';
import type { AdjustStockRequest } from '../types/inventory.types';
import { inventoryService } from '../services/inventoryService';
import { isStockTransactionOutcomeUnknown } from '../utils/setStockFormError';

export function useAdjustStock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ body, key }: { body: AdjustStockRequest; key: string }) =>
      inventoryService.adjustStock(body, key),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
    },
    onError: (error) => {
      if (
        isStockTransactionOutcomeUnknown(error) ||
        (error instanceof AppError && isConcurrencyErrorCode(error.code))
      ) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      }
    },
  });
}
