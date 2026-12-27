import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { OrderCarrierSnapshotCard } from '../components/OrderCarrierSnapshotCard';

describe('OrderCarrierSnapshotCard', () => {
  it.each(['PROCESSING', 'CANCELLED'] as const)('renders the checkout carrier snapshot for %s', (status) => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
      <OrderCarrierSnapshotCard
        order={{
          id: 'order-1',
          orderCode: 'ORD-1001',
          customerId: 'customer-1',
          customerNameSnapshot: 'Lan Nguyen',
          customerEmailSnapshot: 'lan@example.com',
          customerSnapshotAvailable: true,
          currentCustomerName: null,
          currentCustomerEmail: null,
          currentCustomerProfileAvailable: null,
          status,
          adminFulfillment: { shipmentCreationEligible: true },
          paymentMethod: 'COD',
          paymentStatus: 'PENDING',
          receiverName: 'Jane Doe',
          receiverPhone: '0912345678',
          shippingStreet: '1 Nguyen Hue',
          shippingWard: 'Ben Nghe',
          shippingDistrict: 'District 1',
          shippingCity: 'HCM',
          shippingPostalCode: null,
          carrierId: 'carrier-1',
          carrierCode: 'GHN_MAIN',
          carrierName: 'Giao Hang Nhanh',
          carrierProviderType: 'GHN',
          subTotal: 100000,
          discountAmount: 0,
          shippingFee: 25000,
          totalAmount: 125000,
          voucherCode: null,
          customerNote: null,
          items: [],
          createdAt: '2026-05-15T08:00:00Z',
          updatedAt: '2026-05-15T08:00:00Z',
        }}
        onCreateShipment={() => {}}
      />,
      </MemoryRouter>,
    );

    expect(markup).toContain('Hãng vận chuyển lúc mua');
    expect(markup).toContain('Giao Hang Nhanh');
    expect(markup).toContain('GHN_MAIN');
    if (status === 'CANCELLED') {
      expect(markup).toContain('Thông tin hãng lúc mua được giữ để đối chiếu.');
      expect(markup).toContain('Xem vận đơn liên quan');
      expect(markup).not.toMatch(/Tạo vận đơn|Tác nghiệp vận đơn|Nếu không chọn hãng khác/);
    } else {
      expect(markup).toContain('Tạo vận đơn với hãng lúc mua');
      expect(markup).not.toContain('disabled=""');
    }
  });

  it('disables shipment creation until the order is eligible', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
      <OrderCarrierSnapshotCard
        order={{
          id: 'order-1', orderCode: 'ORD-1001', customerId: 'customer-1',
          customerNameSnapshot: 'Lan Nguyen', customerEmailSnapshot: 'lan@example.com',
          customerSnapshotAvailable: true, currentCustomerName: null, currentCustomerEmail: null,
          currentCustomerProfileAvailable: null, status: 'CONFIRMED', paymentMethod: 'COD',
          paymentStatus: 'PENDING', receiverName: 'Jane Doe', receiverPhone: '0912345678',
          shippingStreet: '1 Nguyen Hue', shippingWard: 'Ben Nghe', shippingDistrict: 'District 1',
          shippingCity: 'HCM', shippingPostalCode: null, carrierId: null, carrierCode: null,
          carrierName: null, carrierProviderType: null, subTotal: 100000, discountAmount: 0,
          shippingFee: 0, totalAmount: 100000, voucherCode: null, customerNote: null,
          items: [], createdAt: '2026-05-15T08:00:00Z', updatedAt: '2026-05-15T08:00:00Z',
        }}
        onCreateShipment={() => {}}
      />,
      </MemoryRouter>,
    );

    expect(markup).toContain('disabled=""');
    expect(markup).toContain('Chỉ được tạo vận đơn cho đơn đang xử lý.');
  });
  it.each(['PARTIALLY_REFUNDED', 'PAID'] as const)('ships an online order only after full payment: %s', (status) => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
      <OrderCarrierSnapshotCard
        order={{
          id: 'order-1',
          orderCode: 'ORD-1001',
          customerId: 'customer-1',
          customerNameSnapshot: 'Lan Nguyen',
          customerEmailSnapshot: 'lan@example.com',
          customerSnapshotAvailable: true,
          currentCustomerName: null,
          currentCustomerEmail: null,
          currentCustomerProfileAvailable: null,
          status: 'PROCESSING',
          adminFulfillment: { shipmentCreationEligible: true },
          paymentMethod: 'ONLINE',
          paymentStatus: status,
          receiverName: 'Jane Doe',
          receiverPhone: '0912345678',
          shippingStreet: '1 Nguyen Hue',
          shippingWard: 'Ben Nghe',
          shippingDistrict: 'District 1',
          shippingCity: 'HCM',
          shippingPostalCode: null,
          carrierId: 'carrier-1',
          carrierCode: 'GHN_MAIN',
          carrierName: 'Giao Hang Nhanh',
          carrierProviderType: 'GHN',
          subTotal: 100000,
          discountAmount: 0,
          shippingFee: 25000,
          totalAmount: 125000,
          voucherCode: null,
          customerNote: null,
          items: [],
          createdAt: '2026-05-15T08:00:00Z',
          updatedAt: '2026-05-15T08:00:00Z',
        }}
        onCreateShipment={() => {}}
      />,
      </MemoryRouter>,
    );

    if (status === 'PARTIALLY_REFUNDED') {
      expect(markup).toContain('disabled=""');
      expect(markup).toContain('Đơn thanh toán trực tuyến phải được thanh toán đầy đủ trước khi giao.');
    } else {
      expect(markup).not.toContain('disabled=""');
    }
  });

});
