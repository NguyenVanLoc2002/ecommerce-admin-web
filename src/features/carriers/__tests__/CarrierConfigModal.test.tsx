import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CarrierConfigModal } from '../components/CarrierConfigModal';
import type { Carrier } from '../types/carrier.types';

const carrier: Carrier = {
  id: 'carrier-1',
  code: 'GHN_MAIN',
  name: 'Giao Hang Nhanh',
  providerType: 'GHN',
  status: 'ACTIVE',
  logoUrl: null,
  description: null,
  configEnabled: true,
  baseUrl: 'https://api.ghn.vn',
  hasApiKey: true,
  hasSecretKey: true,
  hasWebhookSecret: false,
  connectionStatus: null,
  lastHealthCheckAt: null,
  lastHealthCheckError: null,
  createdAt: '2026-11-09T00:00:00Z',
  updatedAt: '2026-11-09T00:00:00Z',
};

describe('CarrierConfigModal', () => {
  it('shows supported settings without exposing a raw legacy configuration field', () => {
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ConfirmDialogProvider>
          <CarrierConfigModal
            open
            inline
            carrier={carrier}
            isSubmitting={false}
            onClose={vi.fn()}
            onSubmit={vi.fn()}
          />
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    );

    expect(markup).toContain('Raw legacy configuration is no longer shown or editable.');
    expect(markup).toContain('Khóa API');
    expect(markup).not.toContain('Config JSON');
    expect(markup).not.toContain('configJson');
    expect(markup).toContain('Giữ nguyên');
    expect(markup).toContain('Thay thế');
    expect(markup).not.toContain('value="clear"');
  });
});
