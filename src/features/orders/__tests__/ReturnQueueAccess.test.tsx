import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrderReturns } from '../components/OrderReturns';
import type { OrderReturn } from '../services/orderReturnService';

const { get, post, session, confirm } = vi.hoisted(() => ({
  get: vi.fn<(path: string) => Promise<unknown>>(), post: vi.fn(), session: vi.fn(), confirm: vi.fn(),
}));
vi.mock('@/shared/lib/axios', () => ({ apiClient: { get, post } }));
vi.mock('@/features/users/hooks/useStaffPermissions', () => ({ useStaffSessionPermissions: session }));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({ useConfirmDialog: () => ({ confirm }) }));

const request: OrderReturn = {
  id: 'return-1', orderId: 'order-1', status: 'REQUESTED', reason: 'DEFECTIVE', note: 'Fixture hoàn hàng',
  createdAt: '2026-11-24T00:00:00Z', items: [{ orderItemId: 'item-1', quantity: 1 }],
};
const itemSnapshot = [{
  id: 'item-1', sku: 'SKU-FIXTURE', productName: 'Áo mẫu', variantName: 'Indigo', quantity: 4,
  returnPolicySnapshot: 'SEALED_ONLY' as const,
}];
const page = { page: 0, size: 20, totalPages: 1, hasNext: false, hasPrevious: false };
const detailsPath = '/admin/returns/order-1/return-1';
const documentsPath = '/admin/orders/order-1/returns/return-1/documents';

function grant(codes: string[]) {
  session.mockReturnValue({
    isSuccess: true, isPending: false, isError: false, refetch: vi.fn(),
    data: { active: true, permissions: codes.map((code) => ({ code, allowed: true })) },
  });
}

function Queue() {
  const [page, setPage] = useState(0);
  return <OrderReturns orderId="order-1" orderItems={itemSnapshot} page={page} onPageChange={setPage} />;
}

let root: Root;
let host: HTMLDivElement;
let client: QueryClient;

async function showQueue() {
  await act(() => Promise.resolve().then(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Queue /></MemoryRouter>
    </QueryClientProvider>,
  )));
}

function findButton(name: string) {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((button) => button.textContent?.trim() === name);
}

async function click(name: string) {
  await vi.waitFor(() => expect(findButton(name)).toBeTruthy());
  await act(() => Promise.resolve().then(() => findButton(name)?.click()));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  get.mockImplementation((path: string) => {
    if (path === '/admin/returns') return Promise.resolve({ ...page, totalItems: 1, items: [request] });
    if (path === detailsPath) return Promise.resolve({ request, receipt: null, inspection: null, refund: null, exchanges: [] });
    if (path === documentsPath) return Promise.resolve({ ...page, totalItems: 0, items: [] });
    throw new Error(`Unexpected API path: ${path}`);
  });
});
afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  host.remove();
  vi.unstubAllGlobals();
});

describe('Return drawer permissions and historical source', () => {
  it('does not request return data without the effective read permission', async () => {
    grant(['order.read']);
    await showQueue();
    expect(host.textContent).toContain('Bạn không có quyền xem yêu cầu đổi trả.');
    expect(get).not.toHaveBeenCalled();
  });

  it('reads snapshot and documents lazily, without write actions for read-only access', async () => {
    grant(['return.read', 'order.read']);
    await showQueue();
    await vi.waitFor(() => expect(findButton('Xem hồ sơ')).toBeTruthy());
    expect(get).toHaveBeenCalledTimes(1);
    await click('Xem hồ sơ');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Chính sách lúc mua: Chỉ đổi trả khi còn nguyên niêm phong'));
    await vi.waitFor(() => expect(document.body.textContent).toContain('Không có chứng từ trên trang này.'));
    expect(document.body.textContent).toContain('Số lượng yêu cầu: 1');
    expect(findButton('Duyệt đổi trả')).toBeUndefined();
    expect(document.querySelector('[aria-label="Chọn chứng từ PDF"]')).toBeNull();
    expect(get).toHaveBeenCalledWith(detailsPath);
  });

  it.each([true, false])('uses Backend current state to enable writes (open=%s)', async (open) => {
    grant(['return.read', 'return.write']);
    const original = get.getMockImplementation();
    if (!open) get.mockImplementation((path: string) => path === detailsPath
      ? Promise.resolve({ request: { ...request, status: 'COMPLETED' }, receipt: null, inspection: null, refund: null })
      : original!(path));
    await showQueue();
    await click('Xem hồ sơ');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Không có chứng từ trên trang này.'));
    expect(Boolean(findButton('Duyệt đổi trả'))).toBe(open);
    expect(Boolean(document.querySelector('[aria-label="Chọn chứng từ PDF"]'))).toBe(open);
  });
});
