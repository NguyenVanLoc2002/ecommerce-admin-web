import { apiClient, requestBlob } from '@/shared/lib/axios';
import type { EntityId, PaginatedResponse } from '@/shared/types/api.types';
import { cleanParams } from '@/shared/utils/cleanParams';
import { toSoftDeleteQuery } from '@/shared/utils/softDelete';
import type {
  Review,
  ReviewListParams,
  ReviewPermissions,
  UpdateReviewStatusRequest,
} from '../types/review.types';

export type ReviewMediaVariant = 'thumbnail' | 'image' | 'video' | 'poster';

export const reviewService = {
  getList: ({ deletedState, sort, ...params }: ReviewListParams, signal?: AbortSignal) =>
    apiClient.get<PaginatedResponse<Review>>('/admin/reviews', {
      signal,
      params: cleanParams({
        ...params,
        ...toReviewSortParams(sort),
        ...toSoftDeleteQuery(deletedState),
      }),
    }),

  getById: (id: EntityId, signal?: AbortSignal) =>
    apiClient.get<Review>(`/admin/reviews/${encodeURIComponent(id)}`, { signal }),

  getPermissions: (signal: AbortSignal) =>
    apiClient.get<ReviewPermissions>('/admin/permissions/me', { signal }),

  async getMedia(
    id: EntityId,
    assetId: EntityId,
    variant: ReviewMediaVariant,
    signal: AbortSignal,
  ) {
    const collection = variant === 'video' || variant === 'poster' ? 'videos' : 'media';
    const suffix = variant === 'poster' ? '/poster' : '';
    // Use the authenticated admin route for these bytes, including when metadata contains a URL.
    const url = `/admin/reviews/${encodeURIComponent(id)}/${collection}/${encodeURIComponent(assetId)}${suffix}`;
    const { data } = await requestBlob({
      method: 'GET',
      url,
      params: variant === 'thumbnail' ? { thumbnail: true } : undefined,
      timeout: variant === 'video' ? 120_000 : undefined,
      signal,
    });
    const validType =
      variant === 'video'
        ? data?.type === 'video/mp4'
        : /^image\/(jpeg|png|webp)$/.test(data?.type ?? '');
    if (!data?.size || !validType) throw new Error('Unexpected review media response.');
    return data;
  },

  moderate: (id: EntityId, body: UpdateReviewStatusRequest) =>
    apiClient.patch<Review>(`/admin/reviews/${encodeURIComponent(id)}/status`, body),
};

function toReviewSortParams(sort?: string) {
  if (!sort) {
    return {};
  }

  const [field, direction] = sort.split(',');
  return {
    sort: field,
    direction,
  };
}
