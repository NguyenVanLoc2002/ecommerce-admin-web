import type { OrderPaymentStatus, OrderStatus, PaymentMethod } from '@/shared/types/enums';

export type CancellationStatus = 'PENDING' | 'UNKNOWN' | 'CONFIRMED' | 'REJECTED';

export interface AdminOrderFulfillment {
  shipmentStatus?: string | null;
  cancellationStatus?: CancellationStatus | null;
  shipmentCreationEligible: boolean;
  attention?: string | null;
  attentionReason?: string | null;
}

export interface OrderShipmentEligibilityInput {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus | null;
  adminFulfillment?: AdminOrderFulfillment | null;
}

export function getOrderShipmentEligibilityMessage(order: OrderShipmentEligibilityInput): string | null {
  const state = order.adminFulfillment;
  if (state?.cancellationStatus === 'PENDING' || state?.cancellationStatus === 'UNKNOWN') {
    return 'Cần xác minh kết quả hủy trước khi tạo vận đơn.';
  }
  if (state?.cancellationStatus === 'CONFIRMED') return 'Đã xác nhận hủy. Không thể tạo vận đơn.';
  if (state?.shipmentStatus) return 'Đơn đã có vận đơn.';
  if (order.status !== 'PROCESSING') return 'Chỉ được tạo vận đơn cho đơn đang xử lý.';
  if (order.paymentMethod === 'ONLINE' && order.paymentStatus !== 'PAID') {
    return 'Đơn thanh toán trực tuyến phải được thanh toán đầy đủ trước khi giao.';
  }
  return state?.shipmentCreationEligible === true ? null : 'Chưa xác minh được đơn đủ điều kiện tạo vận đơn.';
}

export function isOrderShipmentEligible(order: OrderShipmentEligibilityInput): boolean {
  return getOrderShipmentEligibilityMessage(order) === null;
}
