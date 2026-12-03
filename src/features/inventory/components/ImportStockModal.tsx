import { useEffect } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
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
}

interface ImportStockModalProps {
  open: boolean;
  onClose: () => void;
  context?: ImportStockContext;
  warehouses: Warehouse[];
  isSubmitting: boolean;
  onSubmit: (values: ImportStockFormValues) => Promise<void>;
}

export function ImportStockModal({
  open,
  onClose,
  context,
  warehouses,
  isSubmitting,
  onSubmit,
}: ImportStockModalProps) {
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

  const { warehouseId, variantId } = context ?? {};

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
    if (isSubmitting) {
      return;
    }

    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Record Stock Import"
      description="Record a single stock receipt for an existing variant and warehouse stock record."
      size="md"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="import-stock-form" isLoading={isSubmitting}>
            {isSubmitting ? 'Recording...' : 'Record import'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="import-stock-form"
          onSubmit={(event) => {
            if (isSubmitting) {
              event.preventDefault();
              return;
            }

            void form.handleSubmit(async (values) => {
              try {
                await onSubmit(values);
              } catch (error) {
                setStockFormError(
                  error,
                  form.setError,
                  'Failed to import stock. Please try again.',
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
                    Warehouse:{' '}
                    <span className="font-medium text-gray-800">{context?.warehouseName}</span>
                  </p>
                  <p className="text-gray-500">
                    Variant:{' '}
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
                  label="Warehouse"
                  required
                  options={[{ value: '', label: 'Select warehouse...' }, ...warehouseOptions]}
                  disabled={isSubmitting}
                />
                <InventoryVariantSelector open={open} disabled={isSubmitting} />
              </>
            )}

            <FormField
              name="quantity"
              label="Quantity"
              required
              type="number"
              placeholder="e.g. 50"
              disabled={isSubmitting}
            />
            <FormField
              name="note"
              label="Note"
              multiline
              rows={2}
              placeholder="Optional note..."
              disabled={isSubmitting}
            />
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
