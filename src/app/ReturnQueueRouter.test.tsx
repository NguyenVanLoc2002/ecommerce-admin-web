import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/constants/queryKeys';
import { BreadcrumbProvider } from '@/shared/components/layout/BreadcrumbProvider';
import { ConfirmDialogProvider } from '@/shared/components/ui/ConfirmDialog';
import { useAuthStore } from '@/shared/stores/authStore';
import type * as AxiosModule from '@/shared/lib/axios';
import { AppError } from '@/shared/types/api.types';
import type { Role } from '@/shared/types/auth.types';
import { AuthProvider } from './providers/AuthProvider';
import { Router } from './Router';

const { get, post } = vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  return { get: vi.fn(), post: vi.fn() };
});
vi.mock('@/shared/lib/axios', async (importOriginal) => ({
  ...await importOriginal<typeof AxiosModule>(),
  apiClient: { get, post },
}));

const orderId = '00000000-0000-4000-8000-000000000001';
const returnId = '00000000-0000-4000-8000-000000000002';
const detailPath = `/admin/returns/${orderId}/${returnId}`;
const docsPath = `/admin/orders/${orderId}/returns/${returnId}/documents`;
const deepLink = `/orders/returns?orderId=${orderId}&returnId=${returnId}`;
const request = {
  id: returnId, orderId, status: 'REQUESTED', reason: 'DEFECTIVE', note: 'Ghi chú của fixture',
  createdAt: '2026-11-24T00:00:00Z', items: [],
};
const page = { page: 0, size: 20, totalPages: 1, hasNext: false, hasPrevious: false };
const session = (role: Role) => ({ accessToken: 'fixture', user: { id: 'staff-fixture', roles: [role] } });
let host: HTMLDivElement;
let root: Root;
let client: QueryClient;
let allowed: boolean;
let denyList: boolean;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  vi.resetAllMocks();
  useAuthStore.getState().clear();
  useAuthStore.getState().setAuthResolved(false);
  allowed = true;
  denyList = false;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  get.mockImplementation((path: string) => {
    if (path === '/admin/permissions/me') return Promise.resolve({
      active: true, permissions: [{ code: 'return.read', allowed }, { code: 'return.write', allowed: false }],
    });
    if (path === '/admin/returns') {
      if (denyList) return Promise.reject(new AppError({
        success: false, code: 'FORBIDDEN', message: 'Forbidden', path, timestamp: '',
      }));
      return Promise.resolve({ ...page, totalItems: 1, items: [request] });
    }
    if (path === detailPath) return Promise.resolve({ request, receipt: null, inspection: null, refund: null, exchanges: [] });
    if (path === docsPath) return Promise.resolve({ ...page, totalItems: 1, items: [{
      assetId: 'pdf-fixture', filename: 'fixture.pdf', sizeBytes: 1024,
    }] });
    return Promise.resolve({ ...page, totalItems: 0, items: [] });
  });
});

afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  host.remove();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

async function show(path: string, role?: Role) {
  window.history.replaceState(null, '', path);
  if (role) {
    useAuthStore.getState().setSession(session(role));
    useAuthStore.getState().setAuthResolved(true);
  }
  const app = <ConfirmDialogProvider><BreadcrumbProvider><Router /></BreadcrumbProvider></ConfirmDialogProvider>;
  await act(() => Promise.resolve().then(() => root.render(
    <QueryClientProvider client={client}>{role ? app : <AuthProvider>{app}</AuthProvider>}</QueryClientProvider>,
  )));
}

async function waitForText(value: string) {
  await vi.waitFor(() => expect(host.textContent).toContain(value));
}

describe('Wave 3 Return Queue through the production Router', () => {
  it('opens the Queue from Orders using effective STAFF grants', async () => {
    await show('/orders', 'STAFF');
    const link = () => [...host.querySelectorAll('a[href="/orders/returns"]')]
      .find((item) => item.textContent === 'Yêu cầu đổi trả');
    await vi.waitFor(() => expect(link()).toBeTruthy());
    await act(() => Promise.resolve().then(() => (link() as HTMLAnchorElement).click()));
    await waitForText('Hàng đợi yêu cầu');
    expect(window.location.pathname).toBe('/orders/returns');
  });

  it.each(['ADMIN', 'SUPER_ADMIN'] as const)('keeps direct entry for %s', async (role) => {
    await show('/orders/returns', role);
    await waitForText('Hàng đợi yêu cầu');
  });

  it('restores a STAFF session at a deep link and permits reading PDF, not write operations', async () => {
    post.mockResolvedValue(session('STAFF'));
    await show(deepLink);
    await waitForText('Ghi chú của fixture');
    await waitForText('fixture.pdf');
    expect(window.location.pathname + window.location.search).toBe(deepLink);
    expect(post).toHaveBeenCalledWith('/auth/refresh-token', undefined, { withCredentials: true });
    expect(get.mock.calls.find(([path]) => path === '/admin/returns')?.[1]).toMatchObject({ params: { orderId } });
    expect(host.textContent).toContain('Tải PDF');
    expect(host.textContent).not.toMatch(/Duyệt đổi trả|Thay thế|Thu hồi/);
    expect(host.querySelector('input[type="file"]')).toBeNull();
    expect(get).not.toHaveBeenCalledWith(`/admin/orders/${orderId}`);
  });

  it('routes STAFF without return.read to 403 without fetching any return data', async () => {
    allowed = false;
    await show(deepLink, 'STAFF');
    await vi.waitFor(() => expect(window.location.pathname).toBe('/403'));
    expect(get.mock.calls.some(([path]) => path === '/admin/returns' || path === detailPath || path === docsPath)).toBe(false);
  });

  it('removes previously visible data and rechecks effective grants after API 403', async () => {
    await show(deepLink, 'STAFF');
    await waitForText('Ghi chú của fixture');
    await waitForText('fixture.pdf');
    allowed = false;
    denyList = true;
    await act(async () => {
      await client.invalidateQueries({ queryKey: queryKeys.orders.returnLists() });
    });
    await vi.waitFor(() => expect(window.location.pathname).toBe('/403'));
    expect(host.textContent).not.toMatch(/Ghi chú của fixture|fixture\.pdf/);
    await vi.waitFor(() => {
      expect(client.getQueriesData({ queryKey: queryKeys.orders.returnLists() })).toEqual([]);
      expect(client.getQueryData(queryKeys.orders.returnDetail(returnId))).toBeUndefined();
      expect(client.getQueriesData({ queryKey: ['return-documents'] })).toEqual([]);
    });
    expect(get.mock.calls.filter(([path]) => path === '/admin/permissions/me').length).toBeGreaterThan(1);
  });

  it('does not change the Tax route or Inventory access', async () => {
    await show('/inventory/stock', 'STAFF');
    await vi.waitFor(() => expect(host.querySelector('main')).not.toBeNull());
    expect(window.location.pathname).toBe('/inventory/stock');
    await act(() => Promise.resolve().then(() => {
      window.history.pushState(null, '', '/tax-configuration');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }));
    await vi.waitFor(() => expect(window.location.pathname).toBe('/403'));
  });
});
