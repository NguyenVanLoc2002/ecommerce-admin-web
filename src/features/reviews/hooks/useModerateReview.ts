import { useMutation } from '@tanstack/react-query';
import type { EntityId } from '@/shared/types/api.types';
import { reviewService } from '../services/reviewService';
import type { UpdateReviewStatusRequest } from '../types/review.types';

export function useModerateReview() {
  return useMutation({
    // Moderation side effects are server-owned. Do not replay a lost PATCH automatically
    // or populate an account-independent detail cache with a previous actor's response.
    retry: false,
    mutationFn: ({ id, ...request }: UpdateReviewStatusRequest & { id: EntityId }) =>
      reviewService.moderate(id, request),
  });
}
