import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ReservationTable } from '../components/ReservationTable';
import type { Reservation } from '../types/inventory.types';
import type { PaginatedResponse } from '@/shared/types/api.types';

const page: PaginatedResponse<Reservation> = {
  items: [],
  page: 0,
  size: 20,
  totalItems: 0,
  totalPages: 0,
  hasPrevious: false,
  hasNext: false,
};

const props = {
  filters: { page: 0, size: 20 },
  warehouses: [],
  onFiltersChange: vi.fn(),
  onReset: vi.fn(),
  onRetry: vi.fn(),
  data: page,
  isLoading: false,
};

describe('ReservationTable', () => {
  it('keeps every filter and reset action available when a request fails', () => {
    const markup = renderToStaticMarkup(
      <ReservationTable {...props} errorMessage="Invalid filters" onRetry={undefined} />,
    );

    for (const text of ['ID đơn hàng', 'Biến thể / SKU', 'Kho', 'Trạng thái', 'Đặt lại bộ lọc']) {
      expect(markup).toContain(text);
    }
    expect(markup).toContain('value="EXPIRED"');
    expect(markup).not.toContain('name="variantId"');
    expect(markup).toContain('Đây là màn hình chỉ đọc.');
    expect(markup).not.toContain('FULFILLED');
    expect(markup).toContain('Invalid filters');
  });

  it('distinguishes loading, an empty result, and an out-of-range page', () => {
    const loading = renderToStaticMarkup(<ReservationTable {...props} isLoading />);
    expect(loading).toContain('Đang tải giữ hàng');
    expect(loading).not.toContain('Không có lượt giữ hàng');

    const empty = renderToStaticMarkup(<ReservationTable {...props} />);
    expect(empty).toContain('Không có lượt giữ hàng');

    const outOfRange = renderToStaticMarkup(
      <ReservationTable {...props} data={{ ...page, page: 5, totalItems: 2, totalPages: 1 }} />,
    );
    expect(outOfRange).toContain('Về trang đầu');
    expect(outOfRange).not.toContain('Không có lượt giữ hàng');
  });

  it('renders nullable legacy fields with a placeholder and preserves the reported status', () => {
    const reservation: Reservation = {
      id: 'legacy-hold',
      orderId: null,
      orderCode: null,
      variantId: 'variant',
      variantSku: 'SKU-1',
      variantName: null,
      warehouseId: null,
      warehouseName: null,
      quantity: 2,
      status: 'EXPIRED',
      expiresAt: null,
      createdAt: '2026-11-28T00:00:00Z',
    };

    const markup = renderToStaticMarkup(
      <ReservationTable
        {...props}
        data={{ ...page, totalItems: 1, totalPages: 1, items: [reservation] }}
      />,
    );

    expect(markup).toContain('>—</span>');
    expect(markup).toContain('>Hết hạn</span>');
    expect(markup).toContain('SKU-1');
    expect(markup).toContain('Mã giữ hàng');
    expect(markup).toContain('Xem lượt giữ hàng legacy-hold');
    expect(markup).not.toContain('#null');
  });
});
