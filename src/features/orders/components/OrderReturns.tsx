import { useState } from 'react';
import { Link } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { formatDateTime } from '@/shared/utils/formatDate';
import { RETURN_POLICY_LABELS, isReturnPolicy } from '@/shared/types/returnPolicy';
import { ReturnOperations } from './ReturnOperations';
import { useOrderReturns } from '../hooks/useOrderReturns';
import { returnError, returnReasonLabel, returnStatusLabels, type ReturnOrderItemSnapshot } from './returnDisplay';

interface OrderReturnsProps {
  orderId?: string;
  filterOrderId?: string;
  orderItems?: ReturnOrderItemSnapshot[];
  status?: Parameters<typeof useOrderReturns>[0]['status'];
  page: number;
  onPageChange: (page: number) => void;
}

export function OrderReturns({ orderId, filterOrderId, orderItems, status, page, onPageChange }: OrderReturnsProps) {
  const permission = useStaffSessionPermissions();
  const allowed = (code: string) => Boolean(permission.isSuccess && permission.data.active
    && permission.data.permissions.some((candidate) => candidate.code === code && candidate.allowed));
  const canRead = allowed('return.read');
  const canWrite = allowed('return.write');
  const canReadOrder = allowed('order.read');
  const [selectedId, setSelectedId] = useState<string>();
  const returns = useOrderReturns({ orderId: orderId ?? filterOrderId, status, page }, canRead);
  const snapshots = new Map(orderItems?.map((item) => [String(item.id), item]));

  if (permission.isPending) return <p role="status">Đang kiểm tra quyền đọc đổi trả…</p>;
  if (permission.isError) {
    return <ErrorCard message="Không xác minh được quyền đổi trả." onRetry={() => void permission.refetch()} />;
  }
  if (!canRead) return <p role="status">Bạn không có quyền xem yêu cầu đổi trả.</p>;

  const { data, isPending, isError, error, refetch } = returns;
  if (isPending) return <p role="status">Đang tải yêu cầu đổi trả…</p>;
  if (isError) return <ErrorCard message={returnError(error)} onRetry={() => void refetch()} />;
  if (!data.items.length && page === 0) return <p>Không có yêu cầu đổi trả phù hợp.</p>;

  const selected = data.items.find((entry) => entry.id === selectedId);
  const close = () => setSelectedId(undefined);

  return (
    <>
      <ul className="divide-y divide-gray-200">
        {data.items.map((entry) => (
          <li key={entry.id} className="grid min-w-0 gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={entry.status === 'COMPLETED' ? 'success'
                  : entry.status === 'REJECTED' ? 'danger' : entry.status === 'CANCELLED' ? 'default' : 'primary'} dot>
                  {returnStatusLabels[entry.status] ?? entry.status}
                </Badge>
                <span className="text-sm text-gray-600">{formatDateTime(entry.createdAt)}</span>
              </div>
              <p className="text-sm font-medium">{returnReasonLabel(entry.reason)}</p>
              <p className="text-xs text-gray-700 [overflow-wrap:anywhere]">Mã hồ sơ: {entry.id}</p>
              {!orderId && <p className="text-xs text-gray-700 [overflow-wrap:anywhere]">Mã đơn: {entry.orderId}</p>}
            </div>
            <Button variant="secondary" className="justify-self-start self-start" onClick={() => setSelectedId(entry.id)}>
              Xem hồ sơ
            </Button>
          </li>
        ))}
      </ul>
      {(data.hasPrevious || data.hasNext || page > 0) && (
        <nav aria-label="Phân trang đổi trả" className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button variant="secondary" disabled={!data.hasPrevious && page === 0} onClick={() => onPageChange(Math.max(0, page - 1))}>Trang trước</Button>
          <span className="text-sm">Trang {page + 1} · {data.totalItems.toLocaleString('vi-VN')} hồ sơ</span>
          <Button variant="secondary" disabled={!data.hasNext} onClick={() => onPageChange(page + 1)}>Trang sau</Button>
        </nav>
      )}
      {selected && (
        <Drawer open onClose={close} title="Hồ sơ đổi trả" description="Dữ liệu từ đơn hàng và hồ sơ đã lưu." size="lg"
          footer={<Button variant="secondary" onClick={close}>Đóng hồ sơ</Button>}>
          <div className="min-w-0 space-y-4">
            <section aria-label="Thông tin yêu cầu" className="space-y-2">
              <h3 className="font-semibold">{returnReasonLabel(selected.reason)}</h3>
              <p className="text-sm text-gray-600">Gửi yêu cầu lúc {formatDateTime(selected.createdAt)}</p>
              {selected.note && <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{selected.note}</p>}
              {!orderId && canReadOrder && (
                <Link className="inline-block text-sm text-primary-700 underline" to={routes.orders.detail(selected.orderId)}>
                  Xem đơn hàng gốc
                </Link>
              )}
            </section>
            <section aria-label="Sản phẩm trong yêu cầu">
              <h3 className="mb-2 font-semibold">Sản phẩm trong yêu cầu</h3>
              <ul className="divide-y rounded-md border px-3">
                {selected.items.map((item) => {
                  const snapshot = snapshots.get(item.orderItemId);
                  return (
                    <li key={item.orderItemId} className="space-y-1 py-2 text-sm [overflow-wrap:anywhere]">
                      <p className="font-medium">{snapshot?.productName || item.orderItemId}</p>
                      {snapshot && <p>{snapshot.variantName} · SKU {snapshot.sku} · Đã mua {snapshot.quantity.toLocaleString('vi-VN')}</p>}
                      {snapshot && <p>Chính sách lúc mua: {isReturnPolicy(snapshot.returnPolicySnapshot)
                        ? RETURN_POLICY_LABELS[snapshot.returnPolicySnapshot] : 'Không có dữ liệu'}</p>}
                      <p>Số lượng yêu cầu: {item.quantity.toLocaleString('vi-VN')}</p>
                    </li>
                  );
                })}
              </ul>
            </section>
            <ReturnOperations key={selected.id} entry={selected} canWrite={canWrite} canReadOrder={canReadOrder}
              canReadPayment={allowed('payment.read')} snapshots={snapshots} onForbidden={() => void permission.refetch()} />
          </div>
        </Drawer>
      )}
    </>
  );
}
