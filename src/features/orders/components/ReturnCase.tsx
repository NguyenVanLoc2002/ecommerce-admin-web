import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { queryKeys } from '@/constants/queryKeys';
import { routes } from '@/constants/routes';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { AppError } from '@/shared/types/api.types';
import { RETURN_POLICY_LABELS, isReturnPolicy } from '@/shared/types/returnPolicy';
import { formatDateTime } from '@/shared/utils/formatDate';
import { orderService } from '../services/orderService';
import { getReturnDetail, type OrderReturn, type ReturnDetail } from '../services/orderReturnService';
import type { Order } from '../types/order.types';
import { ReturnOperations } from './ReturnOperations';
import { isReturnClosed, returnError, returnLineName, returnReasonLabel, returnStatusLabels, returnStatusVariant, type ReturnOrderItemSnapshot } from './returnDisplay';

interface ReturnCaseProps {
  entry: OrderReturn;
  inlineOrderItems?: ReturnOrderItemSnapshot[];
  matchedOrder?: Order;
  canWrite: boolean;
  canReadOrder: boolean;
  canReadPayment: boolean;
  onForbidden: () => void;
}

export function ReturnCase({
  entry, inlineOrderItems, matchedOrder, canWrite, canReadOrder, canReadPayment, onForbidden,
}: ReturnCaseProps) {
  const original = useQuery({
    queryKey: queryKeys.orders.detail(entry.orderId),
    queryFn: () => orderService.getById(entry.orderId),
    enabled: canReadOrder && !inlineOrderItems && !matchedOrder,
    staleTime: 60_000,
    retry: false,
  });
  const details = useQuery({
    queryKey: queryKeys.orders.returnDetail(entry.id),
    queryFn: () => getReturnDetail(entry),
    retry: false,
    gcTime: 0,
  });

  const detailDenied = details.error instanceof AppError && details.error.code === 'FORBIDDEN';
  const orderDenied = original.error instanceof AppError && original.error.code === 'FORBIDDEN';

  useEffect(() => {
    if (detailDenied || orderDenied) onForbidden();
  }, [detailDenied, orderDenied, onForbidden]);

  if (details.isPending) return <p role="status" className="p-3 text-sm text-muted">Đang tải chi tiết đổi trả…</p>;
  if (details.isError) return <ErrorCard message={returnError(details.error)} onRetry={() => void details.refetch()} />;

  const order = canReadOrder ? matchedOrder ?? (original.isSuccess ? original.data : undefined) : undefined;
  const snapshots = new Map<string, ReturnOrderItemSnapshot>(
    (canReadOrder ? inlineOrderItems ?? order?.items : undefined)?.map((item) => [String(item.id), item]),
  );
  const { request, receipt, inspection } = details.data;

  return (
    <article className="min-w-0 space-y-4 rounded-xl border border-line bg-surface p-3 sm:p-4" aria-label="Chi tiết hồ sơ đổi trả">
      <header className="min-w-0 space-y-2 border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="min-w-0 text-base font-semibold text-ink">Hồ sơ đổi trả</h3>
          <Badge variant={returnStatusVariant(request.status)} dot>{returnStatusLabels[request.status] ?? 'Trạng thái chưa xác định'}</Badge>
        </div>
        <p className="text-xs text-muted [overflow-wrap:anywhere]">Mã hồ sơ: {request.id} · Gửi lúc {formatDateTime(request.createdAt)}</p>
        <div className="grid min-w-0 gap-2 text-sm sm:grid-cols-2">
          <p className="[overflow-wrap:anywhere]"><span className="text-muted">Lý do: </span>{returnReasonLabel(request.reason)}</p>
          {canReadOrder && !inlineOrderItems && (!original.isError || order) && (
            <Link className="inline-flex w-fit max-w-full items-start gap-1 font-medium text-primary-700 hover:underline"
              to={routes.orders.detail(request.orderId)}>
              <span className="[overflow-wrap:anywhere]">{order?.orderCode ? `Mở đơn #${order.orderCode}` : 'Xem đơn hàng gốc'}</span>
              <ArrowUpRight className="mt-0.5 size-4 shrink-0" aria-hidden />
            </Link>
          )}
        </div>
        {request.note && <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]"><span className="text-muted">Ghi chú của khách: </span>{request.note}</p>}
      </header>
      <section aria-label="Sản phẩm trong yêu cầu" className="min-w-0 space-y-2">
        <h4 className="font-semibold text-ink">Sản phẩm trong yêu cầu</h4>
        {canReadOrder && !inlineOrderItems && !matchedOrder && original.isPending && (
          <p role="status" className="text-sm text-muted">Đang tải sản phẩm từ đơn gốc…</p>
        )}
        {canReadOrder && !inlineOrderItems && !matchedOrder && original.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            <span>Không xem được sản phẩm từ đơn gốc.</span>
            <Button type="button" size="sm" variant="secondary" onClick={() => void original.refetch()}>Tải lại đơn gốc</Button>
          </div>
        )}
        {!canReadOrder && <p className="text-sm text-muted">Cần quyền đọc đơn hàng để xem sản phẩm và chính sách lúc mua.</p>}
        <ul className="divide-y divide-line rounded-lg border border-line">
          {request.items.map((line, index) => (
            <ReturnCaseLine key={line.orderItemId} line={line} index={index} snapshots={snapshots} detail={details.data} />
          ))}
        </ul>
        <p className="text-xs text-muted">Số lượng đang xử lý và hoàn tất chỉ thuộc hồ sơ này. API quản trị chưa cung cấp tổng theo đơn, số lượng còn lại hoặc số lượng đủ điều kiện theo chính sách và thời hạn.</p>
      </section>
      <ReturnOperations detail={details.data} canWrite={canWrite} canReadOrder={canReadOrder}
        canReadPayment={canReadPayment} snapshots={snapshots} onForbidden={onForbidden} />
      <section className="space-y-2 rounded-lg border border-line p-3" aria-label="Lịch sử xử lý">
        <h4 className="font-semibold text-ink">Lịch sử xử lý</h4>
        <ul className="space-y-1.5 text-sm">
          <li>Tạo yêu cầu · {formatDateTime(request.createdAt)}</li>
          {receipt && <li>Đã ghi nhận biên nhận hàng</li>}
          {inspection && <li>Đã ghi nhận kết quả kiểm hàng</li>}
          <li>Trạng thái hiện tại: {returnStatusLabels[request.status]}</li>
        </ul>
        <p className="text-xs text-muted">Đây là các mốc có dữ liệu trong hồ sơ; API quản trị chưa cung cấp nhật ký đầy đủ, người thực hiện hoặc lý do quyết định.</p>
      </section>
    </article>
  );
}

interface ReturnCaseLineProps {
  line: OrderReturn['items'][number];
  index: number;
  snapshots: ReadonlyMap<string, ReturnOrderItemSnapshot>;
  detail: ReturnDetail;
}

function ReturnCaseLine({ line, index, snapshots, detail }: ReturnCaseLineProps) {
  const { request, receipt } = detail;
  const snapshot = snapshots.get(line.orderItemId);
  const receiptQuantity = receipt ? receipt.items.find((item) => item.orderItemId === line.orderItemId)?.quantity ?? 0 : undefined;
  const active = isReturnClosed(request.status) ? 'Không áp dụng' : receiptQuantity ?? line.quantity;
  const complete = request.status === 'COMPLETED' ? receiptQuantity ?? 'Chưa có dữ liệu' : 'Không áp dụng';

  return (
    <li className="min-w-0 space-y-2 p-3 text-sm [overflow-wrap:anywhere]">
      <p className="font-semibold text-ink">{returnLineName(snapshot, index)}</p>
      {snapshot && (snapshot.variantName || snapshot.sku) && (
        <p className="text-xs text-muted">{[snapshot.variantName, snapshot.sku ? `SKU ${snapshot.sku}` : null].filter(Boolean).join(' · ')}</p>
      )}
      <p>Số lượng yêu cầu: {line.quantity.toLocaleString('vi-VN')}</p>
      <dl className="grid min-w-0 grid-cols-2 gap-2 text-xs sm:grid-cols-3">
        <div><dt className="text-muted">Đã mua</dt><dd className="mt-1 font-medium">{snapshot?.quantity.toLocaleString('vi-VN') ?? 'Chưa có dữ liệu'}</dd></div>
        <div><dt className="text-muted">Đang xử lý</dt><dd className="mt-1 font-medium">{typeof active === 'number' ? active.toLocaleString('vi-VN') : active}</dd></div>
        <div><dt className="text-muted">Đã nhận trong hồ sơ hoàn tất</dt><dd className="mt-1 font-medium">{typeof complete === 'number' ? complete.toLocaleString('vi-VN') : complete}</dd></div>
      </dl>
      <dl className="grid min-w-0 gap-2 border-t border-line pt-2 text-xs min-[375px]:grid-cols-2">
        <div><dt className="font-medium text-muted">Chính sách lúc mua: </dt><dd className="mt-1">{isReturnPolicy(snapshot?.returnPolicySnapshot)
          ? RETURN_POLICY_LABELS[snapshot.returnPolicySnapshot] : 'Không có dữ liệu'}</dd></div>
        <div><dt className="font-medium text-muted">Chính sách hiệu lực hiện tại: </dt><dd className="mt-1">API quản trị chưa cung cấp</dd></div>
      </dl>
    </li>
  );
}
