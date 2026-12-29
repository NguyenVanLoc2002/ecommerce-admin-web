import type { OrderPaymentStatus, OrderStatus, PaymentMethod, ShipmentStatus } from '@/shared/types/enums';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { formatDate } from '@/shared/utils/formatDate';

type Tone = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
type Display = { label: string; variant: Tone };

const order = {
  PENDING: { label: 'Chờ xác nhận', variant: 'warning' },
  AWAITING_PAYMENT: { label: 'Chờ thanh toán', variant: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', variant: 'info' },
  PROCESSING: { label: 'Đang xử lý', variant: 'primary' },
  SHIPPED: { label: 'Đã gửi hàng', variant: 'primary' },
  DELIVERED: { label: 'Đã giao', variant: 'success' },
  COMPLETED: { label: 'Hoàn tất', variant: 'success' },
  CANCELLED: { label: 'Đã hủy', variant: 'default' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'default' },
} as const satisfies Record<OrderStatus, Display>;

const payment = {
  PENDING: { label: 'Chờ thanh toán', variant: 'warning' },
  PAID: { label: 'Đã thu', variant: 'success' },
  FAILED: { label: 'Thất bại', variant: 'danger' },
  PARTIALLY_REFUNDED: { label: 'Đã hoàn một phần', variant: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', variant: 'default' },
  CANCELLED: { label: 'Đã hủy', variant: 'default' },
  NOT_REQUIRED: { label: 'Không cần thanh toán', variant: 'default' },
} as const satisfies Record<OrderPaymentStatus | 'NOT_REQUIRED', Display>;

const shipment = {
  PENDING: { label: 'Chờ lấy hàng', variant: 'warning' },
  PICKING: { label: 'Đang lấy hàng', variant: 'info' },
  IN_TRANSIT: { label: 'Đang vận chuyển', variant: 'primary' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', variant: 'primary' },
  DELIVERED: { label: 'Đã giao', variant: 'success' },
  FAILED: { label: 'Giao thất bại', variant: 'danger' },
  RETURNED: { label: 'Đã hoàn hàng', variant: 'warning' },
} as const satisfies Record<ShipmentStatus, Display>;

const method = {
  COD: 'COD',
  ONLINE: 'Trực tuyến',
  EXCHANGE: 'Đổi hàng',
} as const;

const attentionMap = {
  CANCELLATION_REQUIRES_VERIFICATION: { label: 'Cần xác minh kết quả hủy', tone: 'text-warning-800', hint: 'Xác minh kết quả hủy trước khi xử lý giao hàng.' },
  REFUND_REQUIRED: { label: 'Cần đối soát và hoàn tiền', tone: 'text-danger-700', hint: 'Đơn đã hủy nhưng đã nhận tiền. Hãy đối soát và hoàn tiền.' },
  PAYMENT_FAILED: { label: 'Thanh toán thất bại', tone: 'text-danger-700' },
  DELIVERY_FAILED: { label: 'Giao hàng thất bại', tone: 'text-danger-700' },
  RETURNED_HANDLING: { label: 'Cần xử lý hàng hoàn', tone: 'text-warning-800' },
  DELIVERED_AWAITING_COMPLETION: { label: 'Đã giao · Chờ hoàn tất', tone: 'text-primary-700', hint: 'Đơn đã giao và đang chờ hoàn tất.' },
  READY_TO_SHIP: { label: 'Sẵn sàng tạo vận đơn', tone: 'text-primary-700' },
} as const;

function get<T>(map: Record<string, T>, key: string | undefined | null): T | undefined {
  return key && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

export function orderStage(kind: 'order' | 'payment' | 'shipment', status: string, paymentMethod?: PaymentMethod | null): Display {
  if (kind === 'payment' && status === 'PENDING' && paymentMethod === 'COD') {
    return { label: 'Chưa thu', variant: 'warning' };
  }
  const map = kind === 'order' ? order : kind === 'payment' ? payment : shipment;
  return get<Display>(map, status) ?? { label: formatEnumLabel(status, 'Trạng thái chưa xác định'), variant: 'default' };
}

export function orderPaymentMethod(methodCode: string): string {
  return get<string>(method, methodCode) ?? formatEnumLabel(methodCode, 'Phương thức chưa xác định');
}

export function visibleOrderAttention(summary?: {
  attention?: string | null;
  shipmentCreationEligible?: boolean;
} | null) {
  if (summary?.attention === 'READY_TO_SHIP' && summary.shipmentCreationEligible !== true) return null;
  return summary?.attention ?? null;
}

export function orderAttention(code: string) {
  return get<{ label: string; tone: string; hint?: string }>(attentionMap, code)
    ?? { label: 'Cần kiểm tra đơn hàng', tone: 'text-gray-700' };
}

function makeOptions(map: Record<string, Display>) {
  return Object.entries(map).map(([value, entry]) => ({ value, label: entry.label }));
}

export const ORDER_FILTER_OPTIONS = makeOptions(order);
export const ORDER_PAYMENT_FILTER_OPTIONS = makeOptions(payment);
export const ORDER_SHIPMENT_FILTER_OPTIONS = makeOptions(shipment);
export const ORDER_METHOD_FILTER_OPTIONS = Object.entries(method).map(([value, label]) => ({ value, label }));

const vietTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function orderDateParts(timestamp: string) {
  const date = formatDate(timestamp);
  const value = new Date(/^\d{4}-\d{2}-\d{2}T[0-9:.]+$/.test(timestamp) ? `${timestamp}Z` : timestamp);
  return { date, time: Number.isFinite(value.getTime()) ? vietTime.format(value) : undefined };
}
