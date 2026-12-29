import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { FormFooter } from '@/shared/components/form/FormFooter';
import { useEffect, useState } from 'react';
import { useForm, FormProvider, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { AppError } from '@/shared/types/api.types';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { warehouseSchema, type WarehouseFormValues } from '../schemas/warehouseSchema';
import { warehouseFormDefaults } from '../utils/warehousePickup';
import { WarehousePickupFields } from './WarehousePickupFields';
import type { Warehouse } from '../types/inventory.types';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'INACTIVE', label: 'Ngừng hoạt động' },
];

interface WarehouseFormProps {
  warehouse?: Warehouse;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (values: WarehouseFormValues, original: WarehouseFormValues) => Promise<void>;
  onDirtyChange: (isDirty: boolean) => void;
}

export function WarehouseForm({ warehouse, isSubmitting, onCancel, onSubmit, onDirtyChange }: WarehouseFormProps) {
  const isEditMode = warehouse !== undefined;
  const [original] = useState(() => warehouseFormDefaults(warehouse));
  const form = useForm<WarehouseFormValues>({
    resolver: zodResolver(warehouseSchema),
    defaultValues: original,
  });
  const { isDirty } = form.formState;
  const handleSubmit = form.handleSubmit(async (values) => {
    form.clearErrors('root.server');
    try {
      await onSubmit(values, original);
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        error.fieldErrors.forEach(({ field, message }) => form.setError(field as Path<WarehouseFormValues>, { message: getAdminFieldErrorMessage(message) }));
        return;
      }
      form.setError('root.server', { message: getAdminErrorMessage(error, 'Không thể lưu kho. Vui lòng thử lại.') });
    }
  });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  return (
    <FormProvider {...form}>
      <form onSubmit={(event) => { void handleSubmit(event); }} noValidate className="space-y-6">
        {form.formState.errors.root?.server?.message && <p role="alert" className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">{form.formState.errors.root.server.message}</p>}
        <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-5">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Thông tin kho</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <FormField name="name" label="Tên kho" required placeholder="Ví dụ Kho Hà Nội" disabled={isSubmitting} />
            {isEditMode ? (
              <div className="space-y-1"><p className="text-sm font-medium text-gray-700">Mã kho</p><div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-mono text-gray-700">{warehouse.code}</div></div>
            ) : <FormField name="code" label="Mã kho" required placeholder="Ví dụ KHO-HN-01" disabled={isSubmitting} />}
            <FormField name="location" label="Địa chỉ kho" multiline rows={2} placeholder="Số nhà, đường, tỉnh hoặc thành phố…" disabled={isSubmitting} />
            {isEditMode && <FormSelect name="status" label="Trạng thái" required options={STATUS_OPTIONS} disabled={isSubmitting} />}
          </div>
        </section>

        <WarehousePickupFields warehouseId={warehouse?.id} disabled={isSubmitting} />

        <FormFooter>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>Hủy</Button>
          <Button type="submit" isLoading={isSubmitting}>{isSubmitting ? 'Đang lưu…' : isEditMode ? 'Lưu thay đổi' : 'Tạo kho'}</Button>
        </FormFooter>
      </form>
    </FormProvider>
  );
}
