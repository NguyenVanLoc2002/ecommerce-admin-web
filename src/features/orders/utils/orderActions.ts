import type { OrderAction, OrderSummary } from '../types/order.types';

export type OrderWriteGrant = 'order.write' | 'order.write.restricted';
export type OrderActionMode = 'status' | 'cancellation';

// The server checks live stock, payment and cancellation preconditions before every mutation.
export function nextOrderAction(
  order: Pick<OrderSummary, 'status' | 'paymentMethod' | 'paymentStatus'>,
): Exclude<OrderAction, 'cancel'> | undefined {
  if (!order.paymentMethod) return undefined;
  const onlinePaid = order.paymentMethod !== 'ONLINE' || order.paymentStatus === 'PAID';
  if (order.status === 'PENDING' && order.paymentMethod === 'COD') return 'confirm';
  if (order.status === 'AWAITING_PAYMENT' && order.paymentMethod === 'ONLINE' && onlinePaid) return 'confirm';
  if (order.status === 'CONFIRMED' && onlinePaid) return 'process';
  if (order.status === 'SHIPPED' && onlinePaid) return 'deliver';
  if (order.status === 'DELIVERED' && (onlinePaid || order.paymentStatus === 'PARTIALLY_REFUNDED')) return 'complete';
  return undefined;
}

export function canRequestOrderCancellation(status: OrderSummary['status']) {
  return ['PENDING', 'AWAITING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(status);
}
