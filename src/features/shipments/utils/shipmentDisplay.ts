import type { ShipmentStatus } from '@/shared/types/enums';
import type { BookingAttemptStatus } from '../types/shipment.types';

export const shipmentStatusLabels: Record<ShipmentStatus, string> = {
  PENDING: 'Chờ lấy hàng',
  PICKING: 'Đang lấy hàng',
  IN_TRANSIT: 'Đang vận chuyển',
  OUT_FOR_DELIVERY: 'Đang giao',
  DELIVERED: 'Đã giao',
  FAILED: 'Giao thất bại',
  RETURNED: 'Đã hoàn hàng',
};

// Mirrors ShipmentStatus.canTransitionTo; the backend remains authoritative.
const transitions: Partial<Record<ShipmentStatus, readonly ShipmentStatus[]>> = {
  PENDING: ['PICKING', 'FAILED'],
  PICKING: ['IN_TRANSIT', 'FAILED'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: ['RETURNED'],
};

export function allowedShipmentTransitions(current: ShipmentStatus): readonly ShipmentStatus[] {
  return transitions[current] ?? [];
}

export const bookingLabels: Record<BookingAttemptStatus, string> = {
  PENDING: 'Đang xác nhận',
  SUCCEEDED: 'Đã xác nhận',
  FAILED_FINAL: 'Không đặt được',
  UNKNOWN: 'Chưa xác định',
  INTERNAL_ONLY: 'Vận chuyển nội bộ',
};

export function safeTrackingUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.href : undefined;
  } catch {
    return undefined;
  }
}
