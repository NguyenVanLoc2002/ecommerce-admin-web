import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { productService } from '../services/productService';
import type { ProductBulkStatus, ProductBulkStatusOutcome } from '../types/product.types';

interface BulkStatusUpdate {
  ids: string[];
  status: ProductBulkStatus;
}

const STATUS_UPDATE_BATCH_SIZE = 5;

export function useBulkUpdateProductStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async ({ ids, status }: BulkStatusUpdate) => {
      const outcomes: ProductBulkStatusOutcome[] = [];
      for (let start = 0; start < ids.length; start += STATUS_UPDATE_BATCH_SIZE) {
        const batch = ids.slice(start, start + STATUS_UPDATE_BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map((id) => productService.updateStatus(id, status)),
        );
        results.forEach((result, index) => {
          const id = batch[index];
          if (result.status === 'fulfilled') {
            outcomes.push({ id, succeeded: true });
          } else {
            const error: unknown = result.reason;
            outcomes.push({
              id,
              succeeded: false,
              message:
                error instanceof AppError
                  ? getAdminErrorMessage(error, 'Không thể hoàn tất thao tác với sản phẩm.')
                  : 'Không thể cập nhật trạng thái. Vui lòng thử lại.',
            });
          }
        });
      }
      return { status, outcomes };
    },
    onSuccess: ({ outcomes }) => {
      const succeededIds = outcomes.flatMap((outcome) => (outcome.succeeded ? [outcome.id] : []));
      for (const id of succeededIds) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(id) });
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.products.lists() });
    },
  });
}

export function useBulkDeleteProducts() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => productService.remove(id)));
      const failed = results.filter((r) => r.status === 'rejected').length;
      return { total: ids.length, failed, succeeded: ids.length - failed };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.lists() });
    },
  });
}
