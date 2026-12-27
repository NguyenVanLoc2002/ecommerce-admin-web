import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoucherListPage } from '../pages/VoucherListPage';
import { VoucherForm } from '../components/VoucherForm';
import { VoucherTable } from '../components/VoucherTable';
import { VoucherUsageTable } from '../components/VoucherUsageTable';
import type { Voucher, VoucherUsage } from '../types/voucher.types';
import { AppError, type PaginatedResponse, SoftDeleteState } from '@/shared/types/api.types';
import { formatMoney } from '@/shared/utils/formatMoney';

const { get, post, patch, remove } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('@/shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/features/marketing/useMarketingPermission', () => ({
  useMarketingPermission: () => ({ canWrite: true, recheckWrite: () => Promise.resolve(true) }),
}));
vi.mock('@/shared/lib/axios', () => ({ apiClient: { get, post, patch, delete: remove } }));

const voucher: Voucher = {
  writeVersion: '0',
  id: '3e5f4c60-ff6b-4c9c-9446-140f86ceac88', code: 'LOCEN130',
  promotionId: '515dba26-0fa1-4559-89b3-ebe94b882381', promotionName: 'Khuyến mãi 130 nghìn',
  discountType: 'FIXED_AMOUNT', discountValue: 130000, maxDiscountAmount: null,
  minimumOrderAmount: 500000, usageLimit: 10, usageCount: 1, usageLimitPerUser: 1,
  startDate: '2026-12-19T17:10:25', endDate: '2026-12-20T16:59:55', createdAt: '2026-12-19T15:30:00', active: true,
};
const usage: VoucherUsage = {
  id: '48b57c22-9c2a-4cd8-bd92-a299699767e7', voucherId: voucher.id, voucherCode: voucher.code,
  orderId: '4160ff85-192f-4dda-9e26-a2b391199902', customerId: '20190c6b-ac87-42a2-a839-d2839e20b0b6',
  usedAt: '2026-12-19T18:00:00', discountAmount: 100000,
};
const page = <T,>(item: T): PaginatedResponse<T> => ({
  items: [item], totalItems: 1, size: 20, page: 0, totalPages: 1, hasNext: false, hasPrevious: false,
});
const noop = () => undefined;
const allow = () => Promise.resolve(true);
const conflict = () => new AppError({
  success: false, code: 'CONCURRENT_MODIFICATION', message: '', path: '', timestamp: '',
});

describe('Wave 5 Voucher views', () => {
  let element: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let client: QueryClient;

  function render(node: ReactNode) {
    act(() => root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{node}</MemoryRouter>
      </QueryClientProvider>,
    ));
  }

  function getButton(label: string, scope: ParentNode = element) {
    const result = [...scope.querySelectorAll('button')].find((button) => button.textContent?.trim() === label);
    if (!result) throw new Error(`Button not found: ${label}`);
    return result;
  }

  async function openReview() {
    await act(() => Promise.resolve(getButton('Xem lại').click()));
    const dialog = document.querySelector('[role=dialog]');
    if (!dialog) throw new Error('Expected the preview dialog');
    return dialog;
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    element = document.createElement('div');
    document.body.appendChild(element);
    root = createRoot(element);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  afterEach(() => {
    act(() => root.unmount());
    element.remove();
    client.clear();
    vi.useRealTimers();
    vi.resetAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders only the authoritative recorded amount; does not invent order names or unauthorized links', () => {
    const props = {
      data: page(usage), isLoading: false, error: null, onRetry: noop,
      sort: 'createdAt,desc', onSortChange: noop, onPageChange: noop, onPageSizeChange: noop,
    };
    render(<VoucherUsageTable {...props} canOpenOrder={false} canOpenCustomer={false} />);
    expect(element.querySelector('[data-historical-discount]')?.textContent).toBe(formatMoney(100000));
    expect(element.textContent).not.toContain(formatMoney(voucher.discountValue));
    expect(element.textContent).toContain(usage.orderId);
    expect(element.querySelectorAll('a')).toHaveLength(0);
    expect(element.querySelector('[data-historical-discount]')?.closest('td')?.className).toContain('whitespace-nowrap');
    render(<VoucherUsageTable {...props} canOpenOrder canOpenCustomer />);
    expect(element.querySelector(`a[href="/orders/${usage.orderId}"]`)).not.toBeNull();
    expect(element.querySelector(`a[href="/customers/${usage.customerId}"]`)).not.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('sorts the usedAt display column by the Backend VoucherUsage.createdAt property', () => {
    const onSortChange = vi.fn();
    render(<VoucherUsageTable data={page(usage)} isLoading={false} error={null}
      onRetry={noop} sort="createdAt,desc" onSortChange={onSortChange}
      onPageChange={noop} onPageSizeChange={noop} canOpenOrder={false} canOpenCustomer={false} />);
    const timestamp = [...element.querySelectorAll('th')].find((th) => th.textContent?.includes('Thời điểm dùng'));
    expect(timestamp?.getAttribute('aria-sort')).toBe('descending');
    act(() => timestamp?.click());
    expect(onSortChange).toHaveBeenCalledWith('createdAt,asc');
  });

  it('does not display cached usage when the refetch receives a 403', () => {
    render(<VoucherUsageTable data={page(usage)} isLoading={false} error={new AppError({
      success: false, code: 'FORBIDDEN', message: '', path: '', timestamp: '',
    })} onRetry={noop} sort="createdAt,desc" onSortChange={noop} onPageChange={noop} onPageSizeChange={noop} canOpenOrder canOpenCustomer />);
    expect(element.textContent).toContain('không có quyền xem');
    expect(element.querySelector('[data-historical-discount]')).toBeNull();
    expect(element.querySelectorAll('a')).toHaveLength(0);
  });

  it('routes STAFF voucher code to usage and mixed-state unknown records nowhere', () => {
    const props = {
      data: page(voucher), isLoading: false, error: null, onRetry: noop,
      onFiltersChange: noop, onOpenFilters: noop, onReset: noop, canWrite: false,
      recheckWrite: allow, onReconcile: allow,
    };
    render(<VoucherTable {...props} filters={{ page: 0, size: 20 }} />);
    expect(element.querySelector(`a[href="/vouchers/${voucher.id}/usages"]`)).not.toBeNull();
    expect(element.querySelector(`a[href="/vouchers/${voucher.id}"]`)).toBeNull();
    render(<VoucherTable {...props} canWrite filters={{ page: 0, size: 20, deletedState: SoftDeleteState.ALL }} />);
    expect(element.querySelectorAll('a')).toHaveLength(0);
    expect(element.textContent).toContain('Chưa rõ');
  });

  it.each(['next', 'previous', 'empty', 'page-change'] as const)(
    'restores focus after a successful delete and list update (%s)', async (kind) => {
      const other = { ...voucher, id: 'neighbor', code: 'NEXT' };
      const oldRows = kind === 'empty' || kind === 'page-change' ? [voucher]
        : kind === 'previous' ? [other, voucher] : [voucher, other];
      const settledRows = kind === 'empty' ? [] : [other];
      const props = {
        isLoading: false, error: null, onRetry: noop, onFiltersChange: noop,
        onOpenFilters: noop, onReset: noop, canWrite: true, recheckWrite: allow, onReconcile: allow,
      };
      const view = (items: Voucher[], loading = false) => <VoucherTable {...props}
        isLoading={loading} data={{ ...page(voucher), items, totalItems: items.length, totalPages: items.length ? 1 : 0 }}
        filters={{ page: loading ? 1 : 0, size: 20, code: 'LOCEN', deletedState: SoftDeleteState.ACTIVE }} />;

      let finish!: () => void;
      remove.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
      render(view(oldRows));
      const opener = element.querySelector<HTMLButtonElement>('[data-voucher-action="' + voucher.id + '"]')!;
      opener.focus();
      const openDelete = async () => {
        await act(() => Promise.resolve(opener.click()));
        await act(() => Promise.resolve(getButton('Xóa mềm', document.querySelector('[role=menu]')!).click()));
      };
      await openDelete();
      await act(() => Promise.resolve(getButton('Hủy', document.querySelector('[role=dialog]')!).click()));
      expect(document.activeElement).toBe(opener);
      expect(remove).not.toHaveBeenCalled();

      await openDelete();
      await act(() => Promise.resolve(getButton('Xóa mềm', document.querySelector('[role=dialog]')!).click()));
      expect(remove).toHaveBeenCalledExactlyOnceWith('/admin/vouchers/' + voucher.id);
      // The invalidation can retire the row (and its open modal) before the
      // mutation promise returns to the component.
      render(kind === 'page-change' ? view([], true) : view(settledRows));
      await act(() => Promise.resolve(finish()));
      if (kind === 'page-change') render(view(settledRows));
      const target = kind === 'empty' ? getButton('Bộ lọc (1)') : element.querySelector('[data-voucher-action="neighbor"]');
      expect(target).not.toBeNull();
      expect(document.activeElement).toBe(target);
      expect(element.contains(document.activeElement)).toBe(true);
    },
  );

  it.each([10, 20])('recovers the filtered page after deleting its only row (size %i)', async (size) => {
    vi.useFakeTimers();
    const params = { size, code: 'LOCEN', sort: 'code,asc', active: true };
    const first = { ...voucher, id: 'neighbor', code: 'LOCEN001' };
    let resolvePage!: (value: PaginatedResponse<Voucher>) => void;
    const previous = new Promise<PaginatedResponse<Voucher>>((resolve) => { resolvePage = resolve; });
    const last = { ...page(voucher), size, page: 1, totalItems: size + 1, totalPages: 2, hasPrevious: true };
    get.mockResolvedValueOnce(last)
      .mockResolvedValueOnce({ ...last, items: [], totalItems: size, totalPages: 1 })
      .mockReturnValueOnce(previous);
    remove.mockResolvedValueOnce(undefined);
    act(() => root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/vouchers?page=1&size=' + size + '&code=LOCEN&sort=code,asc&active=true']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <VoucherListPage />
        </MemoryRouter>
      </QueryClientProvider>,
    ));
    const flushQuery = () => act(async () => { await vi.advanceTimersByTimeAsync(1); });
    await flushQuery();
    const opener = element.querySelector<HTMLButtonElement>('[data-voucher-action]')!;
    await act(() => Promise.resolve(opener.click()));
    await act(() => Promise.resolve(getButton('Xóa mềm', document.querySelector('[role=menu]')!).click()));
    await act(() => Promise.resolve(getButton('Xóa mềm', document.querySelector('[role=dialog]')!).click()));
    await flushQuery();
    expect(get).toHaveBeenNthCalledWith(3, '/admin/vouchers', {
      params: expect.objectContaining({ ...params, page: 0 }) as unknown,
    });
    expect(document.activeElement).not.toBe(getButton('Bộ lọc (2)'));
    const search = element.querySelector<HTMLInputElement>('input')!;
    if (size === 20) search.focus();
    resolvePage({ ...page(first), size });
    await flushQuery();
    const neighbor = element.querySelector('[data-voucher-action="neighbor"]');
    expect(neighbor).not.toBeNull();
    expect(document.activeElement).toBe(size === 20 ? search : neighbor);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('reviews edit before writing, never requests promotion options, and sends one changed-field PATCH on two clicks', async () => {
    let finish!: (value: Voucher) => void;
    patch.mockImplementation(() => new Promise<Voucher>((resolve) => { finish = resolve; }));
    const recheck = vi.fn(allow);
    const onSuccess = vi.fn();
    render(<VoucherForm voucher={voucher} canWrite canReadPromotion recheckWrite={recheck}
      onSuccess={onSuccess} onCancel={noop} onReconcile={noop} />);
    const toggle = element.querySelector<HTMLButtonElement>('button[role=switch]');
    if (!toggle) throw new Error('Expected voucher active toggle');
    await act(() => Promise.resolve(toggle.click()));
    // A background refresh must not authorize a stale draft with the new version.
    render(<VoucherForm voucher={{ ...voucher, writeVersion: '1' }} canWrite canReadPromotion recheckWrite={recheck}
      onSuccess={onSuccess} onCancel={noop} onReconcile={noop} />);
    const dialog = await openReview();
    expect(patch).not.toHaveBeenCalled();
    const confirm = getButton('Lưu thay đổi', dialog);
    await act(() => { confirm.click(); confirm.click(); return Promise.resolve(); });
    expect(recheck).toHaveBeenCalledTimes(1);
    expect(get).not.toHaveBeenCalled();
    expect(patch).toHaveBeenCalledExactlyOnceWith(`/admin/vouchers/${voucher.id}`, { active: false, writeVersion: '0' });
    await act(() => Promise.resolve(finish({ ...voucher, active: false })));
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(post).not.toHaveBeenCalled();
  });

  it('never falls back to an unconditional PATCH when the server omits the version', async () => {
    render(<VoucherForm voucher={{ ...voucher, writeVersion: undefined }} canWrite canReadPromotion recheckWrite={allow}
      onSuccess={noop} onCancel={noop} onReconcile={noop} />);
    const dialog = await openReview();
    await act(() => Promise.resolve(getButton('Lưu thay đổi', dialog).click()));
    expect(element.textContent).toContain('Thiếu phiên bản');
    expect(getButton('Xem lại').disabled).toBe(true);
    expect(patch).not.toHaveBeenCalled();
  });

  it('blocks replay after a concurrent write until a deliberate reload', async () => {
    patch.mockRejectedValue(conflict());
    const onReconcile = vi.fn();
    render(<VoucherForm voucher={voucher} canWrite canReadPromotion={false} recheckWrite={allow}
      onSuccess={noop} onCancel={noop} onReconcile={onReconcile} />);
    const toggle = element.querySelector<HTMLButtonElement>('button[role=switch]');
    if (!toggle) throw new Error('Expected voucher active toggle');
    await act(() => Promise.resolve(toggle.click()));
    const dialog = await openReview();
    await act(() => Promise.resolve(getButton('Lưu thay đổi', dialog).click()));
    expect(patch).toHaveBeenCalledOnce();
    expect(getButton('Xem lại').disabled).toBe(true);
    expect(element.textContent).toContain('đối chiếu bản ghi mới nhất');
    await act(() => Promise.resolve(getButton('Tải lại bản ghi').click()));
    expect(onReconcile).toHaveBeenCalledOnce();
    expect(patch).toHaveBeenCalledOnce();
  });

  it('does not send writes when the permission is revoked between review and confirm', async () => {
    render(<VoucherForm voucher={voucher} canWrite canReadPromotion recheckWrite={() => Promise.resolve(false)}
      onSuccess={noop} onCancel={noop} onReconcile={noop} />);
    const dialog = await openReview();
    await act(() => Promise.resolve(getButton('Lưu thay đổi', dialog).click()));
    expect(element.textContent).toContain('không còn quyền');
    expect(patch).not.toHaveBeenCalled();
  });
});
