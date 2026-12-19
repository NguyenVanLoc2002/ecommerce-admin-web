import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { reviewService } from '../services/reviewService';
import type { ReviewListParams } from '../types/review.types';

import { useReviewActorKey } from './useReviewActorKey';

export function usePendingReviews(params: ReviewListParams, enabled = true) {
  const actor = useReviewActorKey();
  return useQuery({
    queryKey: [...queryKeys.reviews.list(params), actor ?? null],
    queryFn: ({ signal }) => reviewService.getList(params, signal),
    enabled,
    staleTime: 30_000,
  });
}
