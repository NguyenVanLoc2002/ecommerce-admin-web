import type { CarrierProviderType, OrderStatus, ShipmentStatus } from '@/shared/types/enums';
import type { BookingAttemptStatus, CancellationOperation, CarrierOverrideReason } from '../types/shipment.types';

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

export type ShipmentBookingNoticeMode = 'active' | 'cancellation-pending' | 'history';

export function shipmentBookingNoticeMode(
  orderStatus?: OrderStatus,
  cancellationStatus?: CancellationOperation['status'] | null,
  cancellationUncertain = false,
): ShipmentBookingNoticeMode {
  if (orderStatus === 'CANCELLED' || orderStatus === 'REFUNDED' || cancellationStatus === 'CONFIRMED') return 'history';
  if (cancellationUncertain || cancellationStatus === 'PENDING' || cancellationStatus === 'UNKNOWN') return 'cancellation-pending';
  return 'active';
}

// Translate only known system-generated captions. External and operator notes
// are display data; leave them as recorded, including any reconciliation codes.
const generatedShipmentEventNotes: Record<string, string> = {
  'Carrier booking confirmed.': 'Hãng đã xác nhận đặt vận đơn.',
  'Manual shipment created. Fulfillment is managed internally.': 'Đã tạo vận đơn thủ công. Đơn được giao nội bộ.',
  'Shipment cancellation confirmed. Cancellation confirmed internally.': 'Đã xác nhận hủy vận đơn nội bộ.',
  'Shipment cancellation confirmed. Carrier cancellation confirmed.': 'Hãng đã xác nhận hủy vận đơn.',
};

export function shipmentEventNoteLabel(note: string) {
  if (Object.prototype.hasOwnProperty.call(generatedShipmentEventNotes, note)) return generatedShipmentEventNotes[note];
  const manual = 'Shipment cancellation confirmed. Manual reconciliation: ';
  if (note.startsWith(manual)) return `Đã xác nhận hủy vận đơn. Đối soát thủ công: ${note.slice(manual.length)}`;
  return note;
}

const carrierProviderLabels: Record<CarrierProviderType, string> = {
  MANUAL: 'Thủ công',
  MOCK: 'Giả lập',
  AHAMOVE: 'AhaMove',
  GHN: 'GHN',
  GHTK: 'GHTK',
};

export function carrierProviderLabel(provider: CarrierProviderType): string {
  return carrierProviderLabels[provider] ?? provider;
}

export const overrideReasonLabels: Record<CarrierOverrideReason, string> = {
  CHECKOUT_CARRIER_UNAVAILABLE: 'Hãng lúc đặt không khả dụng',
  CUSTOMER_REQUEST: 'Yêu cầu của khách',
  SERVICE_ISSUE: 'Sự cố dịch vụ',
  COST_CHANGE: 'Thay đổi chi phí',
  OTHER: 'Khác',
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
