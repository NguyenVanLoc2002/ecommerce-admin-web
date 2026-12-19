import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import type { EntityId } from '@/shared/types/api.types';
import { reviewService, type ReviewMediaVariant } from '../services/reviewService';

import { useReviewActorKey } from './useReviewActorKey';

export function useReviewMedia(reviewId: EntityId, assetId: EntityId, variant: ReviewMediaVariant) {
  const actor = useReviewActorKey();
  return useQuery({
    queryKey: [...queryKeys.reviews.media(reviewId, assetId, variant), actor ?? null],
    queryFn: ({ signal }) => reviewService.getMedia(reviewId, assetId, variant, signal),
    // Keep bytes only while in use, and avoid background downloads after moderation.
    gcTime: 0,
    staleTime: 'static',
    networkMode: 'always',
    retry: false,
  });
}

export function useReviewMediaObjectUrl(blob?: Blob) {
  const [object, setObject] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setObject({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return object && object.blob === blob ? object.url : undefined;
}
