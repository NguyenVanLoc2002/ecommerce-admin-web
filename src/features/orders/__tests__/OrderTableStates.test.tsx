import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { OrderTable } from '../components/OrderTable';
import type { OrderSummary } from '../types/order.types';

function renderState(isLoading: boolean, isError: boolean, item?: OrderSummary, canReadCustomers = false) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <OrderTable
        data={item ? { items: [item], page: 0, size: 20, totalItems: 1, totalPages: 1, hasNext: false, hasPrevious: false } : undefined}
        canReadCustomers={canReadCustomers}
        isLoading={isLoading}
        isError={isError}
        onRetry={vi.fn()}
        filters={{ page: 0, size: 20, sort: 'createdAt,desc' }}
        onFiltersChange={vi.fn()}
        sort={{ column: 'createdAt', direction: 'desc' }}
        onSortChange={vi.fn()}
        onOpenFilters={vi.fn()}
      />
    </MemoryRouter>,
  );
}

describe('OrderTable states', () => {
  it('renders a loading skeleton', () => {
    expect(renderState(true, false)).toContain('animate-pulse');
  });

  it('renders a retryable error state', () => {
    const markup = renderState(false, true);
    expect(markup).toContain('Có lỗi xảy ra. Vui lòng thử lại.');
    expect(markup).toContain('Thử lại');
  });

  it('renders the empty result state', () => {
    expect(renderState(false, false)).toContain('Chưa có đơn hàng');
  });
});


describe('OrderTable density and accessibility', () => {
  const item: OrderSummary = {
    id: 'order-fixture',
    orderCode: 'LC-FIX-10479',
    customerId: 'customer-fixture',
    customerNameSnapshot: 'Khách lúc đặt',
    customerEmailSnapshot: 'lucthanhtoan@example.test',
    customerSnapshotAvailable: true,
    customerName: 'Khách hiện tại không được ghi đè lúc đặt',
    customerEmail: 'hientai@example.test',
    currentCustomerProfileAvailable: true,
    status: 'SHIPPED',
    paymentMethod: 'ONLINE',
    paymentStatus: 'PARTIALLY_REFUNDED',
    shipmentStatus: 'IN_TRANSIT',
    carrier: 'MANUAL',
    trackingNumber: 'MA-VAN-DON-THU-NGHIEM-DUNG-CHUOI-DAI',
    attention: null,
    attentionReason: null,
    totalAmount: 98765437100,
    createdAt: '2026-12-18T08:29:00Z',
  };

  it('keeps the full status, value and date readable with a named keyboard-reachable scroll region', () => {
    const markup = renderState(false, false, item);
    expect(markup).toContain('role="region" aria-label="Bảng đơn hàng, có thể cuộn ngang" tabindex="0"');
    expect(markup).toContain('Đã hoàn một phần');
    expect(markup).toContain('Đang vận chuyển');
    expect(markup).toContain('98.765.437.100');
    expect(markup).toContain('dateTime="2026-12-18T08:29:00Z"');
    expect(markup).toContain('aria-label="Chi tiết đơn LC-FIX-10479"');
    expect(markup).toContain('href="/orders/order-fixture"');
  });

  it('keeps order-time identity distinct from the current customer link and respects read permission', () => {
    expect(renderState(false, false, item)).not.toContain('href="/customers/customer-fixture"');
    const allowed = renderState(false, false, item, true);
    expect(allowed).toContain('aria-label="Hồ sơ hiện tại"');
    expect(allowed).toContain('href="/customers/customer-fixture"');
    expect(allowed).toContain('Khách lúc đặt');
    expect(allowed).not.toContain('Khách hiện tại không được ghi đè lúc đặt');
  });

  it.each([
    ['CANCELLATION_REQUIRES_VERIFICATION', 'Verify the cancellation outcome before fulfillment', 'Xác minh kết quả hủy trước khi xử lý giao hàng.'],
    ['DELIVERED_AWAITING_COMPLETION', 'Delivered order is awaiting completion', 'Đơn đã giao và đang chờ hoàn tất.'],
  ])('localizes the tooltip for %s without displaying the service reason', (attention, attentionReason, hint) => {
    const markup = renderState(false, false, { ...item, attention, attentionReason });
    expect(markup).toContain(`title="${hint}"`);
    expect(markup).not.toContain(attentionReason);
  });
});
