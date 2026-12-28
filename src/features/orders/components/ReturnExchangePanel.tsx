import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { Button } from '@/shared/components/ui/Button';
import { queryKeys } from '@/constants/queryKeys';
import { AppError } from '@/shared/types/api.types';
import { formatDateTime } from '@/shared/utils/formatDate';
import { returnError, returnLineName, type ReturnOrderItemSnapshot } from './returnDisplay';
import { routes } from '@/constants/routes';
import {
  submitReturnExchange, type ExchangeSelection, type ReturnDetail,
} from '../services/orderReturnService';

const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

const exchangeLabels: Record<string, string> = {
  PRICE_REVIEW_REQUIRED: 'Cần đối chiếu giá',
  DIFFERENT_PRICE: 'Khác giá',
  WAITING_CUSTOMER_CHOICE: 'Chờ khách lựa chọn',
  RESERVED: 'Đã giữ hàng',
  HOLD_EXPIRED: 'Giữ hàng đã hết hạn',
  REPLACEMENT_CREATED: 'Đã tạo đơn thay thế',
  CANCELLED: 'Đã hủy',
};

export function ReturnExchangePanel({ detail, canWrite, canReadOrder, snapshots, onForbidden }: {
  detail: ReturnDetail; canWrite: boolean; canReadOrder: boolean;
  snapshots: ReadonlyMap<string, ReturnOrderItemSnapshot>;
  onForbidden: () => void;
}) {
  const { request, inspection, refund } = detail;
  const exchanges = detail.exchanges ?? [];
  const { confirm } = useConfirmDialog();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [checking, setChecking] = useState(false);
  const [selectedItem, setSelectedItem] = useState('');
  const attempt = useRef<{ fingerprint: string; key: string }>();
  const mutation = useMutation({
    mutationFn: (operation: Parameters<typeof submitReturnExchange>[1]) => submitReturnExchange(request, operation),
    onError: (error) => { if (error instanceof AppError && error.code === 'FORBIDDEN') onForbidden(); },
    onSuccess: () => { attempt.current = undefined; },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnDetail(request.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.returnLists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders.lists() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all }),
      ]);
    },
  });

  const canReserve = canWrite && !refund && request.reason !== 'MISSING_ITEM'
    && (request.status === 'APPROVED' || request.status === 'INSPECTED');
  const lines = request.status === 'INSPECTED'
    ? (inspection?.items ?? []).map((line) => ({
      ...line, quantity: request.reason === 'CHANGED_MIND' ? line.restock : line.quantity,
    }))
    : request.items;
  const available = lines.map((line) => ({
    orderItemId: line.orderItemId,
    quantity: line.quantity - exchanges.filter((exchange) =>
      exchange.orderItemId === line.orderItemId &&
      (exchange.status === 'RESERVED' || exchange.status === 'REPLACEMENT_CREATED'))
      .reduce((total, exchange) => total + exchange.quantity, 0),
  })).filter((line) => line.quantity > 0);
  const selected = available.find((line) => line.orderItemId === selectedItem) ?? available[0];

  function reserve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canReserve || !selected || mutation.isPending || inFlight.current) return;
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get('quantity'));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > selected.quantity) return;
    const evidence = String(form.get('priceEvidence') ?? '').trim();
    const selection: ExchangeSelection = {
      orderItemId: selected.orderItemId,
      variantId: String(form.get('variantId')),
      warehouseId: String(form.get('warehouseId')),
      quantity,
      historicalPriceEvidence: evidence || undefined,
    };
    const fingerprint = JSON.stringify(selection);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    }
    void review({ action: 'reserve', selection, key: attempt.current.key },
      'Yêu cầu giữ hàng đổi?', `Số lượng: ${quantity}. hệ thống sẽ kiểm tra điều kiện và giữ hàng nếu đủ điều kiện.`);
  }

  async function review(operation: Parameters<typeof submitReturnExchange>[1], title: string, description: string) {
    if (!canWrite || mutation.isPending || inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    try {
      const accepted = await confirm({ title, description, confirmLabel: 'Xác nhận',
        variant: operation.action === 'cancel' ? 'destructive' : 'default' });
      if (accepted) await mutation.mutateAsync(operation).catch(() => undefined);
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }
  if (!canReserve && !exchanges.length) return null;

  return (
    <section className="space-y-3 border-t border-gray-200 pt-3" aria-label="Đổi hàng">
      <h4 className="font-medium">Đổi hàng</h4>
      <ul className="space-y-3">
        {exchanges.map((exchange) => (
          <li key={exchange.id} className="space-y-2 rounded border border-gray-200 p-3">
            <p>{exchangeLabels[exchange.status] ?? 'Chưa xác định trạng thái'} · Số lượng {exchange.quantity}</p>
            <p className="break-all text-sm">Biến thể {exchange.variantId}</p>
            {exchange.status === 'RESERVED' && exchange.expiresAt && (
              <p className="text-sm">Hạn giữ đến {formatDateTime(exchange.expiresAt)}</p>
            )}
            {canReadOrder && exchange.replacementOrderId && (
              <Link className="text-primary-700 underline" to={routes.orders.detail(exchange.replacementOrderId)}>
                Mở đơn thay thế
              </Link>
            )}
            <div className="flex flex-wrap gap-2">
              {canWrite && request.status === 'INSPECTED' && exchange.status === 'RESERVED' && (
                <Button disabled={mutation.isPending || checking} onClick={() =>
                  void review({ action: 'replacement', exchangeId: exchange.id }, 'Tạo đơn thay thế?',
                    'Kiểm tra lượt giữ trước khi tạo đơn. hệ thống sẽ ghi nhận kết quả thực tế.')}>Tạo đơn thay thế</Button>
              )}
              {canWrite && exchange.status !== 'CANCELLED' && exchange.status !== 'REPLACEMENT_CREATED' && (
                <Button variant="secondary" disabled={mutation.isPending || checking} onClick={() => void review(
                  { action: 'cancel', exchangeId: exchange.id }, 'Hủy lượt đổi?',
                  'Hàng đang được giữ cho lượt đổi này sẽ được nhả.') }>
                  Hủy lượt đổi
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {canReserve && selected && (
        <form className="space-y-3" onSubmit={reserve}>
          <fieldset className="space-y-2" disabled={mutation.isPending || checking}>
            <label className="block">Sản phẩm trả
              <select className="block w-full min-w-0 rounded border p-1" value={selected.orderItemId} onChange={(event) => setSelectedItem(event.target.value)}>
                {available.map((line, index) => {
                  const snapshot = snapshots.get(line.orderItemId);
                  return <option key={line.orderItemId} value={line.orderItemId}>
                    {returnLineName(snapshot, index)}{snapshot?.sku ? ` · ${snapshot.sku}` : ''}
                  </option>;
                })}
              </select>
            </label>
            <label className="block">Mã biến thể thay thế
              <input className="block w-full rounded border p-1" name="variantId" pattern={uuidPattern} required />
            </label>
            <label className="block">Mã kho
              <input className="block w-full rounded border p-1" name="warehouseId" pattern={uuidPattern} required />
            </label>
            <label className="block">Số lượng (tối đa {selected.quantity})
              <input key={selected.orderItemId} className="ml-2 w-20 rounded border p-1"
                name="quantity" type="number" min={1} max={selected.quantity} defaultValue={1} required />
            </label>
            <label className="block">Bằng chứng giá lúc mua (không bắt buộc)
              <input className="block w-full rounded border p-1" name="priceEvidence" maxLength={500} />
            </label>
            <Button type="submit">Xem lại và yêu cầu giữ hàng</Button>
          </fieldset>
        </form>
      )}
      {mutation.isPending && <p role="status">Đang xử lý lượt đổi…</p>}
      {mutation.isSuccess && <p role="status">Trạng thái đổi: {exchangeLabels[mutation.data.status] ?? 'Chưa xác định'}</p>}
      {mutation.isError && <p role="alert">{returnError(mutation.error)}</p>}
    </section>
  );
}
