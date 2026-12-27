import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTimeline } from '@/shared/components/feedback/Skeleton';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { OrderStatus } from '@/shared/types/enums';
import type { CancellationOperation } from '../types/shipment.types';
import { shipmentBookingNoticeMode, shipmentStatusLabels } from '../utils/shipmentDisplay';
import { useShipmentByOrder } from '../hooks/useShipmentByOrder';
import { ShipmentBookingNotice } from './ShipmentBookingNotice';
import { ShipmentEventTimeline } from './ShipmentEventTimeline';

export function OrderShipmentPanel({ orderId, shippingFee, orderStatus, cancellationStatus }: {
  orderId: string;
  shippingFee: number;
  orderStatus: OrderStatus;
  cancellationStatus?: CancellationOperation['status'] | null;
}) {
  const { data: shipment, isLoading, isError, refetch } = useShipmentByOrder(orderId);
  const bookingMode = shipmentBookingNoticeMode(orderStatus, cancellationStatus);

  if (isLoading) return <SkeletonTimeline items={3} />;
  if (isError) return <ErrorCard onRetry={() => void refetch()} />;
  if (!shipment) {
    return (
      <EmptyState
        title="Chưa có vận đơn"
        message="Các mốc vận chuyển sẽ hiển thị sau khi tạo vận đơn."
        className="rounded-lg border border-gray-200 bg-white p-6"
      />
    );
  }

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-5" aria-labelledby="order-shipment-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="order-shipment-title" className="text-sm font-semibold text-gray-900">Tiến trình vận chuyển</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge type="shipment" status={shipment.status} label={shipmentStatusLabels[shipment.status]} />
            <span className="text-sm text-gray-700">{shipment.carrier ?? 'Chưa có thông tin hãng vận chuyển'}</span>
            {shipment.trackingNumber && <span className="font-mono text-xs text-gray-500">{shipment.trackingNumber}</span>}
          </div>
        </div>
        <Link
          className="text-xs font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          to={routes.shipments.detail(shipment.id)}
        >
          {bookingMode === 'history' ? 'Xem lịch sử vận đơn' : shipment.status === 'FAILED' || shipment.status === 'RETURNED'
            ? 'Xem sự cố vận chuyển'
            : 'Xem chi tiết vận đơn'}
        </Link>
      </div>

      {(shipment.bookingStatus === 'UNKNOWN' || shipment.bookingStatus === 'PENDING') && (
        <div className="mt-3"><ShipmentBookingNotice status={shipment.bookingStatus} mode={bookingMode} /></div>
      )}

      {bookingMode !== 'history' && (shipment.status === 'FAILED' || shipment.status === 'RETURNED') ? (
        <p className="mt-3 rounded-md border border-warning-200 bg-warning-50 px-3 py-2 text-xs text-warning-800" role="status">
          {shipment.status === 'FAILED'
            ? 'Giao hàng thất bại. Hãy xem các mốc vận chuyển và kiểm tra kết quả với hãng.'
            : 'Hãng vận chuyển đã hoàn hàng. Hãy xem các mốc vận chuyển để biết chi tiết.'}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-1 gap-2 border-y border-gray-100 py-3 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3">
          <dt className="text-gray-500">Phí vận chuyển lúc đặt đơn</dt>
          <dd className="font-medium text-gray-800">{formatMoney(shippingFee)}</dd>
        </div>
        {shipment.estimatedCarrierCost !== null && (
          <div className="flex justify-between gap-3">
            <dt className="text-gray-500">Chi phí hãng dự kiến</dt>
            <dd className="font-medium text-gray-800">{formatMoney(shipment.estimatedCarrierCost)}</dd>
          </div>
        )}
        {shipment.carrierCost !== null && (
          <div className="flex justify-between gap-3">
            <dt className="text-gray-500">Chi phí hãng thực tế</dt>
            <dd className="font-medium text-gray-800">{formatMoney(shipment.carrierCost)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-4">
        <ShipmentEventTimeline events={shipment.events} isLoading={false} isError={false} onRetry={() => {}} />
      </div>
    </section>
  );
}
