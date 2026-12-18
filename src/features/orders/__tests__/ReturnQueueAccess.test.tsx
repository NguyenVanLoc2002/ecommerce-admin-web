import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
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

function Queue({ workbench = false, filterOrderCode, filterStatus }: {
  workbench?: boolean; filterOrderCode?: string; filterStatus?: OrderReturn['status'];
}) {
  const [page, setPage] = useState(0);
  return workbench ? <OrderReturns filterOrderCode={filterOrderCode} status={filterStatus}
    queueControls={() => <label>Tra mã</label>} page={page} onPageChange={setPage} />
    : <OrderReturns orderId="order-1" orderItems={itemSnapshot} page={page} onPageChange={setPage} />;
}

let root: Root;
let host: HTMLDivElement;
let client: QueryClient;

async function showQueue(workbench?: boolean, filterOrderCode?: string, filterStatus?: OrderReturn['status']) {
  await act(() => Promise.resolve().then(() => root.render(
    <QueryClientProvider client={client}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Queue workbench={workbench} filterOrderCode={filterOrderCode} filterStatus={filterStatus} /></MemoryRouter>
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
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  get.mockImplementation((path: string) => {
    if (path === '/admin/returns') return Promise.resolve({ ...page, totalItems: 1, items: [request] });
    if (path === '/admin/orders/order-1' || path === '/admin/orders/code/W3-RETURN') {
      return Promise.resolve({ id: 'order-1', orderCode: 'W3-RETURN', items: itemSnapshot });
    }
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

  it('uses an inline desktop case and enriches only the selected record with permitted order data', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    grant(['return.read', 'order.read']);
    const other = { ...request, id: 'return-2', orderId: 'order-2' };
    const original = get.getMockImplementation()!;
    get.mockImplementation((path) => path === '/admin/returns'
      ? Promise.resolve({ ...page, totalItems: 2, items: [request, other] })
      : original(path));
    await showQueue(true);
    await vi.waitFor(() => expect(host.querySelector('article')?.textContent).toContain('Áo mẫu'));
    expect(host.querySelector('section[aria-label="Hàng đợi yêu cầu"]')).not.toBeNull();
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    expect(host.querySelector('article')?.textContent).toContain('SKU-FIXTURE');
    expect(host.querySelector('article')?.textContent).toContain('Chính sách hiệu lực hiện tại: API quản trị chưa cung cấp');
    expect(host.querySelector('article')?.textContent).toContain('Mở đơn #W3-RETURN');
    expect(get.mock.calls.filter(([path]) => path.startsWith('/admin/orders/') && !path.endsWith('/documents')))
      .toEqual([['/admin/orders/order-1']]);
  });

  it('resolves an exact authorized order code to the existing UUID + status filter', async () => {
    grant(['return.read', 'order.read']);
    await showQueue(true, 'W3-RETURN', 'REQUESTED');
    await vi.waitFor(() => expect(findButton('Xem hồ sơ')).toBeTruthy());
    expect(get.mock.calls[0][0]).toBe('/admin/orders/code/W3-RETURN');
    expect(get).toHaveBeenCalledWith('/admin/returns', expect.objectContaining({
      params: { orderId: 'order-1', status: 'REQUESTED', page: 0 },
    }));
    await click('Xem hồ sơ');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Áo mẫu'));
    expect(get).not.toHaveBeenCalledWith('/admin/orders/order-1');
  });

  it('does not look up a supplied order code or fall back to an unfiltered list without order.read', async () => {
    grant(['return.read']);
    await showQueue(true, 'W3-RETURN');
    expect(host.textContent).toContain('Cần quyền đọc đơn hàng để tra theo mã đơn');
    expect(get).not.toHaveBeenCalled();
  });

  it('opens the case but does not read its order or display the line UUID without order.read', async () => {
    grant(['return.read']);
    await showQueue(true);
    await click('Xem hồ sơ');
    await vi.waitFor(() => expect(document.querySelector('[aria-modal="true"]')?.textContent)
      .toContain('Dòng sản phẩm 1 · chưa có tên từ đơn gốc'));
    expect(document.querySelector('[aria-modal="true"]')?.textContent).not.toContain('item-1');
    expect(get).not.toHaveBeenCalledWith('/admin/orders/order-1');
    expect(document.querySelector('a[href="/orders/order-1"]')).toBeNull();
  });

  it('shows a stale decision conflict after refetch and does not retry the write', async () => {
    grant(['return.read', 'return.write', 'order.read']);
    confirm.mockResolvedValue(true);
    const original = get.getMockImplementation()!;
    let changed = false;
    get.mockImplementation((path) => path === detailsPath && changed
      ? Promise.resolve({ request: { ...request, status: 'REJECTED' }, receipt: null, inspection: null, refund: null })
      : original(path));
    post.mockImplementation(() => {
      changed = true;
      return Promise.reject(new AppError({
        success: false, code: 'RETURN_DECISION_INVALID', message: 'Invalid return decision', path: detailsPath,
        timestamp: '',
      }));
    });
    await showQueue();
    await click('Xem hồ sơ');
    await vi.waitFor(() => expect(document.querySelector('textarea')).toBeTruthy());
    const input = document.querySelector('textarea')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(input, 'Kiểm tra phiên khác');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const randomUUID = vi.spyOn(crypto, 'randomUUID').mockReturnValue('00000000-0000-0000-0000-000000000001');
    try {
      await click('Duyệt đổi trả');
      await vi.waitFor(() => expect(document.body.textContent).toContain('Trạng thái đã thay đổi'));
      expect(findButton('Duyệt đổi trả')).toBeUndefined();
      expect(post).toHaveBeenCalledTimes(1);
      expect(get.mock.calls.filter(([path]) => path === detailsPath)).toHaveLength(2);
    } finally {
      randomUUID.mockRestore();
    }
  });
});
