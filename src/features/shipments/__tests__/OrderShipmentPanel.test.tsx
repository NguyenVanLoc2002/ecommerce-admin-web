import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { OrderShipmentPanel } from '../components/OrderShipmentPanel';

const { useShipmentByOrderMock } = vi.hoisted(() => ({ useShipmentByOrderMock: vi.fn() }));

vi.mock('../hooks/useShipmentByOrder', () => ({ useShipmentByOrder: useShipmentByOrderMock }));

describe('OrderShipmentPanel', () => {
  it('explains that shipment history is unavailable before shipment creation', () => {
    useShipmentByOrderMock.mockReturnValue({ data: null, isLoading: false, isError: false, refetch: vi.fn() });

    const markup = renderToStaticMarkup(<OrderShipmentPanel orderId="order-1" shippingFee={25000} />);

    expect(markup).toContain('Chưa có vận đơn');
    expect(markup).toContain('Các mốc vận chuyển sẽ hiển thị sau khi tạo vận đơn.');
  });

  it.each([
    ['PENDING', 'Đang chờ hãng xác nhận vận đơn.'],
    ['UNKNOWN', 'Chưa xác định được kết quả đặt vận đơn.'],
  ])('explains the %s booking state without changing shipment status', (bookingStatus, message) => {
    useShipmentByOrderMock.mockReturnValue({
      data: { id: 'shipment-1', bookingStatus, status: 'PENDING', events: [], estimatedCarrierCost: null, carrierCost: null },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <OrderShipmentPanel orderId="order-1" shippingFee={25000} />
      </MemoryRouter>,
    );

    expect(markup).toContain(message);
    expect(markup).toContain('Chờ lấy hàng');
    expect(markup).toContain('Hãy đối soát vận đơn này trước khi đặt lại.');
  });

  it.each([
    ['FAILED', 'Giao hàng thất bại.'],
    ['RETURNED', 'Hãng vận chuyển đã hoàn hàng.'],
  ])('links a %s shipment to its exception details', (status, message) => {
    useShipmentByOrderMock.mockReturnValue({
      data: { id: 'shipment-1', status, events: [], estimatedCarrierCost: null, carrierCost: null },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });

    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <OrderShipmentPanel orderId="order-1" shippingFee={25000} />
      </MemoryRouter>,
    );

    expect(markup).toContain('href="/shipments/shipment-1"');
    expect(markup).toContain('Xem sự cố vận chuyển');
    expect(markup).toContain('role="status"');
    expect(markup).toContain(message);
  });
});
