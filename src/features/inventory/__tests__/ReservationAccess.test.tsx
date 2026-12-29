// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { useAuthStore } from '@/shared/stores/authStore';
import { ReservationListPage } from '../pages/ReservationListPage';

const { getReservationAccess, getReservations, getStock, getPermissions } = vi.hoisted(() => ({
  getReservationAccess: vi.fn(),
  getReservations: vi.fn(),
  getStock: vi.fn(),
  getPermissions: vi.fn(),
}));

vi.mock('../services/inventoryService', () => ({
  inventoryService: { getReservationAccess, getReservations, getStock },
}));
vi.mock('../services/inventoryExcelService', () => ({
  inventoryExcelService: { getPermissions },
}));
vi.mock('../hooks/useWarehouseOptions', () => ({
  useWarehouseOptions: () => ({
    data: [
      { id: 'allowed-warehouse', name: 'Assigned warehouse' },
      { id: 'outside-warehouse', name: 'Outside warehouse' },
    ],
  }),
}));

const actor = 'staff@example.test';
const page = {
  items: [
    {
      id: 'hold',
      orderCode: 'SCOPED-HOLD',
      warehouseId: 'allowed-warehouse',
      variantId: 'variant',
      variantSku: 'SKU-1',
      quantity: 1,
      status: 'ACTIVE',
      createdAt: '2026-01-01T00:00:00Z',
    },
  ],
  page: 0,
  size: 20,
  totalItems: 1,
  totalPages: 1,
  hasNext: false,
  hasPrevious: false,
};
const forbidden = new AppError({
  success: false,
  code: 'FORBIDDEN',
  message: 'Forbidden',
  path: '/api/v1/admin/inventories/reservations',
  timestamp: '2026-01-01T00:00:00Z',
});

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

async function render() {
  await act(() => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={['/inventory/reservations']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <ReservationListPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return Promise.resolve();
  });
}

function reservationsLink() {
  return container.querySelector('a[href="/inventory/reservations"]');
}

async function waitForText(value: string) {
  await vi.waitFor(() => expect(container.textContent).toContain(value));
}

beforeEach(() => {
  vi.resetAllMocks();
  getPermissions.mockResolvedValue({
    active: true,
    permissions: [{ code: 'inventory.read', allowed: true }, { code: 'product.read', allowed: false }],
  });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  notifyManager.setNotifyFunction((notify) => act(notify));
  useAuthStore.setState({
    accessToken: 'fixture-jwt',
    user: { email: actor, roles: ['STAFF'] },
    role: 'STAFF',
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(async () => {
  await act(() => Promise.resolve().then(() => root.unmount()));
  client.clear();
  container.remove();
  useAuthStore.getState().clear();
  notifyManager.setNotifyFunction((notify) => notify());
  vi.unstubAllGlobals();
});

describe('Inventory Reservations capability', () => {
  it('shows STAFF navigation, rows and only eligible warehouse options', async () => {
    getReservationAccess.mockResolvedValue({ global: false, warehouseIds: ['allowed-warehouse'] });
    getReservations.mockResolvedValue(page);

    await render();
    await waitForText('SCOPED-HOLD');
    expect(reservationsLink()).not.toBeNull();
    expect(container.querySelector('#reservation-warehouse')?.textContent).toContain(
      'Assigned warehouse',
    );
    expect(container.querySelector('#reservation-warehouse')?.textContent).not.toContain(
      'Outside warehouse',
    );
  });


  it('searches by SKU through the server in an eligible warehouse and submits a variant ID', async () => {
    getReservationAccess.mockResolvedValue({ global: false, warehouseIds: ['allowed-warehouse'] });
    getReservations.mockResolvedValue(page);
    getStock.mockResolvedValue({
      ...page,
      items: [
        { variantId: 'variant-authorized', warehouseId: 'allowed-warehouse', sku: 'SKU-SAFE', variantName: 'M', productName: 'Áo' },
        { variantId: 'variant-denied', warehouseId: 'outside-warehouse', sku: 'SKU-OUTSIDE', variantName: 'M', productName: 'Áo' },
      ],
    });
    await render();
    await waitForText('SCOPED-HOLD');

    const open = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Tìm biến thể')!;
    await act(() => Promise.resolve().then(() => open.click()));
    expect(getStock).not.toHaveBeenCalled();
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'SKU');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 325));
    });
    await vi.waitFor(() => expect(getStock).toHaveBeenCalledWith(expect.objectContaining({
      keyword: 'SKU',
      warehouseId: 'allowed-warehouse',
    })));
    await vi.waitFor(() => expect(document.body.textContent).toContain('SKU-SAFE'));
    expect(document.body.textContent).not.toContain('SKU-OUTSIDE');
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('SKU-SAFE'))!;
    await act(() => Promise.resolve().then(() => button.click()));
    await vi.waitFor(() => expect(getReservations).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: 'variant-authorized' }), expect.anything(),
    ));
  });

  it.each([false, true])('uses authorized visible reservation SKUs without inventory access (grant revoked during search=%s)', async (global) => {
    getReservationAccess.mockResolvedValue({ global, warehouseIds: ['allowed-warehouse'] });
    getReservations.mockResolvedValue(page);
    getStock.mockRejectedValue(forbidden);
    if (!global) getPermissions.mockResolvedValue({
      active: true,
      permissions: [{ code: 'inventory.read', allowed: false }, { code: 'product.read', allowed: true }],
    });
    await render();
    await waitForText('SCOPED-HOLD');
    const open = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Tìm biến thể')!;
    await act(() => Promise.resolve().then(() => open.click()));
    const dialog = document.querySelector('[role="dialog"]')!;
    const input = dialog.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'sku');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 325));
    });
    const result = await vi.waitFor(() => {
      const button = [...dialog.querySelectorAll('button')].find((item) => item.textContent === 'SKU-1');
      expect(button).toBeTruthy();
      return button!;
    });
    expect(dialog.textContent).toContain('trang đang xem');
    expect(getStock).toHaveBeenCalledTimes(global ? 1 : 0);
    await act(() => Promise.resolve().then(() => result.click()));
    await vi.waitFor(() => expect(getReservations).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: 'variant' }), expect.anything(),
    ));
  });

  it('links an authorized product from the exact inventory list row only after opening a reservation', async () => {
    useAuthStore.setState({ role: 'ADMIN', user: { email: actor, roles: ['ADMIN'] } });
    getPermissions.mockResolvedValue({
      active: true,
      permissions: [{ code: 'inventory.read', allowed: true }, { code: 'product.read', allowed: true }],
    });
    getReservationAccess.mockResolvedValue({ global: true, warehouseIds: ['allowed-warehouse'] });
    getReservations.mockResolvedValue(page);
    getStock.mockResolvedValue({ ...page, items: [{
      variantId: 'variant', warehouseId: 'allowed-warehouse', productId: 'product', productName: 'Sản phẩm mẫu',
    }] });
    await render();
    await waitForText('SCOPED-HOLD');
    expect(getStock).not.toHaveBeenCalled();
    const hold = container.querySelector<HTMLButtonElement>('[aria-label="Xem lượt giữ hàng hold"]')!;
    await act(() => Promise.resolve().then(() => hold.click()));
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"] a[href="/products/product"]')).not.toBeNull());
    expect(getStock).toHaveBeenCalledTimes(1);
    expect(getStock).toHaveBeenCalledWith({ variantId: 'variant', warehouseId: 'allowed-warehouse', page: 0, size: 1 });
  });

  it('keeps separate immutable holds when one order is served by two warehouses', async () => {
    getReservationAccess.mockResolvedValue({ global: false, warehouseIds: ['allowed-warehouse', 'outside-warehouse'] });
    getReservations.mockResolvedValue({
      ...page,
      items: [
        { ...page.items[0], id: 'hold-a', orderId: 'same-order', warehouseName: 'Kho A' },
        { ...page.items[0], id: 'hold-b', orderId: 'same-order', warehouseId: 'outside-warehouse', warehouseName: 'Kho B' },
      ],
      totalItems: 2,
    });
    await render();
    await waitForText('Kho B');
    const hold = container.querySelector<HTMLButtonElement>('[aria-label="Xem lượt giữ hàng hold-b"]')!;
    await act(() => Promise.resolve().then(() => hold.click()));
    const detail = document.querySelector('[role="dialog"]')!;
    expect(detail.textContent).toContain('hold-b');
    expect(detail.textContent).toContain('Kho B');
    expect(detail.textContent).not.toContain('hold-a');
    expect(detail.querySelector('a[href="/orders/same-order"]')).toBeTruthy();
    expect(detail.querySelector('a[href="/warehouses?warehouseId=outside-warehouse"]')).toBeTruthy();
    expect(detail.textContent).not.toContain('Giải phóng');
  });

  it('never requests rows or shows the link when direct navigation is denied', async () => {
    getReservationAccess.mockRejectedValue(forbidden);

    await render();
    await waitForText('Bạn không có quyền xem hàng giữ chỗ.');
    expect(getReservations).not.toHaveBeenCalled();
    expect(reservationsLink()).toBeNull();
  });

  it('rechecks capability and removes cached rows from the screen after a list 403', async () => {
    getReservationAccess.mockResolvedValue({ global: false, warehouseIds: ['allowed-warehouse'] });
    getReservations.mockResolvedValue(page);
    await render();
    await waitForText('SCOPED-HOLD');

    getReservations.mockRejectedValue(forbidden);
    getReservationAccess.mockRejectedValue(forbidden);
    await act(async () => {
      await client.invalidateQueries({
        queryKey: [...queryKeys.inventory.all, 'reservations', actor],
      });
    });

    await waitForText('Bạn không có quyền xem hàng giữ chỗ.');
    expect(container.textContent).not.toContain('SCOPED-HOLD');
    expect(reservationsLink()).toBeNull();
    expect(useAuthStore.getState().accessToken).toBe('fixture-jwt');
  });
});
