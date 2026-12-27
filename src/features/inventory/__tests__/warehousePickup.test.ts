import { describe, expect, it } from 'vitest';
import { warehouseSchema } from '../schemas/warehouseSchema';
import type { Warehouse } from '../types/inventory.types';
import {
  toCreateWarehouseRequest,
  toUpdateWarehouseRequest,
  warehouseFormDefaults,
} from '../utils/warehousePickup';

const warehouse: Warehouse = {
  id: 'main',
  code: 'MAIN',
  name: 'Main warehouse',
  location: '1 Warehouse Street',
  status: 'ACTIVE',
  pickupAddress: '1 Pickup Street',
  pickupShortAddress: 'Lobby',
  pickupContactName: 'Warehouse Team',
  pickupContactPhone: '0900000000',
  pickupLat: 10.7,
  pickupLng: 106.7,
  createdAt: '',
  updatedAt: '',
};
const original = warehouseFormDefaults(warehouse);

describe('Warehouse pickup payloads', () => {
  it('omits untouched address and coordinates when changing the contact', () => {
    expect(
      toUpdateWarehouseRequest({ ...original, pickupContactName: 'New contact' }, original),
    ).toEqual({
      pickupContactName: 'New contact',
    });
  });

  it('clears both old coordinates when moving the address or explicitly clearing the pin', () => {
    expect(
      toUpdateWarehouseRequest(
        {
          ...original,
          pickupAddress: '2 Pickup Street',
          pickupCoordinatesVerified: false,
        },
        original,
      ),
    ).toEqual({ pickupAddress: '2 Pickup Street', pickupLat: null, pickupLng: null });
    expect(
      toUpdateWarehouseRequest(
        {
          ...original,
          pickupLat: '',
          pickupLng: '',
          pickupCoordinatesVerified: false,
        },
        original,
      ),
    ).toEqual({ pickupLat: null, pickupLng: null });
  });

  it('sends a confirmed pair including zero and clears optional copied text with blank values', () => {
    expect(
      toUpdateWarehouseRequest(
        {
          ...original,
          pickupAddress: '2 Pickup Street',
          pickupShortAddress: '',
          pickupContactPhone: '',
          pickupLat: '0',
          pickupLng: '180',
        },
        original,
      ),
    ).toEqual({
      pickupAddress: '2 Pickup Street',
      pickupShortAddress: '',
      pickupContactPhone: '',
      pickupLat: 0,
      pickupLng: 180,
      pickupCoordinatesVerified: true,
    });
  });

  it('allows a create draft and sends confirmed pins without the PATCH-only flag', () => {
    expect(
      toCreateWarehouseRequest({ ...original, pickupCoordinatesVerified: false }),
    ).not.toHaveProperty('pickupLat');
    expect(toCreateWarehouseRequest(original)).toMatchObject({ pickupLat: 10.7, pickupLng: 106.7 });
    expect(toCreateWarehouseRequest(original)).not.toHaveProperty('pickupCoordinatesVerified');
  });

  it('rejects one-sided input and leaves untouched legacy data to the server', () => {
    expect(warehouseSchema.safeParse({ ...original, pickupLng: '' }).success).toBe(false);
    const legacy = warehouseFormDefaults({ ...warehouse, pickupLat: null });
    expect(legacy).toMatchObject({
      pickupLat: '',
      pickupLng: '',
      pickupCoordinatesVerified: false,
    });
    expect(toUpdateWarehouseRequest({ ...legacy, name: 'Renamed' }, legacy)).toEqual({
      name: 'Renamed',
    });
  });
});
