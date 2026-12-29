import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { cn } from '@/shared/utils/cn';
import { ReturnCase } from './ReturnCase';
import { useOrderReturns } from '../hooks/useOrderReturns';
import { orderService } from '../services/orderService';
import type { OrderReturn } from '../services/orderReturnService';
import { returnError, returnReasonLabel, returnStatusLabels, returnStatusVariant, type ReturnOrderItemSnapshot } from './returnDisplay';

interface OrderReturnsProps {
  orderId?: string;
  filterOrderId?: string;
  filterOrderCode?: string;
  initialReturnId?: string;
  orderItems?: ReturnOrderItemSnapshot[];
  status?: Parameters<typeof useOrderReturns>[0]['status'];
  page: number;
  onPageChange: (page: number) => void;
  queueControls?: (canReadOrder: boolean) => ReactNode;
}

const desktopQuery = '(min-width: 1024px)';

function useDesktopReturnCase() {
  const [desktop, setDesktop] = useState(() => window.matchMedia?.(desktopQuery).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(desktopQuery);
    if (!media) return;
    function update() { setDesktop(media?.matches ?? false); }
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}

export function OrderReturns({
  orderId, filterOrderId, filterOrderCode, initialReturnId, orderItems, status, page, onPageChange, queueControls,
}: OrderReturnsProps) {
  const permission = useStaffSessionPermissions();
  const allowed = (code: string) => Boolean(permission.isSuccess && permission.data.active
    && permission.data.permissions.some((candidate) => candidate.code === code && candidate.allowed));
  const canRead = allowed('return.read');
  const canWrite = allowed('return.write');
  const canReadOrder = allowed('order.read');
  const canReadPayment = allowed('payment.read');
  const desktop = useDesktopReturnCase();
  const workbench = Boolean(queueControls);
  const scopeKey = JSON.stringify([orderId, filterOrderId, filterOrderCode, initialReturnId, status, page]);
  const [selection, setSelection] = useState<{ scope: string; entry: OrderReturn }>();
  const [drawerOpen, setDrawerOpen] = useState(Boolean(initialReturnId));
  const code = filterOrderId ? undefined : filterOrderCode;
  const codeMatch = useQuery({
    queryKey: [...queryKeys.orders.all, 'return-order-code', code],
    queryFn: ({ signal }) => orderService.getByCode(code ?? '', signal),
    enabled: canRead && canReadOrder && Boolean(code),
    retry: false,
  });
  const matchingOrder = code && canReadOrder && codeMatch.isSuccess ? codeMatch.data : undefined;
  const returns = useOrderReturns({ orderId: orderId ?? filterOrderId ?? matchingOrder?.id, status, page },
    canRead && (!code || Boolean(matchingOrder?.id)));
  const { error: readError } = returns;
  const readDenied = readError instanceof AppError && readError.code === 'FORBIDDEN';
  const { refetch: recheckPermissions } = permission;
  const refreshPermissions = useCallback(() => { void recheckPermissions(); }, [recheckPermissions]);
  useEffect(() => {
    if (readDenied) refreshPermissions();
  }, [readDenied, refreshPermissions]);
  const items = returns.isSuccess ? returns.data.items : undefined;
  const [dismissed, setDismissed] = useState<string>();
  const savedSelection = selection?.scope === scopeKey ? selection.entry : undefined;

  useEffect(() => {
    if (!items || savedSelection || dismissed === scopeKey) return;
    const candidate = initialReturnId
      ? items.find((entry) => entry.id === initialReturnId)
      : workbench && desktop ? items[0] : undefined;
    if (candidate) setSelection({ scope: scopeKey, entry: candidate });
  }, [desktop, dismissed, initialReturnId, items, savedSelection, scopeKey, workbench]);

  if (permission.isPending) return <p role="status">Đang kiểm tra quyền đọc đổi trả…</p>;
  if (permission.isError) return <ErrorCard message="Không xác minh được quyền đổi trả." onRetry={() => void permission.refetch()} />;
  if (!canRead) return <p role="status">Bạn không có quyền xem yêu cầu đổi trả.</p>;

  if (readDenied) return <p role="alert">Bạn không còn quyền xem yêu cầu đổi trả.</p>;

  // Keep the active profile open if a decision moves it out of a filtered
  // list. The detail query, not the previous list row, drives all actions.
  const selected = items ? items.find((entry) => entry.id === savedSelection?.id) ?? savedSelection : undefined;
  const close = () => {
    setDrawerOpen(false);
    setSelection(undefined);
    setDismissed(scopeKey);
  };
  const select = (entry: OrderReturn) => {
    setSelection({ scope: scopeKey, entry });
    setDrawerOpen(true);
  };
  const body = selected && (
    <ReturnCase
      key={selected.id}
      entry={selected}
      inlineOrderItems={orderId ? orderItems : undefined}
      matchedOrder={matchingOrder?.id === selected.orderId ? matchingOrder : undefined}
      canWrite={canWrite}
      canReadOrder={canReadOrder}
      canReadPayment={canReadPayment}
      onForbidden={refreshPermissions}
    />
  );

  let queueBody: ReactNode;
  if (code && !canReadOrder) {
    queueBody = <p role="status">Cần quyền đọc đơn hàng để tra theo mã đơn. Xóa mã để xem lại hàng đợi.</p>;
  } else if (code && codeMatch.isPending) {
    queueBody = <p role="status">Đang tra mã đơn…</p>;
  } else if (code && codeMatch.isError) {
    queueBody = codeMatch.error instanceof AppError && codeMatch.error.code === 'ORDER_NOT_FOUND'
      ? <p role="status">Không tìm thấy đơn theo mã đã nhập.</p>
      : <ErrorCard message="Không tra được mã đơn." onRetry={() => void codeMatch.refetch()} />;
  } else if (returns.isPending) {
    queueBody = <p role="status">Đang tải yêu cầu đổi trả…</p>;
  } else if (returns.isError) {
    queueBody = <ErrorCard message={returnError(returns.error)} onRetry={() => void returns.refetch()} />;
  } else {
    const { data } = returns;
    queueBody = (
      <>
        {!data.items.length && <p role="status" className="text-sm text-muted">Không có yêu cầu đổi trả phù hợp.</p>}
        {initialReturnId && !selected && data.items.length > 0 && !data.items.some((entry) => entry.id === initialReturnId)
          && <p role="status" className="text-sm text-muted">Hồ sơ trong liên kết không nằm trên trang hoặc bộ lọc hiện tại.</p>}
        {data.items.length > 0 && (
          <ul className={cn(workbench ? 'space-y-2' : 'divide-y divide-gray-200')}>
            {data.items.map((entry) => {
              const isSelected = selected?.id === entry.id;
              return (
                <li key={entry.id} className={cn('min-w-0 space-y-2 p-3',
                  workbench && 'rounded-lg border border-line',
                  isSelected && workbench && 'border-primary-300 bg-primary-50/60')}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge variant={returnStatusVariant(entry.status)} dot>{returnStatusLabels[entry.status] ?? 'Trạng thái chưa xác định'}</Badge>
                    <span className="text-xs text-muted">{formatDateTime(entry.createdAt)}</span>
                  </div>
                  <p className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{returnReasonLabel(entry.reason)}</p>
                  {!orderId && <p className="text-xs text-muted [overflow-wrap:anywhere]">
                    {matchingOrder?.id === entry.orderId ? `Mã đơn: ${matchingOrder.orderCode}` : `ID đơn: ${entry.orderId}`}
                  </p>}
                  <p className="text-xs text-muted [overflow-wrap:anywhere]">Mã hồ sơ: {entry.id}</p>
                  <Button type="button" variant={isSelected ? 'primary' : 'secondary'} size="sm"
                    aria-expanded={isSelected && (desktop || drawerOpen)}
                    onClick={() => select(entry)}>
                    Xem hồ sơ
                  </Button>
                  {!workbench && desktop && isSelected && body}
                </li>
              );
            })}
          </ul>
        )}
        {(data.hasPrevious || data.hasNext || page > 0) && (
          <nav aria-label="Phân trang đổi trả" className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="w-full text-xs text-muted">Trang {page + 1} · {data.totalItems.toLocaleString('vi-VN')} hồ sơ</span>
            <Button type="button" variant="secondary" size="sm" disabled={page === 0} onClick={() => onPageChange(Math.max(0, page - 1))}>Trang trước</Button>
            <Button type="button" variant="secondary" size="sm" disabled={!data.hasNext} onClick={() => onPageChange(page + 1)}>Trang sau</Button>
          </nav>
        )}
      </>
    );
  }

  return (
    <div className={cn('min-w-0', workbench && 'grid items-start gap-4 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2.35fr)]')}>
      {workbench ? (
        <section aria-label="Hàng đợi yêu cầu" className="min-w-0 space-y-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
          <div>
            <h2 className="font-semibold text-ink">Hàng đợi yêu cầu</h2>
            {returns.isSuccess && <p className="mt-1 text-xs text-muted">{returns.data.totalItems.toLocaleString('vi-VN')} hồ sơ</p>}
          </div>
          {queueControls?.(canReadOrder)}
          {queueBody}
        </section>
      ) : queueBody}
      {workbench && desktop && (selected ? (
        <div className="min-w-0 space-y-2">
          <Button type="button" size="sm" variant="secondary" onClick={close}>Đóng hồ sơ</Button>
          {body}
        </div>
      ) : (
        <section aria-label="Hồ sơ đổi trả" className="min-w-0 rounded-xl border border-line bg-surface p-4">
          <h2 className="font-semibold">Chi tiết hồ sơ</h2>
          <p className="mt-2 text-sm text-muted">Chọn một yêu cầu trong hàng đợi để xem chi tiết.</p>
        </section>
      ))}
      {!workbench && desktop && selected && !items?.some((entry) => entry.id === selected.id) && body}
      {!desktop && drawerOpen && selected && (
        <Drawer open onClose={close} title="Hồ sơ đổi trả" size="lg"
          footer={<Button type="button" variant="secondary" onClick={close}>Đóng hồ sơ</Button>}>
          {body}
        </Drawer>
      )}
    </div>
  );
}
