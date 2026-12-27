import { describe, expect, it } from 'vitest';
import { getOrderShipmentEligibilityMessage, isOrderShipmentEligible } from './orderShipmentEligibility';
import { visibleOrderAttention } from '@/features/orders/utils/orderPresentation';

const cod = { status: 'PROCESSING', paymentMethod: 'COD', paymentStatus: 'PENDING' } as const;
const eligible = { shipmentCreationEligible: true, attention: 'READY_TO_SHIP' };

describe('order shipment eligibility', () => {
  it('allows eligible COD and fully paid online orders in PROCESSING', () => {
    expect(isOrderShipmentEligible({ ...cod, adminFulfillment: eligible })).toBe(true);
    expect(isOrderShipmentEligible({ ...cod, paymentMethod: 'ONLINE', paymentStatus: 'PAID', adminFulfillment: eligible })).toBe(true);
  });

  it('requires online payment and PROCESSING independently of any stale ready flag', () => {
    expect(getOrderShipmentEligibilityMessage({ ...cod, paymentMethod: 'ONLINE', adminFulfillment: eligible }))
      .toContain('thanh toán đầy đủ');
    expect(getOrderShipmentEligibilityMessage({ ...cod, status: 'CONFIRMED', adminFulfillment: eligible }))
      .toContain('đơn đang xử lý');
  });

  it.each(['PENDING', 'UNKNOWN'] as const)('requires verification before booking when cancellation is %s', (cancellationStatus) => {
    expect(getOrderShipmentEligibilityMessage({ ...cod, adminFulfillment: { ...eligible, cancellationStatus } }))
      .toContain('xác minh kết quả hủy');
  });

  it('blocks confirmed cancellation but does not block a rejected cancellation', () => {
    expect(isOrderShipmentEligible({ ...cod, adminFulfillment: { ...eligible, cancellationStatus: 'CONFIRMED' } })).toBe(false);
    expect(isOrderShipmentEligible({ ...cod, adminFulfillment: { ...eligible, cancellationStatus: 'REJECTED' } })).toBe(true);
  });

  it('blocks duplicate shipment creation and fails closed for an older API', () => {
    expect(isOrderShipmentEligible({ ...cod, adminFulfillment: { ...eligible, shipmentStatus: 'PENDING' } })).toBe(false);
    expect(isOrderShipmentEligible(cod)).toBe(false);
    expect(visibleOrderAttention({ attention: 'READY_TO_SHIP' })).toBeNull();
    expect(visibleOrderAttention(eligible)).toBe('READY_TO_SHIP');
    expect(visibleOrderAttention({ attention: 'CANCELLATION_REQUIRES_VERIFICATION' })).toBe('CANCELLATION_REQUIRES_VERIFICATION');
  });
});
