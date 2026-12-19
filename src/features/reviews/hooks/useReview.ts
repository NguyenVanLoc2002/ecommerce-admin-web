import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { reviewService } from '../services/reviewService';

import { useReviewActorKey } from './useReviewActorKey';

export function useReview(id?: string) {
  const actor = useReviewActorKey();
  return useQuery({
    queryKey: [...queryKeys.reviews.detail(id ?? ''), actor ?? null],
    queryFn: ({ signal }) => reviewService.getById(id ?? '', signal),
    staleTime: 60_000,
    enabled: Boolean(id),
  });
}
