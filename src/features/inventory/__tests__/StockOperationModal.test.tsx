import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/shared/types/api.types';
import { StockOperationModal } from '../components/StockOperationModal';
import type { AdjustStockRequest, InventoryStock } from '../types/inventory.types';

const { getStockDetail, confirm } = vi.hoisted(() => ({ getStockDetail: vi.fn(), confirm: vi.fn() }));
vi.mock('../services/inventoryService', () => ({ inventoryService: { getStockDetail } }));
vi.mock('@/shared/hooks/useConfirmDialog', () => ({ useConfirmDialog: () => ({ confirm }) }));

const stock: InventoryStock = {
  id: 'stock-id', productId: 'product-id', productName: 'Áo Indigo',
  variantId: 'variant-id', variantName: 'M', sku: 'INDIGO-M',
  warehouseId: 'warehouse-id', warehouseName: 'Hà Nội', onHand: 50, reserved: 30,
  available: 20, version: 11, updatedAt: '',
};
let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
const onSubmit = vi.fn<(input: AdjustStockRequest & { expectedVersion: number }) => Promise<void>>();
const onClose = vi.fn();

async function click(text: string) {
  const button = Array.from(document.querySelectorAll('button')).find((node) => node.textContent?.trim() === text);
  if (!button) throw new Error(`Button not found: ${text}`);
  await act(() => Promise.resolve().then(() => button.click()));
}

async function type(id: string, value: string) {
  const element = document.getElementById(id);
  if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) {
    throw new Error(`Field not found: ${id}`);
  }
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  await act(() => Promise.resolve().then(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }));
}

beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('crypto', { subtle: { digest: () => Promise.resolve(new Uint8Array(32).buffer) } });
  localStorage.clear();
  getStockDetail.mockResolvedValue(stock);
  onSubmit.mockResolvedValue(undefined);
  notifyManager.setNotifyFunction((notify) => { act(notify); });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(() => Promise.resolve().then(() => {
    root.render(
      <QueryClientProvider client={client}>
        <StockOperationModal mode="adjust" actor="fixture" context={stock} warehouses={[]} onClose={onClose} onSubmit={onSubmit} />
      </QueryClientProvider>,
    );
  }));
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('Đang tải số tồn hiện tại'));
});

afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  container.remove();
  notifyManager.setNotifyFunction((notify) => notify());
  vi.unstubAllGlobals();
});

describe('stock adjustment confirmation', () => {
  it('shows unknown projections as dashes until both warehouse and SKU are selected', async () => {
    getStockDetail.mockClear();
    await act(() => Promise.resolve().then(() => {
      root.render(
        <QueryClientProvider client={client}>
          <StockOperationModal key="no-context" mode="adjust" actor="fixture" warehouses={[]} onClose={onClose} onSubmit={onSubmit} />
        </QueryClientProvider>,
      );
    }));
    const table = document.querySelector('table');
    expect(table?.textContent).toContain('Tồn thực tế———');
    expect(table?.textContent).toContain('Đang giữ———');
    expect(table?.textContent).toContain('Khả dụng———');
    expect(getStockDetail).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('displays the projected balances, reviews first, and sends the version read from the server', async () => {
    await type('quantity', '-6');
    await type('note', 'kiểm kê');
    expect(document.querySelector('table')?.textContent).toContain('Tồn thực tế50-644');
    await click('Xem lại thao tác');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Xác nhận cập nhật'));
    expect(onSubmit).not.toHaveBeenCalled();
    await click('Xác nhận cập nhật');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      warehouseId: stock.warehouseId, variantId: stock.variantId, quantity: -6,
      movementType: 'ADJUST', expectedVersion: 11, note: 'kiểm kê',
    });
  });

  it('rejects a projected balance below reserved stock without a write', async () => {
    await type('quantity', '-21');
    await type('note', 'kiểm kê');
    await click('Xem lại thao tác');
    await vi.waitFor(() => expect(document.body.textContent).toContain('phải đủ cho số lượng đang giữ'));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('returns to review with a fresh server version after a conflict', async () => {
    onSubmit.mockRejectedValueOnce(new AppError({
      success: false, code: 'CONCURRENT_MODIFICATION', path: '', timestamp: '', message: 'stale',
    }));
    await type('quantity', '-6');
    await type('note', 'kiểm kê');
    await click('Xem lại thao tác');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Xác nhận cập nhật'));
    getStockDetail.mockResolvedValue({ ...stock, version: 12 });
    await click('Xác nhận cập nhật');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Tồn kho đã thay đổi'));
    await click('Xem lại thao tác');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Xác nhận cập nhật'));
    await click('Xác nhận cập nhật');
    expect(onSubmit.mock.calls.map(([input]) => input.expectedVersion)).toEqual([11, 12]);
  });
});
