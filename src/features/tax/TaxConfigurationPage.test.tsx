import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { TaxConfigurationPage } from './TaxConfigurationPage';

const { list, get, create, configure, assign, assignment, getProducts, session, refetch } = vi.hoisted(() => ({
  list: vi.fn(), get: vi.fn(), create: vi.fn(), configure: vi.fn(),
  assign: vi.fn(), assignment: vi.fn(), getProducts: vi.fn(), session: vi.fn(), refetch: vi.fn(),
}));
vi.mock('@/shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('@/features/users/hooks/useStaffPermissions', () => ({ useStaffSessionPermissions: session }));
vi.mock('@/features/products/services/productService', () => ({ productService: { getList: getProducts } }));
vi.mock('./taxService', () => ({
  taxService: {
    list, get, create, configure, assign, assignment,
    update: vi.fn(), audit: vi.fn().mockResolvedValue([]), estimate: vi.fn(),
  },
}));

const actor = { id: 'admin-1', roles: ['ADMIN'] };
const read = { code: 'order.tax.read', allowed: true };
const write = { code: 'order.tax.write', allowed: true };
const reader = { active: true, permissions: [read] };
const writer = { active: true, permissions: [read, write] };
const category = { code: 'FIXTURE', name: 'Thuế mẫu', treatment: 'TAXABLE', active: true, revision: 1 };
let root: Root;
let host: HTMLDivElement;
let client: QueryClient;

function granted(data: typeof reader) {
  session.mockReturnValue({ isSuccess: true, data, refetch });
}

async function renderPage() {
  await act(() => Promise.resolve().then(() => root.render(
    <QueryClientProvider client={client}><TaxConfigurationPage /></QueryClientProvider>,
  )));
}

function button(label: string) {
  return [...host.querySelectorAll('button')].find(node => node.textContent?.trim() === label);
}

async function click(label: string) {
  await vi.waitFor(() => expect(button(label)).toBeDefined());
  await act(() => Promise.resolve().then(() => button(label)?.click()));
}

async function loadProduct() {
  const input = [...host.querySelectorAll('label')].find(l => l.textContent?.includes('Tìm sản phẩm'))?.querySelector('input');
  expect(input).toBeDefined();
  await act(() => Promise.resolve().then(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'test');
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  }));
  await click('Tìm kiếm');
  await click('Sản phẩm mẫu');
  await vi.waitFor(() => expect(assignment).toHaveBeenCalledWith('product-1'));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  notifyManager.setScheduler(queueMicrotask);
  useAuthStore.setState({ user: actor });
  list.mockResolvedValue([category]);
  get.mockResolvedValue({ category, rates: [{ fraction: 0.08, effectiveFrom: '2026-12-01', effectiveUntil: null, active: true }] });
  getProducts.mockResolvedValue({ items: [{ id: 'product-1', name: 'Sản phẩm mẫu' }], hasNext: false });
  assignment.mockResolvedValue({ categoryCode: category.code });
  create.mockResolvedValue(category);
  refetch.mockResolvedValue({ isSuccess: true, data: writer });
  granted(reader);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  host.remove();
  useAuthStore.getState().clear();
  vi.unstubAllGlobals();
  notifyManager.setScheduler((callback) => setTimeout(callback, 0));
});

describe('Wave 6 VAT configuration permissions', () => {
  it('keeps category, saved rates, audit and product assignment readable without the write grant', async () => {
    await renderPage();
    await click(category.name);
    await vi.waitFor(() => expect(host.textContent).toContain('8%'));
    expect(host.textContent).toContain('Lịch sử nhóm');
    await loadProduct();
    await vi.waitFor(() => expect(host.querySelector('dd.font-medium')?.textContent).toBe(category.name));
    expect(button('Tạo nhóm')).toBeUndefined();
    expect(host.textContent).not.toContain('Sửa nhóm');
    expect(host.textContent).not.toContain('Chỉnh lịch thuế');
    expect(button('Lưu')).toBeUndefined();
  });

  it('exposes all four controls only with an effective write grant', async () => {
    granted(writer);
    await renderPage();
    await click(category.name);
    await vi.waitFor(() => expect(host.textContent).toContain('Chỉnh lịch thuế'));
    await loadProduct();
    await vi.waitFor(() => expect(button('Lưu')).toBeDefined());
    expect(button('Tạo nhóm')).toBeDefined();
    expect(host.textContent).toContain('Sửa nhóm');
  });

  it('rechecks the grant at submit and does not send a write after revocation', async () => {
    granted(writer);
    refetch.mockResolvedValue({ isSuccess: true, data: reader });
    await renderPage();
    await click('Tạo nhóm');
    const form = button('Lưu nhóm thuế')?.form;
    expect(form).toBeTruthy();
    await act(() => Promise.resolve().then(() => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }));
    await vi.waitFor(() => expect(host.textContent).toContain('Thay đổi chưa được gửi.'));
    expect(refetch).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();

    granted(reader);
    await renderPage();
    expect(button('Lưu nhóm thuế')).toBeUndefined();
  });

  it('does not show writes when the permissions lookup fails', async () => {
    session.mockReturnValue({ isSuccess: false, data: writer, refetch });
    await renderPage();
    await click(category.name);
    await vi.waitFor(() => expect(host.textContent).toContain('8%'));
    expect(button('Tạo nhóm')).toBeUndefined();
    expect(host.textContent).not.toContain('Sửa nhóm');
  });

  it.each([
    [new AppError({ success: false, code: 'FORBIDDEN', message: 'Raw payload', path: '', timestamp: '' }), 'Bạn không có quyền xem dữ liệu thuế này.'],
    [{ isAxiosError: true, response: { status: 403 } }, 'Bạn không có quyền xem dữ liệu thuế này.'],
    [{ isAxiosError: true, response: { status: 503 } }, 'Không thể tải dữ liệu thuế.'],
  ])('distinguishes permission denial from failed requests (%#)', async (error, message) => {
    list.mockRejectedValue(error);
    await renderPage();
    await vi.waitFor(() => expect(host.querySelector('[role="alert"]')?.textContent).toContain(message));
  });
});
