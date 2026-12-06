import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewGallery } from '../components/ReviewGallery';
import type { reviewService } from '../services/reviewService';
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

    await click('View 2 more attachments');
    expect(document.activeElement).toBe(button('Back to previews'));
    expect(getMedia).toHaveBeenCalledTimes(5);
    expect(getMedia).toHaveBeenLastCalledWith(
      'review',
      'asset-5',
      'poster',
      expect.any(AbortSignal),
    );
    expect(container.querySelector('video')).toBeNull();

    await click('Play video 5');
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
    expect(document.activeElement).toBe(button('View 2 more attachments'));
    expect(container.querySelector('video')).toBeNull();
  });

  it('keeps Play available for video metadata from an older backend', async () => {
    const video = { ...media[4], posterUrl: undefined };
    await render([video]);
    await click('Open video 1');
    expect(getMedia).not.toHaveBeenCalled();
    await click('Play video 1');
    expect(getMedia).toHaveBeenCalledExactlyOnceWith(
      'review',
      video.assetId,
      'video',
      expect.any(AbortSignal),
    );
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
    await click('Open image 1');
    await vi.waitFor(async () => {
      await act(() => Promise.resolve());
      button('Retry image 1');
    });
    await click('Retry image 1');
    expect(
      getMedia.mock.calls.filter(([, id, variant]) => id === 'asset-1' && variant === 'image'),
    ).toHaveLength(2);
    expect(getMedia.mock.calls.filter(([, , variant]) => variant === 'thumbnail')).toHaveLength(4);

    await click('Next attachment');
    expect(signal?.aborted).toBe(false);
    await click('Next attachment');
    expect(signal?.aborted).toBe(true);
    expect(getMedia).toHaveBeenLastCalledWith(
      'review',
      'asset-3',
      'image',
      expect.any(AbortSignal),
    );
  });
});
