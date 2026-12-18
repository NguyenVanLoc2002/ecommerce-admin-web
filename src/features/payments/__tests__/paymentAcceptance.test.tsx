import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PaymentDetail } from '../components/PaymentDetail';
import { canCollectCod, paymentMethodLabel, paymentStatusLabel } from '../utils/paymentPresentation';
import type { Payment } from '../types/payment.types';

const payment: Payment = {
  id: 'payment-1', orderId: 'order-1', orderCode: 'LC-1', paymentCode: 'PAY-1',
  customer: { id: '', fullName: '', email: '', phone: '' }, method: 'COD',
  status: 'PENDING', amount: 2000, paidAt: null, transactionId: null,
  failureReason: null, createdAt: '2026-12-18T01:15:00', updatedAt: '2026-12-18T01:15:00',
};

function renderDetail(record: Payment, overrides: { canCollect?: boolean; canLinkOrder?: boolean } = {}) {
  return renderToStaticMarkup(<StaticRouter location="/payments/payment-1"><PaymentDetail payment={record} transactions={[]}
    transactionsError={false} transactionsLoading={false} onRetryTransactions={vi.fn()}
    canCollect={false} canLinkOrder={false} isMarkingPaid={false} onMarkPaid={vi.fn()} {...overrides} /></StaticRouter>);
}

describe('Wave 3 payment contract', () => {
  it('requires a pending, identified COD payment and source amount before collecting', () => {
    expect(canCollectCod(payment)).toBe(true);
    expect(canCollectCod({ ...payment, method: 'ONLINE' })).toBe(false);
    expect(canCollectCod({ ...payment, status: 'PARTIALLY_REFUNDED' })).toBe(false);
    expect(canCollectCod({ ...payment, amount: null })).toBe(false);
    expect(canCollectCod({ ...payment, orderId: '' })).toBe(false);
  });

  it('hides write action and cross-feature navigation unless separately authorized', () => {
    const hidden = renderDetail(payment);
    expect(hidden).not.toContain('Ghi nhận đã thu');
    expect(hidden).not.toContain('href="/orders/order-1"');
    expect(hidden).toContain('COD còn phải thu');
    const visible = renderDetail(payment, { canCollect: true, canLinkOrder: true });
    expect(visible).toContain('Ghi nhận đã thu');
    expect(visible).toContain('href="/orders/order-1"');
  });

  it('does not imply COD reconciliation or categorize a provider as a method', () => {
    const html = renderDetail({ ...payment, status: 'PAID', paidAt: '2026-12-18T01:15:00' }, { canCollect: true });
    expect(html).toContain('Chưa có dữ liệu đối soát');
    expect(html).not.toContain('Chưa có chứng cứ đã thu');
    expect(html).not.toContain('Ghi nhận đã thu');
    expect(paymentMethodLabel('EXCHANGE')).toBe('Đổi hàng');
    expect(paymentMethodLabel('MOCK')).toBe('Không xác định');
    expect(paymentStatusLabel('PARTIALLY_REFUNDED')).toBe('Hoàn một phần');
  });
});
