import { describe, expect, it, vi } from 'vitest';
import { requestBlob } from '@/shared/lib/axios';
import { reviewService } from '../services/reviewService';

vi.mock('@/shared/lib/axios', () => ({ requestBlob: vi.fn() }));

describe('reviewService.getMedia', () => {
  it.each([
    { variant: 'thumbnail', collection: 'media', mime: 'image/png', params: { thumbnail: true } },
    { variant: 'image', collection: 'media', mime: 'image/jpeg', params: undefined },
    { variant: 'video', collection: 'videos', mime: 'video/mp4', params: undefined },
    { variant: 'poster', collection: 'videos', mime: 'image/jpeg', params: undefined },
  ] as const)(
    'requests the authenticated admin $variant route',
    async ({ variant, collection, mime, params }) => {
      const blob = new Blob(['bytes'], { type: mime });
      const { signal } = new AbortController();
      vi.mocked(requestBlob, { partial: true }).mockResolvedValue({ data: blob });

      await expect(reviewService.getMedia('review-id', 'asset-id', variant, signal)).resolves.toBe(
        blob,
      );
      expect(requestBlob).toHaveBeenLastCalledWith(
        expect.objectContaining({
          method: 'GET',
          url: `/admin/reviews/review-id/${collection}/asset-id${variant === 'poster' ? '/poster' : ''}`,
          params,
          signal,
        }),
      );
    },
  );

  it('rejects a successful response with invalid or empty media bytes', async () => {
    const { signal } = new AbortController();
    for (const data of [new Blob(), new Blob(['error'], { type: 'application/json' })]) {
      vi.mocked(requestBlob, { partial: true }).mockResolvedValue({ data });
      await expect(
        reviewService.getMedia('review-id', 'asset-id', 'image', signal),
      ).rejects.toThrow('Unexpected review media response.');
    }
  });
});
