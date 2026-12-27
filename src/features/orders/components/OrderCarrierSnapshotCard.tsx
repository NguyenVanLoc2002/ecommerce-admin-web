import { Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { formatMoney } from '@/shared/utils/formatMoney';
import { carrierProviderLabel, shipmentBookingNoticeMode } from '@/features/shipments/utils/shipmentDisplay';
import { getOrderShipmentEligibilityMessage } from '@/shared/utils/orderShipmentEligibility';
import { routes } from '@/constants/routes';
import type { Order } from '../types/order.types';

interface OrderCarrierSnapshotCardProps {
  order: Order;
  onCreateShipment: () => void;
  canCreateShipment?: boolean;
  canReadShipments?: boolean;
}

export function OrderCarrierSnapshotCard({
  order,
  onCreateShipment,
  canCreateShipment = true,
  canReadShipments = true,
}: OrderCarrierSnapshotCardProps) {
  const hasSnapshot = Boolean(order.carrierId || order.carrierName);
  const eligibilityMessage = getOrderShipmentEligibilityMessage(order);
  const history = shipmentBookingNoticeMode(order.status, order.adminFulfillment?.cancellationStatus) === 'history';
  const showCreate = canCreateShipment && !history;

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Truck className="h-4 w-4 text-gray-400" />
        <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
          Hãng vận chuyển lúc mua
        </p>
      </div>

      {hasSnapshot ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              {order.carrierName ?? 'Đã chọn khi đặt đơn'}
            </span>
            {order.carrierCode && <Badge variant="default">{order.carrierCode}</Badge>}
            {order.carrierProviderType && (
              <Badge variant="info">{carrierProviderLabel(order.carrierProviderType)}</Badge>
            )}
          </div>
          <div className="space-y-1 text-sm text-gray-600">
            {order.carrierId && (
              <p>
                Mã hãng: <span className="font-mono text-xs">{order.carrierId}</span>
              </p>
            )}
            <p>Phí vận chuyển: {formatMoney(order.shippingFee)}</p>
          </div>
          <p className="text-xs text-gray-500">
            {history ? 'Thông tin hãng lúc mua được giữ để đối chiếu.' : 'Nếu không chọn hãng khác, hệ thống có thể dùng hãng đã lưu lúc đặt đơn.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">
            Chưa lưu thông tin hãng vận chuyển lúc đặt đơn.
          </p>
          {!history && <p className="text-xs text-gray-500">
            Nếu đơn đủ điều kiện tạo vận đơn, hãy chọn hãng đã cấu hình hoặc nhập tên hãng thủ công.
          </p>}
        </div>
      )}

      {showCreate && <Button className="w-full" onClick={onCreateShipment} disabled={Boolean(eligibilityMessage)}>
        {hasSnapshot ? 'Tạo vận đơn với hãng lúc mua' : 'Tạo vận đơn'}
      </Button>}
      {showCreate && eligibilityMessage && <p className="text-xs text-warning-700" role="status">{eligibilityMessage}</p>}
      {canReadShipments && <Link
        className="block text-center text-xs font-medium text-primary-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        to={`${routes.shipments.list}?orderId=${encodeURIComponent(String(order.id))}`}
      >
        {history ? 'Xem vận đơn liên quan' : 'Tác nghiệp vận đơn'}
      </Link>}
    </div>
  );
}
