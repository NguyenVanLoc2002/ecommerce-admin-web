import { Ban, Pencil, RefreshCw, RotateCw, SearchCheck } from 'lucide-react';
import { StatusBadge } from '@/shared/components/ui/StatusBadge';
import { Button } from '@/shared/components/ui/Button';
import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { OrderStageBadge } from '@/features/orders/components/OrderStageBadge';
import { ShipmentInfoCard } from './ShipmentInfoCard';
import { ShipmentOrderCard } from './ShipmentOrderCard';
import { ShipmentEventTimeline } from './ShipmentEventTimeline';
import type { CancellationOperation, Shipment, ShipmentOrderReference } from '../types/shipment.types';
import { allowedShipmentTransitions, bookingLabels, shipmentBookingNoticeMode, shipmentStatusLabels } from '../utils/shipmentDisplay';

interface ShipmentDetailProps {
  shipment: Shipment;
  order?: ShipmentOrderReference;
  cancellation?: CancellationOperation | null;
  canReadOrder: boolean;
  canWrite: boolean;
  canMaintain: boolean;
  cancellationUncertain: boolean;
  cancellationUnavailable: boolean;
  onEdit: () => void;
  onUpdateStatus: () => void;
  onSyncProvider: () => void;
  onCancelProvider: () => void;
  onReconcileBooking: () => void;
  providerSyncPending: boolean;
  providerCancelPending: boolean;
  bookingReconcilePending: boolean;
  actionPending: boolean;
}

export function ShipmentDetail({
  shipment, order, cancellation, canReadOrder, canWrite, canMaintain,
  cancellationUncertain, cancellationUnavailable, onEdit, onUpdateStatus,
  onSyncProvider, onCancelProvider, onReconcileBooking,
  providerSyncPending, providerCancelPending, bookingReconcilePending, actionPending,
}: ShipmentDetailProps) {
  const isProviderBacked = Boolean(shipment.carrierId && shipment.carrierProviderType && shipment.carrierProviderType !== 'MANUAL');
  const bookingNeedsReconciliation = shipment.bookingStatus === 'PENDING' || shipment.bookingStatus === 'UNKNOWN';
  const canSyncProvider = canWrite && isProviderBacked && !bookingNeedsReconciliation && Boolean(shipment.carrierShipmentId?.trim());
  const cancellationPending = cancellationUncertain || cancellation?.status === 'PENDING' || cancellation?.status === 'UNKNOWN';
  const bookingNoticeMode = shipmentBookingNoticeMode(order?.status, cancellation?.status ?? order?.adminFulfillment?.cancellationStatus, cancellationUncertain);
  const canReconcileBooking = isProviderBacked && canMaintain && bookingNeedsReconciliation && bookingNoticeMode !== 'history';
  const canRequestProviderCancellation = canMaintain && isProviderBacked && !bookingNeedsReconciliation &&
    !cancellationPending && !cancellationUnavailable && !cancellation &&
    (shipment.status === 'PENDING' || shipment.status === 'PICKING');
  const showActions = canWrite || canReconcileBooking || canRequestProviderCancellation;

  return (
    <div className="min-w-0 space-y-4">
      <dl className="grid min-w-0 grid-cols-2 gap-3 rounded-lg border border-gray-200 bg-white p-4 lg:grid-cols-4">
        <div className="min-w-0"><dt className="mb-1 text-xs text-gray-500">Đơn hàng</dt><dd><OrderStageBadge kind="order" status={order?.status} /></dd></div>
        <div className="min-w-0"><dt className="mb-1 text-xs text-gray-500">Vận đơn nội bộ</dt><dd><StatusBadge type="shipment" status={shipment.status} label={shipmentStatusLabels[shipment.status]} /></dd></div>
        <div className="min-w-0"><dt className="mb-1 text-xs text-gray-500">Trạng thái từ hãng</dt><dd className="break-all text-sm font-medium">{shipment.providerStatus ?? '—'}</dd></div>
        <div className="min-w-0"><dt className="mb-1 text-xs text-gray-500">Đặt vận đơn</dt><dd className="text-sm font-medium">{shipment.bookingStatus ? bookingLabels[shipment.bookingStatus] : '—'}</dd></div>
      </dl>
      {cancellationPending && (
        <p role="status" className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-sm text-warning-800">
          Cần xác minh kết quả hủy. Không cập nhật vận đơn thủ công hoặc gửi lại yêu cầu hủy.
          {canReadOrder && <> <Link to={routes.orders.detail(shipment.orderId)} className="underline">Mở đơn để đối soát</Link>.</>}
        </p>
      )}
      {cancellation?.status === 'REJECTED' && (
        <p role="status" className="rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800">Hãng chưa xác nhận hủy yêu cầu gần nhất.</p>
      )}
      {cancellation?.status === 'CONFIRMED' && (
        <p role="status" className="rounded-lg border border-success-200 bg-success-50 p-3 text-sm text-success-800">Yêu cầu hủy phía hãng đã được xác nhận.</p>
      )}
      {showActions && (
        <section className="rounded-lg border border-gray-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold">Thao tác vận đơn</h2>
          <div className="flex flex-wrap gap-2">
            {canWrite && (
              <Button size="sm" variant="secondary" disabled={actionPending} leftIcon={<Pencil className="h-4 w-4" />} onClick={onEdit}>Sửa chi tiết</Button>
            )}
            {canWrite && allowedShipmentTransitions(shipment.status).length > 0 && (
              <Button size="sm" disabled={actionPending || cancellationPending || cancellation?.status === 'CONFIRMED' || cancellationUnavailable} leftIcon={<RefreshCw className="h-4 w-4" />} onClick={onUpdateStatus}>Cập nhật trạng thái</Button>
            )}
            {canSyncProvider && (
              <Button size="sm" variant="secondary" leftIcon={<RotateCw className="h-4 w-4" />} onClick={onSyncProvider} isLoading={providerSyncPending} disabled={actionPending}>Đồng bộ hãng</Button>
            )}
            {canReconcileBooking && (
              <Button size="sm" variant="secondary" leftIcon={<SearchCheck className="h-4 w-4" />} onClick={onReconcileBooking} isLoading={bookingReconcilePending} disabled={actionPending}>Kiểm tra đặt vận đơn</Button>
            )}
            {canRequestProviderCancellation && (
              <Button size="sm" variant="danger" leftIcon={<Ban className="h-4 w-4" />} onClick={onCancelProvider} isLoading={providerCancelPending} disabled={actionPending}>Yêu cầu hủy phía hãng</Button>
            )}
          </div>
        </section>
      )}
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <ShipmentInfoCard shipment={shipment} order={order} bookingNoticeMode={bookingNoticeMode} />
          <section className="rounded-lg border border-gray-200 bg-white p-4">
            <h2 className="mb-4 text-sm font-semibold text-gray-900">Lịch sử vận đơn</h2>
            <ShipmentEventTimeline events={shipment.events} isLoading={false} isError={false} onRetry={onSyncProvider} />
          </section>
        </div>
        <ShipmentOrderCard shipment={shipment} canReadOrder={canReadOrder} />
      </div>
    </div>
  );
}
