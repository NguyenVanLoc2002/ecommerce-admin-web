import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { reviewService } from '../services/reviewService';

export function useReviewModerationPermission() {
  return useQuery({
    queryKey: queryKeys.reviews.moderationPermission(),
    queryFn: ({ signal }) => reviewService.getPermissions(signal),
    select: ({ active, permissions }) =>
      active && permissions.some(({ code, allowed }) => code === 'review.write' && allowed),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
