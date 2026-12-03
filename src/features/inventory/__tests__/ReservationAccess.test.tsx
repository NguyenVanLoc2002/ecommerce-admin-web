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

const { getReservationAccess, getReservations } = vi.hoisted(() => ({
  getReservationAccess: vi.fn(),
  getReservations: vi.fn(),
}));

vi.mock('../services/inventoryService', () => ({
  inventoryService: { getReservationAccess, getReservations },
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

  it('never requests rows or shows the link when direct navigation is denied', async () => {
    getReservationAccess.mockRejectedValue(forbidden);

    await render();
    await waitForText('You do not have permission to view reservations.');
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

    await waitForText('You do not have permission to view reservations.');
    expect(container.textContent).not.toContain('SCOPED-HOLD');
    expect(reservationsLink()).toBeNull();
    expect(useAuthStore.getState().accessToken).toBe('fixture-jwt');
  });
});
