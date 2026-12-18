import { useEffect } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { adjustStockSchema, type AdjustStockFormValues } from '../schemas/adjustStockSchema';
import type { Warehouse } from '../types/inventory.types';
import { InventoryVariantSelector } from './InventoryVariantSelector';
import { setStockFormError } from '../utils/setStockFormError';

const MOVEMENT_TYPE_OPTIONS = [
  { value: 'ADJUST', label: 'Điều chỉnh tăng hoặc giảm' },
  { value: 'EXPORT', label: 'Xuất kho' },
  { value: 'RETURN', label: 'Hoàn kho' },
];

interface AdjustStockContext {
  warehouseId?: string;
  warehouseName?: string;
  variantId?: string;
  variantSku?: string;
  variantName?: string;
  onHand?: number;
  reserved?: number;
}

interface AdjustStockModalProps {
  open: boolean;
  onClose: () => void;
  context?: AdjustStockContext;
  warehouses: Warehouse[];
  isSubmitting: boolean;
  onSubmit: (values: AdjustStockFormValues) => Promise<void>;
}

export function AdjustStockModal({
  open,
  onClose,
  context,
  warehouses,
  isSubmitting,
  onSubmit,
}: AdjustStockModalProps) {
  const { confirm } = useConfirmDialog();
  const hasContext = context?.warehouseId !== undefined && context?.variantId !== undefined;

  const warehouseOptions = warehouses.map((warehouse) => ({
    value: warehouse.id,
    label: warehouse.name,
  }));

  const form = useForm<AdjustStockFormValues>({
    resolver: zodResolver(adjustStockSchema),
    defaultValues: {
      warehouseId: '',
      variantId: '',
      quantity: undefined as unknown as number,
      movementType: 'ADJUST',
      note: '',
    },
  });

  const movementType = form.watch('movementType');

  const { isDirty, isSubmitting: isFormSubmitting } = form.formState;
  const busy = isSubmitting || isFormSubmitting;
  const quantityError = form.formState.errors.quantity?.message;
  useEffect(() => {
    if (open && !busy && quantityError) form.setFocus('quantity');
  }, [open, busy, quantityError, form]);
  const quantity = Number(form.watch('quantity'));
  const quantityWithinRange = Number.isInteger(quantity) &&
    quantity >= -2147483648 && quantity <= 2147483647 &&
    (movementType === 'ADJUST' ? quantity !== 0 : quantity > 0);
  const { warehouseId, variantId } = context ?? {};

  useEffect(() => {
    if (!open) return;

    form.reset({
      warehouseId: warehouseId ?? '',
      variantId: variantId ?? '',
      quantity: undefined as unknown as number,
      movementType: 'ADJUST',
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
      title="Điều chỉnh tồn"
      size="md"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={handleClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" form="adjust-stock-form" isLoading={busy}>
            {busy ? 'Đang áp dụng…' : 'Áp dụng điều chỉnh'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="adjust-stock-form"
          onSubmit={(event) => {
            if (busy) {
              event.preventDefault();
              return;
            }

            void form.handleSubmit(async (values) => {
              if (context?.onHand !== undefined && context.reserved !== undefined) {
                const delta = values.movementType === 'EXPORT' ? -values.quantity : values.quantity;
                if (context.onHand + delta < context.reserved) {
                  form.setError('quantity', { message: 'Tồn sau điều chỉnh phải đủ cho số lượng đang giữ.' });
                  return;
                }
              }
              try {
                await onSubmit(values);
              } catch (error) {
                setStockFormError(
                  error,
                  form.setError,
                  'Không thể điều chỉnh tồn. Vui lòng thử lại.',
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

            {context?.onHand !== undefined && context.reserved !== undefined && (
              <p className="rounded-md bg-gray-50 px-4 py-3 text-sm tabular-nums text-gray-700">
                Tồn thực tế {context.onHand}
                {quantityWithinRange && ` → ${context.onHand + (movementType === 'EXPORT' ? -quantity : quantity)}`}
                {' · '}Đang giữ {context.reserved}
              </p>
            )}
            <FormField
              name="quantity"
              label="Số lượng"
              required
              type="number"
              hint={
                movementType === 'ADJUST'
                  ? 'Số dương để tăng tồn, số âm để giảm tồn.'
                  : movementType === 'EXPORT'
                    ? 'Nhập số lượng xuất kho lớn hơn 0.'
                    : 'Nhập số lượng hoàn kho lớn hơn 0.'
              }
              disabled={busy}
            />
            <FormSelect
              name="movementType"
              label="Loại biến động"
              required
              options={MOVEMENT_TYPE_OPTIONS}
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
