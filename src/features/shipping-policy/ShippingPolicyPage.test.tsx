import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ShippingPolicyPage } from './ShippingPolicyPage';
import { shippingPolicyService } from './shippingPolicyService';

vi.mock('@/shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./shippingPolicyService', () => ({
  shippingPolicyService: { capabilities: vi.fn(), history: vi.fn(), edit: vi.fn() },
}));

function actUi(action: () => void) {
  return act(() => {
    action();
    return Promise.resolve();
  });
}

it('keeps a local draft tied to its original revision after reconnect', async () => {
  const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const key = ['shipping-policy'];
  const detail = [...key, 'detail', 3];
  const original = {
    version: 3,
    revision: 1,
    title: 'Giao hàng',
    status: 'DRAFT',
    content: 'Ban đầu',
    effectiveFrom: '2026-10-01T12:00:00Z',
  };
  cache.setQueryData([...key, 'capabilities'], { canRead: true, canEdit: true, canPublish: false, publicationEnabled: false });
  cache.setQueryData([...key, 'list', 0], { items: [original], hasNext: false });
  cache.setQueryData([...key, 'history', 3, 0], { items: [], hasNext: false });
  cache.setQueryData(detail, original);
  const host = document.createElement('div');
  const root = createRoot(host);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  try {
    await actUi(() =>
      root.render(
        <QueryClientProvider client={cache}>
          <ShippingPolicyPage />
        </QueryClientProvider>,
      ),
    );
    await actUi(() => host.querySelector<HTMLButtonElement>('button[aria-pressed]')!.click());
    const field = () => host.querySelector('textarea')!;
    await actUi(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(
        field(),
        'Nháp A',
      );
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(field().value).toBe('Nháp A');
    await act(async () => {
      cache.setQueryData(detail, { ...original, revision: 2, content: 'Đã lưu B' });
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(field().value).toBe('Nháp A');
    expect(field().readOnly).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
    await actUi(() => {
      field().form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(shippingPolicyService.edit).not.toHaveBeenCalled();
    await actUi(() => host.querySelector<HTMLButtonElement>('[role=alert] button')!.click());
    expect(field().value).toBe('Đã lưu B');
    expect(field().readOnly).toBe(false);
  } finally {
    await actUi(() => root.unmount());
    cache.clear();
    vi.unstubAllGlobals();
  }
});
