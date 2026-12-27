import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewTable } from '../components/ReviewTable';
import type { Review } from '../types/review.types';
import { SoftDeleteState } from '@/shared/types/api.types';

const { getMedia } = vi.hoisted(() => ({ getMedia: vi.fn() }));
vi.mock('../services/reviewService', () => ({ reviewService: { getMedia } }));

const item: Review = {
  id: 'fixture', productId: 'p', productName: 'Áo khoác thử', sku: 'SKU-1', variantId: 'v',
  variantName: 'Màu lam', customerId: 'c', customerName: 'Khách thử', orderItemId: 'i',
  rating: 5, createdAt: '2026-12-18T09:00:00Z', updatedAt: null, status: 'PENDING',
  comment: 'Nội dung thử', adminNote: null, moderatedBy: null, moderatedAt: null, isDeleted: false,
  mediaCount: 2, mediaPreview: { assetId: 'asset-1', thumbnailUrl: '/metadata-only' },
};

describe('ReviewTable', () => {
  let host: HTMLDivElement;
  let root: Root;
  const onOpen = vi.fn();
  const onFiltersChange = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  function render(canWrite: boolean) {
    act(() => root.render(<ReviewTable data={{ items: [item], page: 0, size: 20, totalItems: 1, totalPages: 1, hasNext: false, hasPrevious: false }}
      isLoading={false} isError={false} onRetry={vi.fn()} onFiltersChange={onFiltersChange}
      filters={{ status: 'PENDING', page: 0, size: 20, sort: 'createdAt,asc', deletedState: SoftDeleteState.ACTIVE }}
      rowSelection={{}} onRowSelectionChange={vi.fn()} onOpen={onOpen} onApprove={vi.fn()} onReject={vi.fn()}
      canWrite={canWrite} isModerating={false}
    />));
  }

  it('shows the attachment count without requesting media or using metadata URLs', () => {
    render(true);
    expect(host.textContent).toContain('2 tệp');
    expect(host.querySelector('img, video, [src="/metadata-only"]')).toBeNull();
    expect(getMedia).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-sort="ascending"]')?.textContent).toContain('Ngày gửi');
    expect(host.querySelector('[aria-label="Số dòng mỗi trang"]')).not.toBeNull();
  });

  it('shows details but no selection or write actions to a read-only operator', () => {
    render(false);
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    const trigger = host.querySelector<HTMLButtonElement>('[aria-label="Thao tác đánh giá của Khách thử"]')!;
    act(() => trigger.click());
    const menu = document.body.querySelector('[role="menu"]');
    expect(menu?.querySelectorAll('[role="menuitem"]')).toHaveLength(1);
    act(() => menu?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.click());
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(item);
  });
});
