import type { InvoiceStatus, OrderPaymentStatus } from '@/shared/types/enums';

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  ISSUED: 'Đã phát hành',
  PAID: 'Đã thanh toán',
  PARTIALLY_REFUNDED: 'Hoàn tiền một phần',
  REFUNDED: 'Đã hoàn tiền',
  VOIDED: 'Đã vô hiệu',
};

export const invoicePaymentLabels: Record<OrderPaymentStatus, string> = {
  NOT_REQUIRED: 'Không cần thanh toán',
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
  PARTIALLY_REFUNDED: 'Hoàn tiền một phần',
  REFUNDED: 'Đã hoàn tiền',
};
