import type { Payment } from '../types/payment.types';

const methods: Record<string, string> = {
  COD: 'Thu hộ (COD)',
  ONLINE: 'Trực tuyến',
  EXCHANGE: 'Đổi hàng',
};
const statuses: Record<string, { label: string; tone: 'default' | 'info' | 'success' | 'warning' | 'danger' }> = {
  PENDING: { label: 'Chờ thanh toán', tone: 'warning' },
  INITIATED: { label: 'Đã khởi tạo', tone: 'info' },
  PAID: { label: 'Đã thanh toán', tone: 'success' },
  FAILED: { label: 'Thất bại', tone: 'danger' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'default' },
  PARTIALLY_REFUNDED: { label: 'Hoàn một phần', tone: 'warning' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};
export const paymentMethodLabel = (value: string) => Object.prototype.hasOwnProperty.call(methods, value) ? methods[value] : 'Không xác định';
export const paymentStatus = (value: string) => Object.prototype.hasOwnProperty.call(statuses, value) ? statuses[value] : { label: 'Không xác định', tone: 'default' as const };
export const paymentStatusLabel = (value: string) => paymentStatus(value).label;

// The history API uses the payment method for most rows, but can supply a
// transaction type or reference instead. Do not title-case references.
const transactionTypes: Record<string, string> = {
  ...methods,
  PAYMENT: 'Thanh toán',
  REFUND: 'Hoàn tiền',
  CAPTURE: 'Ghi nhận thanh toán',
};

export function paymentTransactionTypeLabel(value: string) {
  return Object.prototype.hasOwnProperty.call(transactionTypes, value) ? transactionTypes[value] : value || '—';
}

const transactionStatuses: Record<string, string> = {
  INITIATED: 'Đã khởi tạo',
  SUCCESS: 'Thành công',
  SUCCEEDED: 'Thành công',
  COMPLETED: 'Hoàn tất',
  PENDING: 'Đang chờ',
  PROCESSING: 'Đang xử lý',
  FAILED: 'Thất bại',
  ERROR: 'Lỗi',
  REFUNDED: 'Đã hoàn tiền',
  CANCELLED: 'Đã hủy',
};

export function paymentTransactionStatusLabel(value: string) {
  return Object.prototype.hasOwnProperty.call(transactionStatuses, value)
    ? transactionStatuses[value] : 'Không xác định';
}

export const canCollectCod = (payment: Payment) =>
  payment.method === 'COD' && payment.status === 'PENDING' && Boolean(payment.orderId)
  && payment.amount != null && payment.amount >= 0;
