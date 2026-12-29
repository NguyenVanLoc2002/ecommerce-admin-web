import { getAdminErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useId, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { routes } from '@/constants/routes';
import { queryKeys } from '@/constants/queryKeys';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { AppError } from '@/shared/types/api.types';
import { isConcurrencyErrorCode } from '@/shared/utils/adminPhase3Errors';
import { cn } from '@/shared/utils/cn';
import { stockOperationSchema, type StockOperationValues } from '../schemas/adjustStockSchema';
import { inventoryService } from '../services/inventoryService';
import type { InventoryStock, Warehouse } from '../types/inventory.types';
import { isStockTransactionOutcomeUnknown, setStockFormError } from '../utils/setStockFormError';
import {
  acknowledgeReconciledStockIntent, identifyStockIntent, StockIntentError,
  stockIntentDisposition, withStockIntentLock,
} from '../utils/stockIntent';
import { InventoryVariantSelector } from './InventoryVariantSelector';

type Operation = 'import' | 'adjust';
const MOVEMENTS = [
  { value: 'ADJUST', label: 'Điều chỉnh tăng hoặc giảm' },
  { value: 'EXPORT', label: 'Xuất kho' },
  { value: 'RETURN', label: 'Hoàn kho' },
];
const STOCK_MAX = 2147483647;
const number = new Intl.NumberFormat('vi-VN');

interface Review {
  input: StockOperationValues;
  version: number;
  replay: boolean;
}

interface StockOperationModalProps {
  mode: Operation;
  actor: string;
  context?: InventoryStock;
  warehouses: Warehouse[];
  onClose: () => void;
  onSubmit: (input: StockOperationValues & { expectedVersion: number }) => Promise<void>;
}

function StockProjection({
  balances,
  delta,
}: {
  balances?: { onHand: number; reserved: number; available: number };
  delta?: number;
}) {
  const projected = delta === undefined || !balances ? undefined : balances.onHand + delta;
  const invalid = balances !== undefined && projected !== undefined && (projected < balances.reserved || projected > STOCK_MAX);
  const metrics = [
    { name: 'Tồn thực tế', value: balances?.onHand, change: balances ? delta : undefined },
    { name: 'Đang giữ', value: balances?.reserved, change: !balances || delta === undefined ? undefined : 0 },
    { name: 'Khả dụng', value: balances?.available, change: balances ? delta : undefined },
  ];
  return (
    <div className={cn('rounded-md border bg-gray-50 p-3 sm:p-4', invalid && 'border-danger-300')}>
      <h3 className="mb-2 text-sm font-semibold">Dự kiến sau thao tác</h3>
      <table className="w-full text-xs tabular-nums sm:text-sm">
        <thead className="text-muted">
          <tr>
            <th scope="col" className="text-left">Số lượng</th>
            <th scope="col" className="text-right">Hiện tại</th>
            <th scope="col" className="text-right">Thay đổi</th>
            <th scope="col" className="text-right">Sau thao tác</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(({ name, value, change }) => (
            <tr key={name} className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-medium">{name}</th>
              <td className="text-right">{value === undefined ? '—' : number.format(value)}</td>
              <td className={cn('text-right', change && (change > 0 ? 'text-success-700' : 'text-danger-600'))}>
                {change === undefined ? '—' : `${change > 0 ? '+' : ''}${number.format(change)}`}
              </td>
              <td className="text-right font-semibold">{change === undefined || value === undefined ? '—' : number.format(value + change)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StockOperationModal({
  mode, actor, context, warehouses, onClose, onSubmit,
}: StockOperationModalProps) {
  const importing = mode === 'import';
  const title = importing ? 'Nhập kho' : 'Điều chỉnh tồn';
  const id = useId();
  const { confirm } = useConfirmDialog();
  const [review, setReview] = useState<Review>();
  const [sending, setSending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [reconcileInput, setReconcileInput] = useState<StockOperationValues>();
  const [productName, setProductName] = useState(context?.productName);
  const form = useForm<StockOperationValues>({
    resolver: zodResolver(stockOperationSchema),
    defaultValues: {
      warehouseId: context?.warehouseId ?? '',
      variantId: context?.variantId ?? '',
      movementType: importing ? 'IMPORT' : 'ADJUST',
      note: '',
    },
  });
  const { isDirty, isSubmitting, errors } = form.formState;
  const busy = isSubmitting || sending;
  const quantityError = errors.quantity?.message;
  const confirmRefocus = useId();
  useEffect(() => {
    if (!busy && !review && quantityError) form.setFocus('quantity');
  }, [busy, review, quantityError, form]);
  useEffect(() => {
    if (review) document.getElementById(confirmRefocus)?.focus();
  }, [review, confirmRefocus]);

  const [warehouseId, variantId, movementType, quantity] = form.watch(['warehouseId', 'variantId', 'movementType', 'quantity']);
  const movementQuery = new URLSearchParams({
    tab: 'movements', 'movements.variantId': variantId, 'movements.warehouseId': warehouseId,
  });
  const movementHref = `${routes.inventory.stock}?${movementQuery.toString()}`;
  const hasPair = Boolean(warehouseId && variantId);
  const stock = useQuery({
    queryKey: [...queryKeys.inventory.all, 'stock-detail', variantId, warehouseId],
    queryFn: () => inventoryService.getStockDetail(variantId, warehouseId),
    enabled: hasPair,
    refetchOnMount: 'always',
  });
  const balances = stock.data ?? context;
  const numeric = Number(quantity);
  const delta = Number.isInteger(numeric) && numeric <= STOCK_MAX && numeric >= -2147483648 &&
    (movementType === 'ADJUST' ? numeric !== 0 : numeric > 0)
    ? (movementType === 'EXPORT' ? -numeric : numeric)
    : undefined;

  function requestClose() {
    if (busy) return;
    if (!isDirty && !uncertain) {
      onClose();
      return;
    }
    void confirm({
      title: uncertain ? 'Đóng khi chưa xác định kết quả?' : 'Bỏ thay đổi?',
      description: uncertain
        ? 'Mã yêu cầu được giữ để kiểm tra lại. Đối chiếu lịch sử biến động trước khi tạo giao dịch mới.'
        : 'Dữ liệu đang nhập sẽ bị mất.',
      confirmLabel: uncertain ? 'Đóng' : 'Bỏ thay đổi',
      cancelLabel: 'Quay lại',
      variant: 'destructive',
    }).then((confirmed) => {
      if (confirmed) onClose();
    });
  }

  async function reviewOperation(input: StockOperationValues) {
    form.clearErrors('root.server');
    setReconcileInput(undefined);
    if (!stock.isSuccess || stock.isFetching || stock.data.version === undefined) {
      form.setError('root.server', { message: 'Cần tải số tồn và phiên bản hiện tại trước khi xem lại.' });
      return;
    }
    try {
      const identity = await identifyStockIntent(actor, input);
      const replay = stockIntentDisposition(window.localStorage, identity, Date.now()) === 'replay';
      if (!replay) {
        if (!importing && !input.note) {
          form.setError('note', { message: 'Nhập lý do điều chỉnh.' }, { shouldFocus: true });
          return;
        }
        const after = stock.data.onHand + (input.movementType === 'EXPORT' ? -input.quantity : input.quantity);
        if (after < stock.data.reserved || after > STOCK_MAX) {
          form.setError('quantity', {
            message: after > STOCK_MAX ? 'Tồn sau thao tác vượt giới hạn.' : 'Tồn sau điều chỉnh phải đủ cho số lượng đang giữ.',
          });
          return;
        }
      }
      setReview({ input, version: stock.data.version, replay });
    } catch (error) {
      if (error instanceof StockIntentError && error.canReconcile) setReconcileInput(input);
      form.setError('root.server', {
        message: error instanceof StockIntentError
          ? error.message
          : 'Không thể chuẩn bị mã kiểm tra giao dịch trong trình duyệt này.',
      });
    }
  }

  async function submitReviewed() {
    if (!review || sending) return;
    form.clearErrors('root.server');
    setSending(true);
    try {
      await onSubmit({ ...review.input, expectedVersion: review.version });
    } catch (error) {
      if (error instanceof StockIntentError) {
        if (error.canReconcile) setReconcileInput(review.input);
        form.setError('root.server', { message: getAdminErrorMessage(error, 'Không thể ghi nhận thay đổi tồn kho.') });
      } else if (error instanceof AppError && isConcurrencyErrorCode(error.code)) {
        setReview(undefined);
        setUncertain(false);
        await stock.refetch();
        form.setError('root.server', { message: 'Tồn kho đã thay đổi. Hãy kiểm tra số liệu mới, rồi xem lại và xác nhận thao tác.' });
      } else {
        const outcomeUnknown = isStockTransactionOutcomeUnknown(error);
        if (outcomeUnknown) setUncertain(true);
        // Keep the reviewed request immutable on an unknown outcome.
        // For known validation failures, let the operator edit the form.
        if (!outcomeUnknown && !uncertain && !review.replay) setReview(undefined);
        setStockFormError(error, form.setError, importing ? 'Không thể nhập kho.' : 'Không thể điều chỉnh tồn.');
      }
    } finally {
      setSending(false);
    }
  }

  async function reconcileAfterHistory() {
    if (busy || !reconcileInput || reconcileInput.variantId !== variantId || reconcileInput.warehouseId !== warehouseId) return;
    const confirmed = await confirm({
      title: 'Đã đối chiếu lịch sử biến động?',
      description: 'Chỉ tiếp tục khi bạn đã xác định kết quả của giao dịch cũ. Việc này không ghi tồn và không gửi lại giao dịch.',
      confirmLabel: 'Đã đối chiếu',
      cancelLabel: 'Quay lại',
    });
    if (!confirmed) return;
    setSending(true);
    try {
      const identity = await identifyStockIntent(actor, reconcileInput);
      await withStockIntentLock(identity, () => {
        acknowledgeReconciledStockIntent(window.localStorage, identity, Date.now());
        return Promise.resolve();
      });
      await stock.refetch();
      setUncertain(false);
      setReview(undefined);
      setReconcileInput(undefined);
      form.clearErrors('root.server');
    } catch (error) {
      form.setError('root.server', { message: error instanceof StockIntentError ? error.message : 'Chưa thể ghi nhận đối soát.' });
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open
      onClose={requestClose}
      title={title}
      description={review ? 'Kiểm tra kho, SKU và nội dung trước khi cập nhật.' : 'Chọn kho, biến thể và số lượng cần cập nhật.'}
      size="xl"
      closeOnBackdropClick={false}
      closeDisabled={busy}
      footer={
        <>
          <Button variant="secondary" onClick={requestClose} disabled={busy}>{uncertain ? 'Đóng' : 'Hủy'}</Button>
          {review ? (
            <>
              {!uncertain && !review.replay && (
                <Button variant="secondary" onClick={() => { setReview(undefined); form.clearErrors('root.server'); }} disabled={busy}>
                  Chỉnh sửa
                </Button>
              )}
              <Button id={confirmRefocus} isLoading={sending} onClick={() => void submitReviewed()}>
                {sending ? 'Đang kiểm tra…' : uncertain || review.replay ? 'Kiểm tra đúng yêu cầu' : 'Xác nhận cập nhật'}
              </Button>
            </>
          ) : (
            <Button type="submit" form={id} isLoading={isSubmitting} disabled={hasPair && (!stock.isSuccess || stock.isFetching)}>
              Xem lại thao tác
            </Button>
          )}
        </>
      }
    >
      <FormProvider {...form}>
        <form id={id} className="space-y-4" noValidate onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !review) void form.handleSubmit(reviewOperation)(event);
        }}>
          {errors.root?.server?.message && (
            <p role="alert" className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-600">
              {errors.root.server.message}
            </p>
          )}

          {(context || review) && (
            <dl className="grid gap-2 rounded-md bg-gray-50 px-3 py-3 text-sm sm:grid-cols-2">
              <div><dt className="text-muted">Kho</dt><dd className="break-words font-medium">{stock.data?.warehouseName ?? context?.warehouseName ?? warehouses.find(({ id }) => id === warehouseId)?.name}</dd></div>
              {productName && <div><dt className="text-muted">Sản phẩm</dt><dd className="break-words font-medium">{productName}</dd></div>}
              <div><dt className="text-muted">Biến thể</dt><dd className="break-words font-medium">{stock.data?.variantName ?? context?.variantName}</dd></div>
              <div><dt className="text-muted">SKU</dt><dd className="break-all font-mono">{stock.data?.sku ?? context?.sku}</dd></div>
            </dl>
          )}

          {!review && (
            <>
              {context ? (
                <>
                  <input type="hidden" {...form.register('warehouseId')} />
                  <input type="hidden" {...form.register('variantId')} />
                </>
              ) : (
                <>
                  <FormSelect name="warehouseId" label="Kho" required disabled={busy} options={[
                    { value: '', label: 'Chọn kho…' },
                    ...warehouses.map(({ id, name }) => ({ value: id, label: name })),
                  ]} />
                  <InventoryVariantSelector open disabled={busy} onProductChange={setProductName} />
                </>
              )}
              {hasPair && stock.isFetching && <p role="status" className="text-sm">Đang tải số tồn hiện tại…</p>}
              {hasPair && stock.isError && (
                <div className="flex flex-wrap items-center gap-2">
                  <p role="alert" className="text-sm text-danger-600">Không thể tải số tồn của biến thể tại kho đã chọn.</p>
                  <Button type="button" variant="secondary" size="sm" onClick={() => void stock.refetch()}>Tải lại số tồn</Button>
                </div>
              )}
              <div className="grid items-start gap-4 sm:grid-cols-2">
                {!importing && (
                  <FormSelect name="movementType" label="Loại biến động" required options={MOVEMENTS} disabled={busy} />
                )}
                <FormField name="quantity" label="Số lượng" required type="number" disabled={busy}
                  hint={movementType === 'ADJUST' ? 'Số dương để tăng, số âm để giảm.' : 'Nhập số nguyên dương.'} />
              </div>
              <FormField name="note" label={importing ? 'Ghi chú nhập kho' : 'Lý do điều chỉnh'} required={!importing}
                rows={2} multiline placeholder="Nhập nội dung…" disabled={busy} />
            </>
          )}
          {review && (
            <dl className="space-y-1 rounded-md border p-3 text-sm">
              <div className="flex flex-wrap gap-2"><dt className="text-muted">Loại biến động:</dt>
                <dd className="font-medium">{importing ? 'Nhập kho' : MOVEMENTS.find(({ value }) => value === review.input.movementType)?.label}</dd></div>
              <div className="flex flex-wrap gap-2"><dt className="text-muted">Số lượng:</dt><dd className="font-medium">{number.format(review.input.quantity)}</dd></div>
              <div className="flex flex-wrap gap-2"><dt className="text-muted">Lý do / ghi chú:</dt><dd className="break-all font-medium">{review.input.note || '—'}</dd></div>
            </dl>
          )}
          {(uncertain || review?.replay) && (
            <p role="status" className="rounded-md bg-warning-50 px-3 py-2 text-sm text-gray-700">
              Chưa xác định kết quả yêu cầu cũ. Kiểm tra lại bằng nguyên mã và dữ liệu trước đó, không tạo yêu cầu mới.
            </p>
          )}
          {(uncertain || review?.replay || (reconcileInput?.variantId === variantId && reconcileInput?.warehouseId === warehouseId)) && hasPair && (
            <div className="flex flex-wrap items-center gap-3">
              <a href={movementHref} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary-700 underline">
                Đối chiếu lịch sử biến động (tab mới)
              </a>
              {reconcileInput?.variantId === variantId && reconcileInput?.warehouseId === warehouseId && (
                <Button variant="secondary" size="sm" onClick={() => void reconcileAfterHistory()} disabled={busy}>
                  Xác nhận đã đối chiếu
                </Button>
              )}
            </div>
          )}
          {!stock.isError && !uncertain && !review?.replay && (
            <StockProjection balances={balances} delta={delta} />
          )}
        </form>
      </FormProvider>
    </Modal>
  );
}
