import { useState } from 'react';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { useOrder } from '../hooks/useOrder';
import type { OrderSummary } from '../types/order.types';
import type { OrderWriteGrant } from '../utils/orderActions';
import { OrderActionPanel } from './OrderActionPanel';
import { OrderStageBadge } from './OrderStageBadge';

export function OrderActionDialog({ order, canWrite, canCancel, recheckGrant, onClose }: {
  order: OrderSummary;
  canWrite: boolean;
  canCancel: boolean;
  recheckGrant: (grant: OrderWriteGrant) => Promise<boolean>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const detail = useOrder(order.id, { alwaysRefresh: true });
  const isLoading = detail.isPending || (detail.isFetching && !detail.isFetchedAfterMount);
  const errorMessage = detail.error instanceof AppError && detail.error.code === 'FORBIDDEN'
    ? 'Bạn không có quyền xem đơn hàng này.'
    : 'Không thể tải đơn hàng. Hãy thử lại.';

  return <Modal open onClose={onClose} closeDisabled={busy} closeOnBackdropClick={false} size="lg"
    title="Cập nhật đơn" description={`Đơn #${order.orderCode}`}>
    {isLoading ? <p role="status" className="text-sm text-gray-600">Đang tải đơn hàng…</p>
      : detail.isError || !detail.data ? <ErrorCard message={errorMessage} onRetry={() => void detail.refetch()} />
      : <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 rounded-lg border border-line bg-gray-50 px-3 py-3 text-sm">
            <div>
              <dt className="text-gray-600">Trạng thái đơn</dt>
              <dd className="mt-1"><OrderStageBadge kind="order" status={detail.data.status} /></dd>
            </div>
            <div>
              <dt className="text-gray-600">Thanh toán</dt>
              <dd className="mt-1"><OrderStageBadge kind="payment" status={detail.data.paymentStatus}
                paymentMethod={detail.data.paymentMethod} /></dd>
            </div>
          </dl>
          <OrderActionPanel order={detail.data} refetch={() => void detail.refetch()}
            canWrite={canWrite} canCancel={canCancel} recheckGrant={recheckGrant} onBusyChange={setBusy} />
        </div>}
  </Modal>;
}
