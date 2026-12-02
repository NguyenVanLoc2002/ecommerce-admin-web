import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { AppError, type EntityId } from '@/shared/types/api.types';
import { reviewService } from '../services/reviewService';
import type { UpdateReviewStatusRequest } from '../types/review.types';

export function isReviewConflict(error: unknown) {
  return error instanceof AppError && error.code === 'REVIEW_ALREADY_MODERATED';
}

export function useModerateReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...request }: UpdateReviewStatusRequest & { id: EntityId }) =>
      reviewService.moderate(id, request),
    onSuccess: (review) => {
      queryClient.setQueryData(queryKeys.reviews.detail(review.id), review);
    },
  });
}
