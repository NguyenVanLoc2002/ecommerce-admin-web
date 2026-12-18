import { useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, PackageCheck, XCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { getPhase3AdminErrorMessage, isConcurrencyErrorCode } from '@/shared/utils/adminPhase3Errors';
import { useOrderAction } from '../hooks/useUpdateOrderStatus';
import { useCancellationOperation } from '../hooks/useCancellationOperation';
import type { CancellationOperation } from '../services/orderService';
import type { Order, OrderAction } from '../types/order.types';
import { CancelOrderModal } from './CancelOrderModal';

const ACTIONS = {
  confirm: { title: 'Xác nhận đơn hàng?', label: 'Xác nhận đơn', detail: 'Khách sẽ nhận thông báo xác nhận.', icon: CheckCircle2 },
  process: { title: 'Chuyển sang đang xử lý?', label: 'Bắt đầu xử lý', detail: 'Đơn được chuyển sang bước chuẩn bị.', icon: ArrowRight },
  deliver: { title: 'Ghi nhận đã giao?', label: 'Ghi nhận đã giao', detail: 'Chỉ xác nhận khi khách đã nhận hàng.', icon: PackageCheck },
  complete: { title: 'Hoàn tất đơn hàng?', label: 'Hoàn tất đơn', detail: 'Backend sẽ ghi nhận hoàn tất và xử lý phần tồn đang giữ theo đơn. Đây không phải thao tác hoàn tiền.', icon: CheckCircle2 },
};

const CANCEL_LABEL = { PENDING: 'Đang chờ kết quả hủy', UNKNOWN: 'Chưa xác định kết quả hủy', CONFIRMED: 'Đã xác nhận hủy', REJECTED: 'Không xác nhận hủy' };
type NoteMode = 'request' | 'reconcile-confirmed' | 'reconcile-active';
type WriteGrant = 'order.write' | 'order.write.restricted';

// Some Backend preconditions (a live stock hold and paidAt for a partial refund) are not part
// of OrderResponse. UI must not invent them; the server authorizes and validates every resubmit.
function nextAction(order: Order): Exclude<OrderAction, 'cancel'> | undefined {
  const onlinePaid = order.paymentMethod !== 'ONLINE' || order.paymentStatus === 'PAID';
  if (order.status === 'PENDING' && order.paymentMethod === 'COD') return 'confirm';
  if (order.status === 'AWAITING_PAYMENT' && order.paymentMethod === 'ONLINE' && onlinePaid) return 'confirm';
  if (order.status === 'CONFIRMED' && onlinePaid) return 'process';
  if (order.status === 'SHIPPED' && onlinePaid) return 'deliver';
  if (order.status === 'DELIVERED' && (onlinePaid || order.paymentStatus === 'PARTIALLY_REFUNDED')) return 'complete';
  return undefined;
}

function blocksOrderProgress(operation: CancellationOperation | null | undefined) {
  return operation != null && operation.status !== 'REJECTED';
}

export function OrderActionPanel({ order, refetch, canWrite, canCancel, recheckGrant, relatedActions }: {
  order: Order;
  refetch: () => void;
  canWrite: boolean;
  canCancel: boolean;
  recheckGrant: (grant: WriteGrant) => Promise<boolean>;
  relatedActions?: React.ReactNode;
}) {
  const { confirm } = useConfirmDialog();
  const orderAction = useOrderAction(order.id);
  const cancellation = useCancellationOperation(order.id);
  const [pending, setPending] = useState<OrderAction | 'reconcile' | null>(null);
  const [noteMode, setNoteMode] = useState<NoteMode | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>();
  const gate = useRef(false);
  const confirming = useRef(false);
  const operation = cancellation.data;
  const hasOngoingCancellation = operation?.status === 'PENDING' || operation?.status === 'UNKNOWN';
  const action = canWrite && !blocksOrderProgress(operation) ? nextAction(order) : undefined;
  const mayRequestCancel = canCancel && cancellation.isSuccess && !operation &&
    ['PENDING', 'AWAITING_PAYMENT', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(order.status);
  const mayReconcile = canCancel && operation?.status === 'UNKNOWN';

  function onFailure(error: unknown, fallback: string) {
    const message = error instanceof AppError
      ? getPhase3AdminErrorMessage(error, fallback)
      : fallback;
    setErrorMessage(message);
    if (!(error instanceof AppError) || error.code === 'FORBIDDEN' ||
        error.code === 'ORDER_STATUS_INVALID' || isConcurrencyErrorCode(error.code)) {
      refetch();
      void cancellation.refetch();
    }
  }

  async function withGrant(kind: OrderAction | 'reconcile', grant: WriteGrant, run: () => Promise<void>, fallback: string) {
    if (gate.current) return;
    gate.current = true;
    setPending(kind);
    setErrorMessage(undefined);
    try {
      if (!await recheckGrant(grant)) {
        setErrorMessage('Không còn quyền thực hiện thao tác này hoặc chưa xác minh được quyền.');
        return;
      }
      await run();
    } catch (error) {
      onFailure(error, fallback);
    } finally {
      gate.current = false;
      setPending(null);
    }
  }

  const handleAction = async (kind: Exclude<OrderAction, 'cancel'>) => {
    if (gate.current || confirming.current) return;
    const def = ACTIONS[kind];
    confirming.current = true;
    try {
      if (!await confirm({ title: def.title, description: `Đơn #${order.orderCode}. ${def.detail}`, confirmLabel: def.label })) return;
    } finally {
      confirming.current = false;
    }
    await withGrant(kind, 'order.write', async () => {
      const current = await cancellation.refetch();
      if (!current.isSuccess || blocksOrderProgress(current.data)) {
        setErrorMessage('Trạng thái yêu cầu hủy chưa cho phép cập nhật đơn. Hãy tải lại trước khi tiếp tục.');
        return;
      }
      await orderAction.mutateAsync({ action: kind });
      toast.success('Đã cập nhật trạng thái đơn.');
    }, 'Không thể cập nhật trạng thái đơn. Hãy kiểm tra trạng thái mới trước khi thử lại.');
  };

  async function submitNote(note: string) {
    if (!noteMode) return;
    const mode = noteMode;
    await withGrant(mode === 'request' ? 'cancel' : 'reconcile', 'order.write.restricted', async () => {
      const latest = await cancellation.refetch();
      if (!latest.isSuccess || (mode === 'request' ? latest.data != null : latest.data?.status !== 'UNKNOWN')) {
        setErrorMessage('Trạng thái yêu cầu hủy đã thay đổi. Kiểm tra kết quả hiện tại trước khi tiếp tục.');
        setNoteMode(null);
        return;
      }
      const response = mode === 'request'
        ? await orderAction.mutateAsync({ action: 'cancel', reason: note })
        : await cancellation.reconcile.mutateAsync({ confirmed: mode === 'reconcile-confirmed', note });
      if ('idempotencyKey' in response && response.status === 'CONFIRMED') {
        toast.success('Đã xác nhận hủy đơn.');
      } else if ('idempotencyKey' in response && response.status === 'REJECTED') {
        toast.warning('Không xác nhận hủy. Đơn không được đánh dấu đã hủy.');
      } else {
        toast.warning('Chưa có kết quả hủy. Không gửi lại trước khi kiểm tra.');
      }
      setNoteMode(null);
    }, 'Không nhận được kết quả thao tác hủy. Kiểm tra trạng thái trước khi thử lại.');
  }

  const responseUnknown = cancellation.isError || cancellation.isPending;
  const activeDefinition = action ? ACTIONS[action] : undefined;
  const disabled = pending != null || orderAction.isPending || cancellation.reconcile.isPending;

  return <section aria-labelledby="order-next-actions" className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
    <div className="border-b border-line px-4 py-3 sm:px-5">
      <h2 id="order-next-actions" className="text-base font-bold text-gray-900">Thao tác tiếp theo</h2>
      <p className="mt-1 text-sm text-gray-600">Các thao tác phụ thuộc vào trạng thái và quyền của bạn.</p>
    </div>
    <div className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex min-w-0 flex-wrap gap-2">
        {action && activeDefinition && <Button size="sm" onClick={() => void handleAction(action)}
          rightIcon={<activeDefinition.icon className="size-4" aria-hidden />}
          isLoading={pending === action} disabled={disabled || responseUnknown}>
          {activeDefinition.label}
        </Button>}
        {mayRequestCancel && <Button size="sm" variant="secondary" onClick={() => { setErrorMessage(undefined); setNoteMode('request'); }}
          leftIcon={<XCircle className="size-4" aria-hidden />} disabled={disabled}>Yêu cầu hủy đơn</Button>}
        {relatedActions}
        {!action && !mayRequestCancel && !relatedActions &&
          <p className="text-sm text-gray-600">Không có thao tác khả dụng cho trạng thái và quyền hiện tại.</p>}
      </div>
      {operation && <div role="status" className="space-y-2 rounded-lg border border-warning-200 bg-warning-50 p-3">
        <p className="text-sm font-semibold text-warning-900">{CANCEL_LABEL[operation.status]}</p>
        {operation.status === 'REJECTED' && <p className="text-sm text-warning-800">
          Yêu cầu hủy đã kết thúc mà không hủy đơn. Hệ thống chỉ ghi nhận một yêu cầu hủy cho mỗi đơn,
          nên không thể tạo yêu cầu mới.
        </p>}
        {operation.lastErrorCode && <p className="text-xs text-warning-800 [overflow-wrap:anywhere]">{operation.lastErrorCode}</p>}
        {mayReconcile && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="danger" disabled={disabled} onClick={() => { setErrorMessage(undefined); setNoteMode('reconcile-confirmed'); }}>Hãng xác nhận đã hủy</Button>
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => { setErrorMessage(undefined); setNoteMode('reconcile-active'); }}>Hãng xác nhận còn hoạt động</Button>
        </div>}
        {hasOngoingCancellation && <Button size="sm" variant="secondary" disabled={disabled} onClick={() => void cancellation.refetch()}>Kiểm tra lại kết quả</Button>}
      </div>}
      {cancellation.isError && <div className="rounded-lg border border-danger-200 bg-danger-50 p-3" role="alert">
        <p className="text-sm text-danger-700">Không thể tải trạng thái yêu cầu hủy.</p>
        <Button size="sm" variant="secondary" className="mt-2" onClick={() => void cancellation.refetch()}>Thử lại</Button>
      </div>}
      {errorMessage && !noteMode && <p role="alert" className="text-sm text-danger-700">{errorMessage}</p>}
    </div>
    <CancelOrderModal open={noteMode != null} mode={noteMode ?? 'request'} orderCode={order.orderCode}
      onClose={() => setNoteMode(null)} isSubmitting={pending === 'cancel' || pending === 'reconcile'}
      onSubmit={(note) => void submitNote(note)} error={errorMessage} />
  </section>;
}
