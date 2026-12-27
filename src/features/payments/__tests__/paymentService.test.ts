import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paymentService } from '../services/paymentService';
import type { PaymentFilterMethod } from '../types/payment.types';

const { getMock, postMock, putMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  putMock: vi.fn(),
}));

vi.mock('@/shared/lib/axios', () => ({
  apiClient: {
    get: getMock,
    post: postMock,
    put: putMock,
  },
}));

describe('paymentService', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
    putMock.mockReset();
    getMock.mockResolvedValue({ items: [], page: 0, size: 20, totalItems: 0, totalPages: 0 });
  });

  it('loads the MoMo integration from the typed admin endpoint', async () => {
    await paymentService.getMomoIntegration();

    expect(getMock).toHaveBeenCalledWith('/admin/payments/integration/momo');
  });

  it('saves a partial MoMo integration payload without altering untouched fields', async () => {
    await paymentService.updateMomoIntegration({
      enabled: true,
      partnerCode: 'partner-code',
      connectTimeoutMs: 15000,
    });

    expect(putMock).toHaveBeenCalledWith('/admin/payments/integration/momo', {
      enabled: true,
      partnerCode: 'partner-code',
      connectTimeoutMs: 15000,
    });
  });

  it('loads the PayPal integration from the typed admin endpoint', async () => {
    await paymentService.getPaypalIntegration();

    expect(getMock).toHaveBeenCalledWith('/admin/payments/integration/paypal');
  });

  it('preserves late payment reconciliation marker in transaction history', async () => {
    getMock.mockResolvedValueOnce([{
      id: 'transaction-1',
      status: 'SUCCESS',
      amount: 100,
      referenceType: 'LATE_SUCCESS_AFTER_CANCEL',
      note: 'Admin refund required',
    }]);

    const transactions = await paymentService.getTransactions('payment-1');

    expect(transactions[0]?.referenceType).toBe('LATE_SUCCESS_AFTER_CANCEL');
    expect(transactions[0]?.note).toBe('Admin refund required');
  });

  it('saves the PayPal integration payload with advanced sandbox settings', async () => {
    await paymentService.updatePaypalIntegration({
      environment: 'sandbox',
      clientSecret: 'new-secret',
      conversionRateVndToUsd: 26000,
    });

    expect(putMock).toHaveBeenCalledWith('/admin/payments/integration/paypal', {
      environment: 'sandbox',
      clientSecret: 'new-secret',
      conversionRateVndToUsd: 26000,
    });
  });
  it('sends EXCHANGE to the exact list API, but does not send provider aliases from stale deep links', async () => {
    await paymentService.getList({ page: 0, size: 20, method: 'EXCHANGE', orderCode: ' LC-123 ', status: 'PARTIALLY_REFUNDED' });
    expect(getMock).toHaveBeenLastCalledWith('/admin/payments', { params: { page: 0, size: 20, method: 'EXCHANGE', orderCode: 'LC-123', status: 'PARTIALLY_REFUNDED' } });
    await paymentService.getList({ page: 0, size: 20, method: 'MOMO' as PaymentFilterMethod });
    expect(getMock).toHaveBeenLastCalledWith('/admin/payments', { params: { page: 0, size: 20 } });
  });

  it('keeps refund pending vs settled distinct and allows only narrow audit fields into client state', async () => {
    getMock.mockResolvedValueOnce([
      { id: 'refund-1', refundCode: 'REF001', amount: '150000', status: 'PENDING', reason: 'private', note: 'private', settlementReference: 'private' },
      { id: 'refund-2', refundCode: 'REF002', amount: '7000', status: 'COMPLETED', refundedAt: '2026-12-18T01:15:00' },
    ]);
    const rows = await paymentService.getRefundAudit('payment-1');
    expect(getMock).toHaveBeenLastCalledWith('/admin/payments/payment-1/refunds', { signal: undefined });
    expect(rows).toEqual([
      { id: 'refund-1', refundCode: 'REF001', amount: 150000, status: 'PENDING', createdAt: null, refundedAt: null },
      { id: 'refund-2', refundCode: 'REF002', amount: 7000, status: 'COMPLETED', createdAt: null, refundedAt: '2026-12-18T01:15:00' },
    ]);
    expect(postMock).not.toHaveBeenCalled();
  });

  it('keeps provider and verification state, but discards raw payloads and identifying webhook fields', async () => {
    const abort = new AbortController();
    getMock.mockResolvedValueOnce([{ id: 'webhook-1', provider: 'MOCK', status: 'IGNORED', signatureValid: false,
      providerTxnId: 'private', errorMessage: 'private', payload: 'private', body: 'private' }]);
    const rows = await paymentService.getWebhookAudit('payment-1', abort.signal);
    expect(getMock).toHaveBeenLastCalledWith('/admin/payments/payment-1/webhook-logs', { signal: abort.signal });
    expect(rows).toEqual([{ id: 'webhook-1', provider: 'MOCK', status: 'IGNORED', signatureValid: false, createdAt: null, processedAt: null }]);
  });

  it('keeps an absent amount unknown and carries transaction provider separately from payment method', async () => {
    getMock.mockResolvedValueOnce({ id: 'payment-1', method: 'ONLINE' });
    expect(await paymentService.getById('payment-1')).toMatchObject({ id: 'payment-1', amount: null, method: 'ONLINE' });
    getMock.mockResolvedValueOnce([{ id: 'transaction-1', transactionCode: 'TX001', type: 'CAPTURE', method: 'ONLINE', provider: 'MOCK' }]);
    expect(await paymentService.getTransactions('payment-1')).toMatchObject([{ type: 'CAPTURE', amount: null, provider: 'MOCK' }]);
  });

});
