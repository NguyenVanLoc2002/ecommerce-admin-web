import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { isConcurrencyErrorCode } from '@/shared/utils/adminPhase3Errors';
import { inventoryService } from '../services/inventoryService';
import { isStockTransactionOutcomeUnknown } from '../utils/setStockFormError';

export function useAdjustStock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: inventoryService.adjustStock,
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
