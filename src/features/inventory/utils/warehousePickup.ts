import type { WarehouseFormValues } from '../schemas/warehouseSchema';
import type {
  CreateWarehouseRequest,
  UpdateWarehouseRequest,
  Warehouse,
} from '../types/inventory.types';

export function readPickupCoordinates(latitude: string, longitude: string) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!latitude.trim() || !longitude.trim() || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
    return null;
  }
  return { pickupLat: lat, pickupLng: lng };
}

export function warehouseFormDefaults(warehouse?: Warehouse): WarehouseFormValues {
  const latitude = warehouse?.pickupLat?.toString() ?? '';
  const longitude = warehouse?.pickupLng?.toString() ?? '';
  const address = warehouse?.pickupAddress?.trim() ?? '';
  const pin = readPickupCoordinates(latitude, longitude);
  return {
    name: warehouse?.name ?? '',
    code: warehouse?.code ?? '',
    location: warehouse?.location?.trim() ?? '',
    status: warehouse?.status ?? 'ACTIVE',
    pickupAddress: address,
    pickupShortAddress: warehouse?.pickupShortAddress?.trim() ?? '',
    pickupContactName: warehouse?.pickupContactName?.trim() ?? '',
    pickupContactPhone: warehouse?.pickupContactPhone?.trim() ?? '',
    pickupLat: pin ? latitude : '',
    pickupLng: pin ? longitude : '',
    pickupCoordinatesVerified: Boolean(address && pin),
  };
}

function confirmedPin(values: WarehouseFormValues) {
  return values.pickupCoordinatesVerified && values.pickupAddress
    ? readPickupCoordinates(values.pickupLat, values.pickupLng)
    : null;
}

export function toCreateWarehouseRequest(values: WarehouseFormValues): CreateWarehouseRequest {
  return {
    name: values.name,
    code: values.code,
    location: values.location || undefined,
    pickupAddress: values.pickupAddress || undefined,
    pickupShortAddress: values.pickupShortAddress || undefined,
    pickupContactName: values.pickupContactName || undefined,
    pickupContactPhone: values.pickupContactPhone || undefined,
    ...confirmedPin(values),
  };
}

export function toUpdateWarehouseRequest(
  values: WarehouseFormValues,
  original: WarehouseFormValues,
): UpdateWarehouseRequest {
  const body: UpdateWarehouseRequest = {};
  const textFields = [
    'name',
    'location',
    'pickupAddress',
    'pickupShortAddress',
    'pickupContactName',
    'pickupContactPhone',
  ] as const;
  for (const field of textFields) {
    if (values[field] !== original[field]) body[field] = values[field];
  }
  if (values.status !== original.status) body.status = values.status;

  const pin = confirmedPin(values);
  const oldPin = readPickupCoordinates(original.pickupLat, original.pickupLng);
  const addressChanged = values.pickupAddress !== original.pickupAddress;
  const pinChanged =
    values.pickupCoordinatesVerified !== original.pickupCoordinatesVerified ||
    values.pickupLat !== original.pickupLat ||
    values.pickupLng !== original.pickupLng;
  if (addressChanged || (pinChanged && (pin || oldPin))) {
    if (pin) {
      Object.assign(body, pin, { pickupCoordinatesVerified: true });
    } else {
      Object.assign(body, { pickupLat: null, pickupLng: null });
    }
  }
  return body;
}
