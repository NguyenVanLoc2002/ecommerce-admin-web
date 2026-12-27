import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ShipmentDetail } from '../components/ShipmentDetail';
import type { Shipment, ShipmentOrderReference } from '../types/shipment.types';
import { ShipmentInfoCard } from '../components/ShipmentInfoCard';

const shipment: Shipment = {
  id: 'shipment-1',
  orderId: 'order-1',
  orderCode: 'ORD-1',
  shipmentCode: 'SHP-1',
  customer: {
    fullName: 'Jane Doe',
    email: 'jane@example.com',
    phone: '0912345678',
  },
  shippingAddress: {
    fullName: 'Jane Doe',
    phone: '0912345678',
    street: '1 Nguyen Hue',
    ward: 'Ben Nghe',
    district: 'District 1',
    province: 'HCM',
  },
  carrierId: 'carrier-1',
  carrier: 'Giao Hang Nhanh',
  carrierCode: 'GHN_MAIN',
  carrierProviderType: 'GHN',
  carrierShipmentId: 'GHN-123',
  trackingNumber: 'TRACK-1',
  providerStatus: 'READY_TO_PICK',
  providerTrackingUrl: 'https://tracking.example.com/TRACK-1',
  status: 'PENDING',
  estimatedDeliveryDate: '2026-05-20',
  shippedAt: null,
  deliveredAt: null,
  shippingFee: 25000,
  carrierCost: null,
  estimatedCarrierCost: null,
  bookingStatus: 'SUCCEEDED',
  bookingAttemptKey: null,
  overrideReasonCode: null,
  overrideNote: null,
  overrideFromCarrierId: null,
  overrideToCarrierId: null,
  overrideActor: null,
  overrideAt: null,
  note: null,
  events: [],
  createdAt: '2026-05-15T08:00:00Z',
  updatedAt: '2026-05-15T08:00:00Z',
};

describe('ShipmentInfoCard', () => {
  it('renders provider status and tracking URL safely', () => {
    const markup = renderToStaticMarkup(<ShipmentInfoCard shipment={shipment} />);

    expect(markup).toContain('Trạng thái từ hãng');
    expect(markup).toContain('READY_TO_PICK');
    expect(markup).toContain('Mở theo dõi');
    expect(markup).toContain('href="https://tracking.example.com/TRACK-1"');
  });
});

describe('ShipmentDetail booking context', () => {
  function renderOrderShipment(status: ShipmentOrderReference['status']) {
    const order: ShipmentOrderReference = {
      id: shipment.orderId, orderCode: shipment.orderCode, status,
      paymentMethod: 'ONLINE', paymentStatus: 'PAID', carrierId: shipment.carrierId,
      carrierCode: shipment.carrierCode, carrierName: shipment.carrier,
      carrierProviderType: shipment.carrierProviderType, shippingFee: 25000, totalAmount: 125000,
    };
    return renderToStaticMarkup(<MemoryRouter><ShipmentDetail
      shipment={{ ...shipment, status: status === 'PROCESSING' ? 'PENDING' : 'FAILED', bookingStatus: 'UNKNOWN' }}
      order={order} canReadOrder canMaintain canWrite={false}
      cancellationUncertain={false} cancellationUnavailable={false}
      onEdit={vi.fn()} onUpdateStatus={vi.fn()} onSyncProvider={vi.fn()}
      onCancelProvider={vi.fn()} onReconcileBooking={vi.fn()} providerSyncPending={false}
      providerCancelPending={false} bookingReconcilePending={false} actionPending={false}
    /></MemoryRouter>);
  }

  it('localizes the linked order status and keeps the authorized live reconciliation action', () => {
    const html = renderOrderShipment('PROCESSING');
    expect(html).toContain('Đang xử lý');
    expect(html).not.toContain('>Processing<');
    expect(html).toContain('Kiểm tra đặt vận đơn');
  });

  it.each(['CANCELLED', 'REFUNDED'] as const)('shows %s booking history without a booking action', (status) => {
    const html = renderOrderShipment(status);
    expect(html).toContain('Lịch sử đối soát:');
    expect(html).toContain('Giao thất bại');
    expect(html).toContain('READY_TO_PICK');
    expect(html).not.toContain('Kiểm tra đặt vận đơn');
  });
});
