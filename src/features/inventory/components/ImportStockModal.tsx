import { useEffect } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/constants/queryKeys';
import { inventoryService } from '../services/inventoryService';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { importStockSchema, type ImportStockFormValues } from '../schemas/importStockSchema';
import type { Warehouse } from '../types/inventory.types';
import { InventoryVariantSelector } from './InventoryVariantSelector';
import { setStockFormError } from '../utils/setStockFormError';

interface ImportStockContext {
  warehouseId?: string;
  warehouseName?: string;
  variantId?: string;
  variantSku?: string;
  variantName?: string;
  onHand?: number;
  reserved?: number;
}

interface ImportStockModalProps {
  open: boolean;
  onClose: () => void;
  context?: ImportStockContext;
  warehouses: Warehouse[];
  isSubmitting: boolean;
  onSubmit: (values: ImportStockFormValues, expectedVersion?: number) => Promise<void>;
}

export function ImportStockModal({
  open,
  onClose,
  context,
  warehouses,
  isSubmitting,
  onSubmit,
}: ImportStockModalProps) {
  const { confirm } = useConfirmDialog();
  const hasContext = context?.warehouseId !== undefined && context?.variantId !== undefined;

  const warehouseOptions = warehouses.map((warehouse) => ({
    value: warehouse.id,
    label: warehouse.name,
  }));

  const form = useForm<ImportStockFormValues>({
    resolver: zodResolver(importStockSchema),
    defaultValues: {
      warehouseId: '',
      variantId: '',
      quantity: undefined as unknown as number,
      note: '',
    },
  });

  const { isDirty, isSubmitting: isFormSubmitting } = form.formState;
  const busy = isSubmitting || isFormSubmitting;
  const quantityError = form.formState.errors.quantity?.message;
  useEffect(() => {
    if (open && !busy && quantityError) form.setFocus('quantity');
  }, [open, busy, quantityError, form]);
  const quantity = Number(form.watch('quantity'));
  const { warehouseId, variantId } = context ?? {};
  const selectedWarehouse = form.watch('warehouseId');
  const selectedVariant = form.watch('variantId');
  const canLookUp = Boolean(open && !hasContext && selectedWarehouse && selectedVariant);
  const stock = useQuery({
    queryKey: [...queryKeys.inventory.all, 'stock-detail', selectedVariant, selectedWarehouse],
    queryFn: () => inventoryService.getStockDetail(selectedVariant, selectedWarehouse),
    enabled: canLookUp,
    refetchOnMount: 'always',
  });
  const balances = hasContext ? context : stock.data;

  useEffect(() => {
    if (!open) return;

    form.reset({
      warehouseId: warehouseId ?? '',
      variantId: variantId ?? '',
      quantity: undefined as unknown as number,
      note: '',
    });
  }, [warehouseId, variantId, form, open]);

  const handleClose = () => {
    if (busy) return;
    if (!isDirty) {
      onClose();
      return;
    }

    void confirm({
      title: 'Bỏ thay đổi?',
      description: 'Dữ liệu đang nhập sẽ bị mất.',
      confirmLabel: 'Bỏ thay đổi',
      cancelLabel: 'Tiếp tục nhập',
      variant: 'destructive',
    }).then((confirmed) => {
      if (confirmed) onClose();
    });
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Nhập kho"
      size="md"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" form="import-stock-form" isLoading={busy} disabled={canLookUp && (!stock.isSuccess || stock.isFetching)}>
            {busy ? 'Đang nhập…' : 'Xác nhận nhập kho'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="import-stock-form"
          onSubmit={(event) => {
            if (busy) {
              event.preventDefault();
              return;
            }

            void form.handleSubmit(async (values) => {
              if (!hasContext && (!stock.isSuccess || stock.isFetching)) return;
              try {
                await onSubmit(values, hasContext ? undefined : stock.data?.version);
              } catch (error) {
                setStockFormError(
                  error,
                  form.setError,
                  'Không thể nhập kho. Vui lòng thử lại.',
                );
              }
            })(event);
          }}
          noValidate
        >
          <div className="space-y-4">
            {form.formState.errors.root?.server?.message && (
              <p role="alert" className="text-sm text-danger-600">
                {form.formState.errors.root.server.message}
              </p>
            )}
            {hasContext ? (
              <>
                <div className="space-y-1 rounded-md bg-gray-50 px-4 py-3 text-sm">
                  <p className="text-gray-500">
                    Kho:{' '}
                    <span className="font-medium text-gray-800">{context?.warehouseName}</span>
                  </p>
                  <p className="text-gray-500">
                    Biến thể:{' '}
                    <span className="font-medium text-gray-800">
                      {context?.variantSku} - {context?.variantName}
                    </span>
                  </p>
                </div>
                <input type="hidden" {...form.register('warehouseId')} />
                <input type="hidden" {...form.register('variantId')} />
              </>
            ) : (
              <>
                <FormSelect
                  name="warehouseId"
                  label="Kho"
                  required
                  options={[{ value: '', label: 'Chọn kho…' }, ...warehouseOptions]}
                  disabled={busy}
                />
                <InventoryVariantSelector open={open} disabled={busy} />
              </>
            )}

            {canLookUp && stock.isFetching && <p role="status" className="text-sm">Đang tải số tồn hiện tại…</p>}
            {canLookUp && stock.isError && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-sm text-danger-600">Không thể tải số tồn của biến thể tại kho đã chọn.</p>
                <Button type="button" variant="secondary" size="sm" onClick={() => void stock.refetch()}>Thử lại</Button>
              </div>
            )}
            {balances?.onHand !== undefined && balances.reserved !== undefined && (
              <p className="rounded-md bg-gray-50 px-4 py-3 text-sm tabular-nums text-gray-700">
                Tồn thực tế {balances.onHand}
                {Number.isInteger(quantity) && quantity > 0 && quantity <= 2147483647 && ` → ${balances.onHand + quantity}`}
                {' · '}Đang giữ {balances.reserved}
              </p>
            )}
            <FormField
              name="quantity"
              label="Số lượng"
              required
              type="number"
              placeholder="e.g. 50"
              disabled={busy}
            />
            <FormField
              name="note"
              label="Ghi chú"
              multiline
              rows={2}
              placeholder="Nhập ghi chú…"
              disabled={busy}
            />
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
