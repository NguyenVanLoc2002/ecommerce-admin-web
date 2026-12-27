import { Truck, Hash, Calendar, Clock, CheckCircle2, ExternalLink } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { formatDate, formatDateTime } from '@/shared/utils/formatDate';
import { formatMoney } from '@/shared/utils/formatMoney';
import { bookingLabels, carrierProviderLabel, overrideReasonLabels, safeTrackingUrl, shipmentBookingNoticeMode, type ShipmentBookingNoticeMode } from '../utils/shipmentDisplay';
import type { Shipment, ShipmentOrderReference } from '../types/shipment.types';
import { ShipmentBookingNotice } from './ShipmentBookingNotice';

interface ShipmentInfoCardProps {
  shipment: Shipment;
  order?: ShipmentOrderReference;
  bookingNoticeMode?: ShipmentBookingNoticeMode;
}

export function ShipmentInfoCard({ shipment, order, bookingNoticeMode = shipmentBookingNoticeMode(order?.status, order?.adminFulfillment?.cancellationStatus) }: ShipmentInfoCardProps) {
  const trackingUrl = safeTrackingUrl(shipment.providerTrackingUrl);
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Truck className="h-4 w-4 text-gray-400" />
        <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">
          Theo dõi và chi phí
        </p>
      </div>

      <div className="space-y-2.5">
        {shipment.carrierId && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="ID hãng vận chuyển">
            <span className="font-mono text-xs text-gray-600">{shipment.carrierId}</span>
          </Row>
        )}

        {shipment.carrier && (
          <Row icon={<Truck className="h-4 w-4 text-gray-400" />} label="Đơn vị vận chuyển thực tế">
            <div className="space-y-1 text-right">
              <span className="text-sm font-medium text-gray-800">{shipment.carrier}</span>
              {(shipment.carrierCode || shipment.carrierProviderType) && (
                <div className="flex flex-wrap justify-end gap-1">
                  {shipment.carrierCode && <Badge variant="default">{shipment.carrierCode}</Badge>}
                  {shipment.carrierProviderType && (
                    <Badge variant="info">{carrierProviderLabel(shipment.carrierProviderType)}</Badge>
                  )}
                </div>
              )}
            </div>
          </Row>
        )}

        {shipment.trackingNumber && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Mã theo dõi">
            <span className="font-mono text-sm text-primary-600">{shipment.trackingNumber}</span>
          </Row>
        )}

        {shipment.carrierShipmentId && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Mã vận đơn phía hãng">
            <span className="font-mono text-sm text-gray-700">{shipment.carrierShipmentId}</span>
          </Row>
        )}

        {shipment.providerStatus && (
          <Row icon={<Truck className="h-4 w-4 text-gray-400" />} label="Trạng thái từ hãng">
            <Badge variant="info">{shipment.providerStatus}</Badge>
          </Row>
        )}

        {shipment.bookingStatus && (
          <Row icon={<Clock className="h-4 w-4 text-gray-400" />} label="Đặt vận đơn phía hãng">
            <Badge variant={shipment.bookingStatus === 'SUCCEEDED' || shipment.bookingStatus === 'INTERNAL_ONLY' ? 'success' : 'warning'}>
              {bookingLabels[shipment.bookingStatus]}
            </Badge>
          </Row>
        )}
        <ShipmentBookingNotice status={shipment.bookingStatus} mode={bookingNoticeMode} />

        {trackingUrl && (
          <Row icon={<ExternalLink className="h-4 w-4 text-gray-400" />} label="Liên kết theo dõi">
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-primary-600 hover:text-primary-700 hover:underline"
            >
              Mở theo dõi
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Row>
        )}

        {shipment.estimatedDeliveryDate && (
          <Row icon={<Calendar className="h-4 w-4 text-gray-400" />} label="Dự kiến giao">
            <span className="text-sm text-gray-700">{formatDate(shipment.estimatedDeliveryDate)}</span>
          </Row>
        )}

        {order && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Cước khách lúc đặt">
            <span className="text-sm tabular-nums text-gray-700">{formatMoney(order.shippingFee)}</span>
          </Row>
        )}
        {shipment.shippingFee !== null && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Cước ghi trên vận đơn">
            <span className="text-sm text-gray-700">{formatMoney(shipment.shippingFee)}</span>
          </Row>
        )}

        {shipment.estimatedCarrierCost !== null && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Chi phí hãng dự kiến">
            <span className="text-sm text-gray-700">{formatMoney(shipment.estimatedCarrierCost)}</span>
          </Row>
        )}
        {shipment.carrierCost !== null && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Chi phí hãng thực tế">
            <span className="text-sm text-gray-700">{formatMoney(shipment.carrierCost)}</span>
          </Row>
        )}
        {shipment.overrideReasonCode && (
          <Row icon={<Hash className="h-4 w-4 text-gray-400" />} label="Lý do đổi hãng">
            <div className="text-right">
              <span className="text-sm text-gray-700">{overrideReasonLabels[shipment.overrideReasonCode] ?? shipment.overrideReasonCode}</span>
              <p className="text-xs text-gray-500">
                {shipment.overrideFromCarrierId ?? 'Lúc đặt hàng'} → {shipment.overrideToCarrierId ?? 'Vận chuyển thủ công'}
              </p>
              {shipment.overrideActor && (
                <p className="text-xs text-gray-500">
                  {shipment.overrideActor}{shipment.overrideAt ? ` · ${formatDateTime(shipment.overrideAt)}` : ''}
                </p>
              )}
              {shipment.overrideNote && <p className="max-w-52 text-xs text-gray-500">{shipment.overrideNote}</p>}
            </div>
          </Row>
        )}

        {shipment.shippedAt && (
          <Row icon={<Clock className="h-4 w-4 text-gray-400" />} label="Gửi lúc">
            <span className="text-sm text-gray-700">{formatDateTime(shipment.shippedAt)}</span>
          </Row>
        )}

        {shipment.deliveredAt && (
          <Row icon={<CheckCircle2 className="h-4 w-4 text-success-500" />} label="Giao lúc">
            <span className="text-sm text-gray-700">{formatDateTime(shipment.deliveredAt)}</span>
          </Row>
        )}

        {shipment.note && (
          <div className="pt-1 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-1">Ghi chú</p>
            <p className="whitespace-pre-wrap break-words text-sm text-gray-600">{shipment.note}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Row({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3">
      <div className="flex min-w-0 items-start gap-2 [&>svg]:shrink-0">
        {icon}
        <span className="text-sm text-gray-500">{label}</span>
      </div>
      <div className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}
