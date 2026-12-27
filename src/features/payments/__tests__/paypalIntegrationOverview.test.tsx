import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PaypalIntegrationCard } from '../components/PaypalIntegrationCard';

vi.mock('../hooks/usePaypalPaymentIntegration', () => ({
  usePaypalPaymentIntegration: () => ({
    isSuccess: true,
    data: {
      provider: 'PAYPAL', managedInDatabase: true, enabled: false, environment: 'SANDBOX',
      hasClientId: true, hasClientSecret: true, baseUrl: 'https://paypal-api.example.test',
      returnUrl: 'https://callback.example.test/return', cancelUrl: 'https://callback.example.test/cancel',
      webhookId: 'synthetic-webhook-identifier', currency: 'USD', brandName: null, locale: 'vi-VN',
      userAction: 'PAY_NOW', paymentMethodPreference: 'IMMEDIATE_PAYMENT_REQUIRED',
      shippingPreference: 'NO_SHIPPING', conversionRateVndToUsd: 25000, conversionRateSource: 'DB',
      connectTimeoutMs: 30000, readTimeoutMs: 30000,
    },
  }),
}));
vi.mock('../hooks/useUpdatePaypalPaymentIntegration', () => ({
  useUpdatePaypalPaymentIntegration: () => ({ isPending: false }),
}));
vi.mock('@/features/users/hooks/useStaffPermissions', () => ({
  useStaffSessionPermissions: () => ({ isSuccess: true, data: { active: true, permissions: [
    { code: 'payment.read', allowed: true },
  ] } }),
}));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({
  useConfirmDialog: () => ({ confirm: vi.fn() }),
}));

describe('PayPal configuration overview', () => {
  it('shows user action without exposing callback URLs or the webhook ID', () => {
    const markup = renderToStaticMarkup(<PaypalIntegrationCard />);
    expect(markup).toContain('Thao tác người dùng');
    expect(markup).toContain('PAY_NOW');
    expect(markup).not.toContain('https://callback.example.test');
    expect(markup).not.toContain('synthetic-webhook-identifier');
  });
});
