// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { notifyManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WarehouseForm } from '../components/WarehouseForm';
import type { Warehouse } from '../types/inventory.types';
import { toUpdateWarehouseRequest } from '../utils/warehousePickup';

const { getProvinces, getWards, getActive, getById } = vi.hoisted(() => ({
  getProvinces: vi.fn(),
  getWards: vi.fn(),
  getActive: vi.fn(),
  getById: vi.fn(),
}));
vi.mock('../services/warehouseAddressCatalogService', () => ({
  warehouseAddressCatalogService: { getProvinces, getWards },
}));
vi.mock('@/shared/services/warehouseOptionService', () => ({
  warehouseOptionService: { getActive },
}));
vi.mock('../services/warehouseService', () => ({ warehouseService: { getById } }));

const destination: Warehouse = {
  id: 'destination',
  code: 'DST',
  name: 'Destination',
  location: '49 Storage Street',
  status: 'ACTIVE',
  pickupAddress: '1 Old Street',
  pickupShortAddress: 'Lobby',
  pickupContactName: 'Destination Team',
  pickupContactPhone: '0900000000',
  pickupLat: 10.7,
  pickupLng: 106.7,
  createdAt: '',
  updatedAt: '',
};
const donor: Warehouse = {
  ...destination,
  id: 'source',
  code: 'SRC',
  name: 'Source',
  pickupAddress: '2 Source Street',
  pickupContactName: 'Source Team',
  pickupShortAddress: null,
  pickupLat: null,
  pickupLng: null,
};

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

function button(label: string) {
  const match = [...container.querySelectorAll('button')].find(
    (item) => item.textContent?.trim() === label,
  );
  if (!match) throw new Error(`Missing button: ${label}`);
  return match;
}

function interact(callback: () => void) {
  return act(() => Promise.resolve().then(callback));
}

async function click(label: string) {
  await interact(() => button(label).click());
}

function select(label: string, value: string) {
  const control = [...container.querySelectorAll('label')]
    .find((item) => item.textContent?.startsWith(label))
    ?.querySelector('select');
  if (!control) throw new Error(`Missing select: ${label}`);
  control.value = value;
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

async function waitForText(expected: string) {
  await vi.waitFor(() => expect(container.textContent).toContain(expected));
}

async function previewSource() {
  await click('Sao chép điểm lấy hàng từ kho khác');
  await waitForText('Source (SRC)');
  await interact(() => select('Kho nguồn', donor.id));
  await waitForText('kho nguồn chưa có tọa độ');
}

const onPayload = vi.fn();

beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  notifyManager.setNotifyFunction((notify) => {
    act(notify);
  });
  getActive.mockResolvedValue([destination, donor]);
  getById.mockResolvedValue(donor);
  client = new QueryClient();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await interact(() => {
    root.render(
      <QueryClientProvider client={client}>
        <WarehouseForm
          warehouse={destination}
          isSubmitting={false}
          onCancel={() => {}}
          onDirtyChange={() => {}}
          onSubmit={(values, original) => {
            onPayload(toUpdateWarehouseRequest(values, original));
            return Promise.resolve();
          }}
        />
      </QueryClientProvider>,
    );
  });
});

afterEach(async () => {
  await interact(() => root.unmount());
  client.clear();
  notifyManager.setNotifyFunction((notify) => notify());
  container.remove();
  vi.unstubAllGlobals();
});

describe('Warehouse pickup form', () => {
  it('uses this warehouse’s location and clears its old pin before saving', async () => {
    expect(container.textContent).toContain('Đã xác nhận tọa độ');
    await click('Dùng địa chỉ của kho này');
    expect(container.textContent).toContain('Chưa xác nhận tọa độ');
    expect(container.querySelector<HTMLTextAreaElement>('#pickupAddress')?.value).toBe(
      '49 Storage Street',
    );
    await click('Lưu thay đổi');
    expect(onPayload).toHaveBeenCalledWith({
      pickupAddress: '49 Storage Street',
      pickupLat: null,
      pickupLng: null,
    });
  });

  it('previews a source with no pin and saves copied fields while keeping destination contact', async () => {
    await previewSource();
    expect(container.querySelector<HTMLTextAreaElement>('#pickupAddress')?.value).toBe(
      '1 Old Street',
    );
    await click('Áp dụng thông tin đã sao chép');
    await click('Lưu thay đổi');
    expect(onPayload).toHaveBeenCalledWith({
      pickupAddress: '2 Source Street',
      pickupShortAddress: '',
      pickupLat: null,
      pickupLng: null,
    });
  });

  it.each(['inactive', 'deleted'])(
    'rejects a source that becomes %s after preview',
    async (state) => {
      await previewSource();
      if (state === 'inactive') {
        getById.mockResolvedValueOnce({ ...donor, status: 'INACTIVE' });
      } else {
        getById.mockRejectedValueOnce(new Error('Warehouse not found'));
      }
      await click('Áp dụng thông tin đã sao chép');
      expect(container.textContent).toContain('Kho nguồn không khả dụng');
      expect(container.querySelector<HTMLTextAreaElement>('#pickupAddress')?.value).toBe(
        '1 Old Street',
      );
    },
  );

  it('lets operators select the intended catalog result when names are identical', async () => {
    getProvinces.mockResolvedValue([{ code: '01', name: 'Thành phố Hà Nội' }]);
    getWards.mockResolvedValue([
      { code: '00001', name: 'Phường Trùng' },
      { code: '00002', name: 'Phường Trùng' },
    ]);

    await click('Gợi ý địa chỉ theo tỉnh và phường/xã');
    await waitForText('Thành phố Hà Nội (01)');
    await interact(() => select('Tỉnh/thành phố', '01'));
    await waitForText('Phường Trùng · Thành phố Hà Nội (00001)');
    await waitForText('Phường Trùng · Thành phố Hà Nội (00002)');
    await interact(() => select('Phường/xã', '00002'));
    expect(
      container.querySelector<HTMLOptionElement>('select option[value="00002"]')?.selected,
    ).toBe(true);
  });

  it('handles a failed catalog request, retries, and displays empty results', async () => {
    getProvinces.mockRejectedValueOnce(new Error('Request timed out'));
    getProvinces.mockResolvedValueOnce([{ code: '01', name: 'Thành phố Hà Nội' }]);
    getWards.mockResolvedValue([]);
    await click('Gợi ý địa chỉ theo tỉnh và phường/xã');
    await waitForText('Không thể tải gợi ý địa chỉ');
    await click('Tải lại gợi ý');
    await waitForText('Thành phố Hà Nội (01)');
    await interact(() => select('Tỉnh/thành phố', '01'));
    await waitForText('Không có phường/xã phù hợp');
    expect(container.querySelector<HTMLTextAreaElement>('#pickupAddress')?.disabled).toBe(false);
  });
});
