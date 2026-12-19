import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { reviewService } from '../services/reviewService';

import { useReviewActorKey } from './useReviewActorKey';

export function useReviewModerationPermission() {
  const actor = useReviewActorKey();
  return useQuery({
    queryKey: [...queryKeys.reviews.moderationPermission(), actor ?? null],
    queryFn: ({ signal }) => reviewService.getPermissions(signal),
    select: ({ active, permissions }) => ({
      read: active && permissions.some(({ code, allowed }) => code === 'review.read' && allowed),
      write: active && permissions.some(({ code, allowed }) => code === 'review.write' && allowed),
    }),
    enabled: Boolean(actor),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
}
