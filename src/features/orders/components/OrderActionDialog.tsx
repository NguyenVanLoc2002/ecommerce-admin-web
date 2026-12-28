import { useState } from 'react';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Modal } from '@/shared/components/ui/Modal';
import { AppError } from '@/shared/types/api.types';
import { useOrder } from '../hooks/useOrder';
import type { OrderSummary } from '../types/order.types';
import type { OrderActionMode, OrderWriteGrant } from '../utils/orderActions';
import { OrderActionPanel } from './OrderActionPanel';

export function OrderActionDialog({ selection, canWrite, canCancel, recheckGrant, onClose }: {
  selection: { order: OrderSummary; mode: OrderActionMode };
  canWrite: boolean;
  canCancel: boolean;
  recheckGrant: (grant: OrderWriteGrant) => Promise<boolean>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const { order, mode } = selection;
  const detail = useOrder(String(order.id), { alwaysRefresh: true });
  const isLoading = detail.isPending || (detail.isFetching && !detail.isFetchedAfterMount);
  const errorMessage = detail.error instanceof AppError && detail.error.code === 'FORBIDDEN'
    ? 'Bạn không có quyền xem đơn hàng này.'
    : 'Không thể tải đơn hàng. Hãy thử lại.';

  return <Modal open onClose={onClose} closeDisabled={busy} closeOnBackdropClick={false} size="lg"
    title={mode === 'status' ? 'Cập nhật trạng thái đơn' : 'Xử lý hủy đơn'}
    description={`Đơn #${order.orderCode}`}>
    {isLoading ? <p role="status" className="text-sm text-gray-600">Đang tải đơn hàng…</p>
      : detail.isError || !detail.data ? <ErrorCard message={errorMessage} onRetry={() => void detail.refetch()} />
      : <OrderActionPanel order={detail.data} refetch={() => void detail.refetch()}
          canWrite={mode === 'status' && canWrite} canCancel={mode === 'cancellation' && canCancel}
          recheckGrant={recheckGrant} onBusyChange={setBusy} />}
  </Modal>;
}
