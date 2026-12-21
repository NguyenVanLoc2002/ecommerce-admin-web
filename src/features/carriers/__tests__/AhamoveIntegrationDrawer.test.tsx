import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AhamoveIntegrationDrawer } from '../components/AhamoveIntegrationDrawer';
import type { AhamoveIntegration, Carrier } from '../types/carrier.types';

const integration: AhamoveIntegration = {
  carrierId: 'carrier-1',
  carrierCode: 'AHAMOVE',
  carrierName: 'AhaMove',
  enabled: true,
  baseUrl: 'https://partner-apistg.ahamove.com',
  hasApiKey: true,
  hasSecretKey: true,
  hasWebhookSecret: false,
  phone: '84338710667',
  brandName: 'Locen Studio',
  pickupWarehouseId: 'warehouse-1',
  defaultServiceCode: null,
  defaultPaymentMethod: null,
  connectionStatus: null,
  lastHealthCheckAt: null,
  lastHealthCheckError: null,
  maskedWebhookToken: null,
  quoteReady: false,
  quoteVerified: false,
  missingQuoteFields: ['pickupWarehouse'],
};

vi.mock('../hooks/useAhamoveIntegration', () => ({
  useAhamoveIntegration: () => ({
    data: integration,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('../hooks/useAhamoveWebhookSetup', () => ({
  useAhamoveWebhookSetup: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('../hooks/useUpdateAhamoveIntegration', () => ({
  useUpdateAhamoveIntegration: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock('../hooks/useTestAhamoveConnection', () => ({
  useTestAhamoveConnection: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock('../hooks/useGenerateAhamoveWebhookToken', () => ({
  useGenerateAhamoveWebhookToken: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock('@/shared/hooks/useActiveWarehouseOptions', () => ({
  useActiveWarehouseOptions: () => ({
    data: [{ id: 'warehouse-1', name: 'Main warehouse', code: 'MAIN-01' }],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

const carrier: Carrier = {
  id: 'carrier-1',
  code: 'AHAMOVE',
  name: 'AhaMove',
  providerType: 'AHAMOVE',
  status: 'ACTIVE',
  logoUrl: null,
  description: null,
  configEnabled: true,
  baseUrl: null,
  hasApiKey: true,
  hasSecretKey: true,
  hasWebhookSecret: false,
  connectionStatus: null,
  lastHealthCheckAt: null,
  lastHealthCheckError: null,
  createdAt: '',
  updatedAt: '',
};

describe('AhamoveIntegrationDrawer', () => {
  it('uses the managed warehouse without rendering legacy pickup fallback fields', () => {
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ConfirmDialogProvider>
          <AhamoveIntegrationDrawer open onClose={vi.fn()} carrier={carrier} inline />
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    );

    expect(markup).toContain('Managed pickup warehouse');
    expect(markup).toContain('Main warehouse (MAIN-01)');
    expect(markup).toContain('AhaMove account');
    expect(markup).toContain('Shipment defaults');
    expect(markup).toContain('Default service code');
    expect(markup).toContain(
      'saved pickup warehouse is inactive, unavailable, or missing an address, contact, or verified pin',
    );
    expect(markup).toContain('/warehouses/warehouse-1/edit');
    expect(markup).not.toContain('Legacy pickup migration fallback');
    expect(markup).not.toContain('Pickup address');
    expect(markup).not.toContain('Advanced debug data');
    expect(markup).not.toContain('configJson');
    expect(markup).toContain('Giữ nguyên');
    expect(markup).toContain('Thay thế');
    expect(markup).not.toContain('value="clear"');
  });
});
