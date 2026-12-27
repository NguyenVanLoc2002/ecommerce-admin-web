import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PaymentTransaction } from '../types/payment.types';
import { TransactionHistoryTable } from './TransactionHistoryTable';

const transaction: PaymentTransaction = {
  id: 'transaction-1',
  paymentId: 'payment-1',
  type: 'PAYMENT',
  amount: 100000,
  status: 'SUCCESS',
  gatewayRef: null,
  note: null,
  referenceType: 'CAPTURE',
  createdAt: '2026-11-22T10:00:00',
};

describe('TransactionHistoryTable', () => {
  it('shows manual refund attention for money received after cancellation', () => {
    const html = renderToStaticMarkup(<TransactionHistoryTable
      transactions={[{ ...transaction, referenceType: 'LATE_SUCCESS_AFTER_CANCEL' }]}
      isLoading={false}
      isError={false}
      onRetry={() => undefined}
    />);

    expect(html).toContain('Cần xử lý hoàn tiền');
    expect(html).toContain('Đối chiếu giao dịch trước khi xử lý hoàn tiền.');
  });

  it('does not show refund attention for a normal payment', () => {
    const html = renderToStaticMarkup(<TransactionHistoryTable
      transactions={[transaction]}
      isLoading={false}
      isError={false}
      onRetry={() => undefined}
    />);

    expect(html).toContain('Thanh toán');
    expect(html).not.toContain('Cần xử lý hoàn tiền');
  });

  it.each([
    ['INITIATED', 'Đã khởi tạo'],
    ['REFUNDED', 'Đã hoàn tiền'],
    ['SUCCESS', 'Thành công'],
    ['PROCESSING', 'Đang xử lý'],
  ])('localizes %s and ONLINE; keeps raw references and provider data intact', (status, label) => {
    const transaction = {
      id: 'transaction-1', paymentId: 'payment-1', type: 'ONLINE', amount: 125000, status,
      provider: 'PROVIDER_REF', gatewayRef: 'TXN-ONLiNE_309', note: null, referenceType: null,
      createdAt: '2026-12-19T00:00:00Z',
    };
    const markup = renderToStaticMarkup(<TransactionHistoryTable transactions={[
      transaction,
      { ...transaction, id: 'transaction-2', type: 'TX_SPECIAL_900' },
    ]} isLoading={false} isError={false} onRetry={vi.fn()} />);

    expect(markup).toContain(label);
    expect(markup).toContain('Trực tuyến');
    expect(markup).toContain('TXN-ONLiNE_309');
    expect(markup).toContain('TX_SPECIAL_900');
    expect(markup).toContain('PROVIDER_REF');
    expect(markup).not.toMatch(/>(Online|Initiated|Refunded|Success|Processing)</);
    expect(transaction.status).toBe(status);
  });
});
