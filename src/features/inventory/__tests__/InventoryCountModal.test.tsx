// @vitest-environment jsdom

import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/shared/stores/authStore';
import { AppError } from '@/shared/types/api.types';
import { InventoryCountModal } from '../components/InventoryCountModal';
import { InventoryExportModal } from '../components/InventoryExportModal';
import type { InventoryCountJob } from '../types/inventoryExcel.types';

const service = vi.hoisted(() => ({
  uploadCount: vi.fn(),
  getCountJob: vi.fn(),
  getCountRows: vi.fn(),
  commitCount: vi.fn(),
  downloadCountResult: vi.fn(),
  exportWorkbook: vi.fn(),
}));

vi.mock('../services/inventoryExcelService', () => ({ inventoryExcelService: service }));

const actor = 'admin@example.test';
const batchId = 'a0000000-0000-4000-8000-000000000001';
const ready: InventoryCountJob = {
  batchId,
  previewToken: 'a0000000-0000-4000-8000-000000000002',
  status: 'READY',
  summary: {
    rows: 1, increases: 1, decreases: 0, unchanged: 0, errors: 0,
    beforeOnHand: 5, afterOnHand: 12, reserved: 2, beforeAvailable: 3, afterAvailable: 10,
  },
};
const row = {
  source: { row: 2, warehouseCode: 'HN', sku: 'SKU-01', countedOnHand: 12 },
  before: { onHand: 5, reserved: 2, available: 3 },
  after: { onHand: 12, reserved: 2, available: 10 },
  delta: 7,
  errors: [],
};
const asPage = (item: typeof row) => ({
  items: [item], totalPages: 1, totalItems: 1, page: 0, size: 50, hasNext: false, hasPrevious: false,
});
const close = vi.fn();
const refreshAccess = vi.fn();
const openExport = vi.fn();
let host: HTMLDivElement;
let root: Root;
let client: QueryClient;

function CountHarness({ initial }: { initial: string | null }) {
  const [id, setId] = useState(initial);
  return (
    <InventoryCountModal
      actor={actor}
      allowed
      batchId={id}
      onBatchChange={setId}
      onClose={close}
      onRefreshAccess={refreshAccess}
      onOpenExport={openExport}
    />
  );
}

async function render(child: JSX.Element) {
  await act(() => Promise.resolve().then(() => root.render(<QueryClientProvider client={client}>{child}</QueryClientProvider>)));
}

function dialog() {
  return document.body.querySelector<HTMLElement>('[role="dialog"]')!;
}

function step(index: number) {
  expect(dialog().querySelector('[aria-current="step"]')).toBe(
    dialog().querySelectorAll('ol li')[index - 1],
  );
}

function button(name: string) {
  return [...dialog().querySelectorAll('button')].find((el) => el.textContent?.trim() === name);
}

async function click(name: string) {
  await vi.waitFor(() => expect(button(name)?.disabled).toBe(false));
  await act(() => Promise.resolve().then(() => button(name)!.click()));
}

async function pickFile(name: string, contents = 'xlsx fixture') {
  const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [new File([contents], name, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })],
  });
  await act(() => Promise.resolve().then(() => { input.dispatchEvent(new Event('change', { bubbles: true })); }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  notifyManager.setNotifyFunction((notify) => act(notify));
  useAuthStore.setState({ user: { email: actor, roles: ['ADMIN'] }, role: 'ADMIN' });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  refreshAccess.mockResolvedValue(undefined);
  service.uploadCount.mockResolvedValue(ready);
  service.getCountJob.mockResolvedValue(ready);
  service.getCountRows.mockResolvedValue(asPage(row));
  service.commitCount.mockResolvedValue({ ...ready, status: 'COMMITTED' });
});

afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  host.remove();
  useAuthStore.getState().clear();
  notifyManager.setNotifyFunction((notify) => notify());
  vi.unstubAllGlobals();
});

describe('Wave 2 XLSX count wizard', () => {
  it('requires preparation, file preview and explicit confirmation before applying', async () => {
    await render(<CountHarness initial={null} />);
    step(1);
    expect(dialog().textContent).toContain('counted_on_hand');
    expect(service.uploadCount).not.toHaveBeenCalled();
    await click('Tiếp tục tải tệp');
    step(2);
    await pickFile('wrong.csv');
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain('tối đa 10 MiB');
    expect(button('Tải tệp và xem trước')?.disabled).toBe(true);
    await pickFile('inventory.xlsx');
    await click('Tải tệp và xem trước');
    await vi.waitFor(() => step(3));
    expect(service.uploadCount).toHaveBeenCalledTimes(1);
    expect(service.commitCount).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(dialog().textContent).toContain('SKU-01'));
    expect(button('Xác nhận kiểm kê')).toBeUndefined();
    await click('Xem lại lô kiểm kê');
    step(4);
    expect(service.commitCount).not.toHaveBeenCalled();
    expect(dialog().textContent).toContain('Xác nhận áp dụng toàn bộ lô?');
    await click('Xác nhận kiểm kê');
    await vi.waitFor(() => expect(dialog().textContent).toContain('Đã áp dụng kiểm kê'));
    expect(service.commitCount).toHaveBeenCalledExactlyOnceWith(ready, expect.anything());
    await vi.waitFor(() => expect(dialog().querySelector('tbody')?.textContent).toContain('Đã áp dụng'));
    expect(button('Tải tệp kết quả')).toBeDefined();
  });

  it('labels unchanged rows separately from valid and applied rows', async () => {
    service.getCountRows.mockResolvedValue({
      ...asPage(row), items: [row, { ...row, source: { ...row.source, row: 3 }, delta: 0 }],
    });
    await render(<CountHarness initial={batchId} />);
    const visibleStatuses = () => Array.from(dialog().querySelectorAll('tbody td:nth-child(2)'),
      (cell) => cell.textContent?.trim());
    await vi.waitFor(() => expect(visibleStatuses()).toEqual(['Hợp lệ', 'Không đổi']));
    await click('Xem lại lô kiểm kê');
    await click('Xác nhận kiểm kê');
    await vi.waitFor(() => expect(visibleStatuses()).toEqual(['Đã áp dụng', 'Không đổi']));
  });

  it('never offers commit for invalid workbook rows and retains their outcome', async () => {
    service.getCountJob.mockResolvedValue({
      ...ready, status: 'INVALID', summary: { ...ready.summary, errors: 1, increases: 0 },
    });
    service.getCountRows.mockResolvedValue({
      ...asPage(row), items: [{ ...row, errors: [{ column: 'stock_version', code: 'STALE_STOCK' }] }],
    });
    await render(<CountHarness initial={batchId} />);
    await vi.waitFor(() => expect(dialog().textContent).toContain('Phiên bản tồn kho · Phiên bản tồn đã thay đổi'));
    expect(dialog().querySelector('[title="stock_version"]')?.textContent).toBe('Phiên bản tồn kho');
    expect(dialog().querySelector('tbody tr td:nth-child(2)')?.textContent?.trim()).toBe('Lỗi');
    step(3);
    expect(dialog().textContent).toContain('Chưa ghi tồn');
    expect(button('Xem lại lô kiểm kê')).toBeUndefined();
    expect(button('Xác nhận kiểm kê')).toBeUndefined();
    expect(service.commitCount).not.toHaveBeenCalled();
    expect(button('Tải báo cáo lỗi')).toBeDefined();
  });

  it('reconciles a lost confirmation response and shows atomic conflict without retrying', async () => {
    const conflict = { ...ready, status: 'CONFLICT' } as const;
    service.commitCount.mockImplementation(() => {
      service.getCountJob.mockResolvedValue(conflict);
      return Promise.reject(new Error('lost response'));
    });
    await render(<CountHarness initial={batchId} />);
    await click('Xem lại lô kiểm kê');
    await click('Xác nhận kiểm kê');
    await vi.waitFor(() => expect(dialog().textContent).toContain('Không có dòng nào được ghi'));
    step(4);
    expect(service.commitCount).toHaveBeenCalledExactlyOnceWith(ready, expect.anything());
    expect(button('Xác nhận kiểm kê')).toBeUndefined();
    expect(button('Tải báo cáo lỗi')).toBeDefined();
  });

  it('requires a new review after a stale preview token', async () => {
    const updated = { ...ready, previewToken: 'new-token' };
    service.commitCount.mockImplementationOnce(() => {
      service.getCountJob.mockResolvedValue(updated);
      return Promise.reject(new Error('preview changed'));
    });
    await render(<CountHarness initial={batchId} />);
    await click('Xem lại lô kiểm kê');
    await click('Xác nhận kiểm kê');
    await vi.waitFor(() => expect(dialog().textContent).toContain('Bản xem trước đã thay đổi'));
    step(3);
    expect(button('Xác nhận kiểm kê')).toBeUndefined();
    expect(service.commitCount).toHaveBeenCalledTimes(1);
    await click('Xem lại lô kiểm kê');
    await click('Xác nhận kiểm kê');
    expect(service.commitCount).toHaveBeenLastCalledWith(updated, expect.anything());
  });

  it('closes the confirmation action when global count permission is rejected', async () => {
    service.commitCount.mockRejectedValue(new AppError({
      success: false, code: 'FORBIDDEN', message: 'Forbidden',
      path: '/api/v1/admin/inventories/count-imports', timestamp: '2026-01-01T00:00:00Z',
    }));
    await render(<CountHarness initial={batchId} />);
    await click('Xem lại lô kiểm kê');
    await click('Xác nhận kiểm kê');
    await vi.waitFor(() => expect(dialog().textContent).toContain('Bạn cần quyền ghi tồn kho'));
    expect(button('Xác nhận kiểm kê')).toBeUndefined();
    expect(refreshAccess).toHaveBeenCalledOnce();
  });

  it('uses server export modes rather than exporting the rows from the current page', async () => {
    service.exportWorkbook.mockRejectedValue(new Error('test download unavailable'));
    const filter = { warehouseId: 'warehouse-hn', keyword: 'SKU' };
    await render(
      <InventoryExportModal filter={filter} selectedIds={['id-from-first', 'id-from-next']}
        onClose={close} onForbidden={refreshAccess} />,
    );
    await click('Xuất XLSX');
    expect(service.exportWorkbook).toHaveBeenLastCalledWith({
      mode: 'SELECTED', inventoryIds: ['id-from-first', 'id-from-next'],
    }, expect.anything());
    for (const [index, expected] of [[1, { mode: 'FILTERED', filter }], [0, { mode: 'ALL' }]] as const) {
      await vi.waitFor(() => expect(dialog().querySelector('fieldset')?.disabled).toBe(false));
      await act(() => Promise.resolve().then(() =>
        dialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')[index].click(),
      ));
      await click('Xuất XLSX');
      expect(service.exportWorkbook).toHaveBeenLastCalledWith(expected, expect.anything());
    }
    await click('Tải tệp mẫu');
    expect(service.exportWorkbook).toHaveBeenLastCalledWith({ mode: 'TEMPLATE' }, expect.anything());
  });
});
