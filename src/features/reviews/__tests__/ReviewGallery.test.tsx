import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewGallery } from '../components/ReviewGallery';
import type { reviewService } from '../services/reviewService';
import { AppError } from '@/shared/types/api.types';
import type { ReviewMedia } from '../types/review.types';

const { getMedia } = vi.hoisted(() => ({ getMedia: vi.fn<typeof reviewService.getMedia>() }));
vi.mock('../services/reviewService', () => ({ reviewService: { getMedia } }));

const media: ReviewMedia[] = Array.from({ length: 6 }, (_, index) => ({
  assetId: `asset-${index + 1}`,
  type: index === 4 ? 'VIDEO' : 'IMAGE',
  position: index,
  contentType: index === 4 ? 'video/mp4' : 'image/png',
  sizeBytes: 20,
  width: 240,
  height: 480,
  url: '/metadata-only',
  thumbnailUrl: index === 4 ? null : '/metadata-only-thumb',
  posterUrl: index === 4 ? '/metadata-only-poster' : null,
}));

describe('ReviewGallery', () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let client: QueryClient;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    client = new QueryClient();
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    getMedia.mockImplementation((_, id, variant) =>
      Promise.resolve(
        new Blob([id], {
          type: variant === 'video' ? 'video/mp4' : 'image/png',
        }),
      ),
    );
  });

  afterEach(() => {
    act(() => root.unmount());
    client.clear();
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    getMedia.mockReset();
  });

  function button(label: string) {
    const element = Array.from(container.querySelectorAll('button')).find(
      (candidate) =>
        (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label,
    );
    if (!element) throw new Error(`Missing button ${label}`);
    return element;
  }

  async function click(label: string) {
    await act(() => Promise.resolve().then(() => button(label).click()));
  }

  async function render(attachments = media) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <ReviewGallery reviewId="review" media={attachments} />
        </QueryClientProvider>,
      );
      await Promise.resolve();
    });
  }

  it('loads four thumbnails and the selected video poster, then waits for Play', async () => {
    await render();
    expect(getMedia.mock.calls.map(([, id, variant]) => [id, variant])).toEqual([
      ['asset-1', 'thumbnail'],
      ['asset-2', 'thumbnail'],
      ['asset-3', 'thumbnail'],
      ['asset-4', 'thumbnail'],
    ]);

    await click('Xem thêm 2 tệp');
    expect(document.activeElement).toBe(button('Về danh sách tệp'));
    expect(getMedia).toHaveBeenCalledTimes(5);
    expect(getMedia).toHaveBeenLastCalledWith(
      'review',
      'asset-5',
      'poster',
      expect.any(AbortSignal),
    );
    expect(container.querySelector('video')).toBeNull();

    await click('Phát video 5');
    expect(getMedia).toHaveBeenLastCalledWith(
      'review',
      'asset-5',
      'video',
      expect.any(AbortSignal),
    );
    await act(() =>
      Promise.resolve().then(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        );
      }),
    );
    expect(document.activeElement).toBe(button('Xem thêm 2 tệp'));
    expect(container.querySelector('video')).toBeNull();
  });

  it('keeps Play available for video metadata from an older backend', async () => {
    const video = { ...media[4], posterUrl: undefined };
    await render([video]);
    await click('Mở video 1');
    expect(getMedia).not.toHaveBeenCalled();
    await click('Phát video 1');
    expect(getMedia).toHaveBeenCalledExactlyOnceWith(
      'review',
      video.assetId,
      'video',
      expect.any(AbortSignal),
    );
  });

  it('distinguishes denied and missing media without offering a failed-file retry', async () => {
    getMedia.mockImplementation((_, id, variant) => {
      if (variant === 'image') {
        return Promise.reject(new AppError({
          success: false,
          code: id === 'asset-1' ? 'FORBIDDEN' : 'STORAGE_OBJECT_NOT_FOUND',
          message: 'fixture',
          timestamp: '',
          path: '',
        }));
      }
      return Promise.resolve(new Blob([id], { type: 'image/png' }));
    });
    await render(media.slice(0, 2));
    await click('Mở ảnh 1');
    await vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
      expect(container.textContent).toContain('Bạn không có quyền xem tệp này.');
    });
    expect(container.querySelector('[aria-label="Thử lại ảnh 1"]')).toBeNull();

    await click('Tệp sau');
    await vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
      expect(container.textContent).toContain('Không tìm thấy tệp.');
    });
    expect(container.querySelector('[aria-label="Thử lại ảnh 2"]')).toBeNull();
  });

  it('retries only the selected failed original and cancels a pending read on navigation', async () => {
    let signal: AbortSignal | undefined;
    getMedia.mockImplementation((_, id, variant, requestSignal) => {
      if (id === 'asset-1' && variant === 'image') return Promise.reject(new Error('Offline'));
      if (id === 'asset-2' && variant === 'image') {
        signal = requestSignal;
        return new Promise<Blob>(() => {});
      }
      return Promise.resolve(new Blob([id], { type: 'image/png' }));
    });
    await render();
    await click('Mở ảnh 1');
    await vi.waitFor(async () => {
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
      button('Thử lại ảnh 1');
    });
    await click('Thử lại ảnh 1');
    expect(
      getMedia.mock.calls.filter(([, id, variant]) => id === 'asset-1' && variant === 'image'),
    ).toHaveLength(2);
    expect(getMedia.mock.calls.filter(([, , variant]) => variant === 'thumbnail')).toHaveLength(4);

    await click('Tệp sau');
    expect(signal?.aborted).toBe(false);
    await click('Tệp sau');
    expect(signal?.aborted).toBe(true);
    expect(getMedia).toHaveBeenLastCalledWith(
      'review',
      'asset-3',
      'image',
      expect.any(AbortSignal),
    );
  });
});
