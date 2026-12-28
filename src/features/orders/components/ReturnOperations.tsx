import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { ReturnRefundSettlement } from './ReturnRefundSettlement';
import { ReturnExchangePanel } from './ReturnExchangePanel';
import { ReturnDecisionForm } from './ReturnDecisionForm';
import { ReturnDocumentsPanel } from './ReturnDocumentsPanel';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { AppError } from '@/shared/types/api.types';
import { submitReturnHandling, type ReturnDetail, type ReturnHandlingRequest } from '../services/orderReturnService';
import { isReturnClosed, returnError, returnLineName, returnStatusLabels, type ReturnOrderItemSnapshot } from './returnDisplay';

interface ReturnOperationsProps {
  detail: ReturnDetail;
  canWrite: boolean;
  canReadOrder: boolean;
  canReadPayment: boolean;
  snapshots: ReadonlyMap<string, ReturnOrderItemSnapshot>;
  onForbidden: () => void;
}

export function ReturnOperations({ detail, canWrite, canReadOrder, canReadPayment, snapshots, onForbidden }: ReturnOperationsProps) {
  const { request, receipt, inspection, refund } = detail;
  const queryClient = useQueryClient();
  const detailKey = queryKeys.orders.returnDetail(request.id);
  const { confirm } = useConfirmDialog();
  const [validation, setValidation] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [decisionFailure, setDecisionFailure] = useState('');
  const inFlight = useRef(false);
  const attempt = useRef<{ fingerprint: string; key: string }>();
  const mutation = useMutation({
    mutationFn: ({ action, body, key }: {
      action: 'receive' | 'inspect' | 'refund'; body?: ReturnHandlingRequest; key: string;
    }) => submitReturnHandling(request, action, body, key),
    onError: (error) => { if (error instanceof AppError && error.code === 'FORBIDDEN') onForbidden(); },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: detailKey }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnLists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all }),
      ]);
    },
  });

  const writable = canWrite && !isReturnClosed(request.status);
  const isInspection = request.status === 'RECEIVED' && receipt !== null;
  const canReceive = request.status === 'APPROVED';
  const exchangeBlocksRefund = detail.exchanges?.some((exchange) =>
    exchange.status === 'RESERVED' || exchange.status === 'REPLACEMENT_CREATED');
  const lines = isInspection ? receipt.items : request.items;

  async function submit(action: 'receive' | 'inspect' | 'refund', body?: ReturnHandlingRequest) {
    if (!writable || inFlight.current) return;
    inFlight.current = true;
    setReviewing(true);
    try {
      const actionLabel = action === 'receive' ? 'Ghi nhận đã nhận hàng'
        : action === 'inspect' ? 'Ghi nhận kết quả kiểm hàng' : 'Chuẩn bị khoản hoàn tiền';
      const reviewed = await confirm({
        title: `${actionLabel}?`,
        description: body
          ? `Số lượng: ${body.items.reduce((sum, line) => sum + line.quantity, 0)}. Nhập lại kho: ${body.items.reduce((sum, line) => sum + line.restock, 0)}.`
          : 'Thao tác này chỉ chuẩn bị khoản hoàn; chưa xác nhận đã chuyển tiền.',
        confirmLabel: 'Xác nhận',
      });
      if (!reviewed) return;
      const fingerprint = JSON.stringify([action, body]);
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() };
      await mutation.mutateAsync({ action, body, key: attempt.current.key }).catch(() => undefined);
    } finally {
      inFlight.current = false;
      setReviewing(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const invalid = lines.some((line) => {
      const value = Number(form.get(line.orderItemId));
      return !Number.isInteger(value) || value < 0 || value > line.quantity;
    });
    const items = lines.map((line) => {
      const value = Number(form.get(line.orderItemId));
      return { orderItemId: line.orderItemId, quantity: isInspection ? line.quantity : value,
        restock: isInspection ? value : 0, damaged: isInspection ? line.quantity - value : 0 };
    }).filter((line) => line.quantity > 0);
    const hasRestock = items.some((line) => line.restock > 0);
    const warehouseId = String(form.get('warehouseId') ?? '').trim();
    const note = String(form.get('note') ?? '').trim();
    if (invalid || !items.length || !note || (hasRestock && !warehouseId)) {
      setValidation('Nhập lý do và số lượng trong giới hạn. Cần mã kho nếu nhập lại tồn.');
      return;
    }
    setValidation('');
    const carrier = String(form.get('carrier') ?? '').trim();
    const trackingNumber = String(form.get('trackingNumber') ?? '').trim();
    void submit(isInspection ? 'inspect' : 'receive', {
      note, items, warehouseId: hasRestock ? warehouseId : undefined,
      carrier: carrier || undefined, trackingNumber: trackingNumber || undefined,
    });
  }

  return (
    <div className="min-w-0 space-y-4 rounded-md border border-gray-200 p-3 sm:p-4">
      <section className="space-y-2" aria-label="Tiến độ xử lý">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">Tiến độ xử lý</h3>
          <Badge variant={request.status === 'COMPLETED' ? 'success' : 'primary'}>{returnStatusLabels[request.status]}</Badge>
        </div>
        {receipt && <p className="text-sm [overflow-wrap:anywhere]">Đã nhận {receipt.items.reduce((sum, line) => sum + line.quantity, 0)} · {receipt.note}
          {receipt.trackingNumber && <> · {receipt.carrier} {receipt.trackingNumber}</>}
        </p>}
        {inspection && <p className="text-sm [overflow-wrap:anywhere]">Đã kiểm hàng · {inspection.note} · Nhập lại kho {inspection.items.reduce((sum, line) => sum + line.restock, 0)}
          {' · '}Hư hỏng {inspection.items.reduce((sum, line) => sum + line.damaged, 0)}</p>}
        {!writable && <p className="text-sm text-gray-600">Hồ sơ chỉ đọc theo trạng thái và quyền hiện tại.</p>}
      </section>
      {decisionFailure && <p role="alert" className="text-sm text-danger-700">{decisionFailure}</p>}
      {writable && (request.status === 'REQUESTED' || request.status === 'PENDING_DELIVERY_VERIFICATION') && (
        <section className="space-y-2 border-t border-gray-200 pt-3" aria-label="Duyệt hoặc từ chối">
          <h4 className="font-semibold">Duyệt hoặc từ chối</h4>
          <ReturnDecisionForm entry={request} onForbidden={onForbidden} onFailure={setDecisionFailure} />
        </section>
      )}
      {writable && (canReceive || isInspection) && (
        <form key={request.status} className="space-y-2" onSubmit={handleSubmit}>
          <fieldset disabled={reviewing || mutation.isPending} className="min-w-0 space-y-2">
            <legend className="font-medium">{isInspection ? 'Kiểm hàng' : 'Nhận hàng hoàn'}</legend>
            {lines.map((line, index) => (
              <label key={line.orderItemId} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {isInspection ? 'Nhập lại kho' : 'Đã nhận'} · {snapshots.get(line.orderItemId)?.sku || returnLineName(snapshots.get(line.orderItemId), index)} (tối đa {line.quantity})
                </span>
                <input className="w-20 rounded border px-2" name={line.orderItemId}
                  type="number" min={0} max={line.quantity} defaultValue={isInspection ? 0 : line.quantity} required />
              </label>
            ))}
            {canReceive && (
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <label className="text-sm">Hãng vận chuyển <input className="block w-full rounded border px-2" name="carrier" maxLength={100} /></label>
                <label className="text-sm">Mã vận đơn hoàn <input className="block w-full rounded border px-2" name="trackingNumber" maxLength={200} /></label>
              </div>
            )}
            {isInspection && <label className="block text-sm">Mã kho nhận lại hàng <input className="block w-full rounded border px-2" name="warehouseId" /></label>}
            <label className="block text-sm">Lý do <textarea className="block w-full rounded border p-2" name="note" maxLength={1000} required /></label>
            <Button type="submit" isLoading={mutation.isPending}>Xem lại {isInspection ? 'kết quả kiểm hàng' : 'biên nhận'}</Button>
          </fieldset>
        </form>
      )}
      {((writable && request.status === 'INSPECTED' && !exchangeBlocksRefund) || refund) && (
        <section className="space-y-2 border-t border-gray-200 pt-3" aria-label="Hoàn tiền và hoàn tất">
          <h4 className="font-semibold">Hoàn tiền và hoàn tất</h4>
          {writable && request.status === 'INSPECTED' && !refund && !exchangeBlocksRefund && (
            <Button disabled={reviewing} isLoading={mutation.isPending} onClick={() => void submit('refund')}>Chuẩn bị khoản hoàn</Button>
          )}
          {refund && <ReturnRefundSettlement entry={request} refund={refund} canWrite={writable} canReadPayment={canReadPayment} onForbidden={onForbidden} />}
        </section>
      )}
      <ReturnExchangePanel detail={detail} canWrite={writable} canReadOrder={canReadOrder} snapshots={snapshots} onForbidden={onForbidden} />
      <ReturnDocumentsPanel entry={request} canWrite={writable} onForbidden={onForbidden} />
      {mutation.isSuccess && <p role="status">Đã ghi nhận thao tác.</p>}
      {validation && <p role="alert">{validation}</p>}
      {mutation.isError && <p role="alert">{returnError(mutation.error)}</p>}
    </div>
  );
}
