import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useState } from 'react';
import { FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { AppError } from '@/shared/types/api.types';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { carrierSchema, type CarrierFormValues } from '../schemas/carrierSchema';
import type { Carrier } from '../types/carrier.types';
import { ImageUploadField } from '@/shared/media/ImageUploadField';
import { CARRIER_PROVIDER_TYPE_VALUES, CARRIER_STATUS_VALUES } from '../types/carrier.types';

const PROVIDER_OPTIONS = CARRIER_PROVIDER_TYPE_VALUES.map((providerType) => ({
  value: providerType,
  label: providerType === 'MANUAL' ? 'Thủ công' : formatEnumLabel(providerType),
}));

const STATUS_OPTIONS = CARRIER_STATUS_VALUES.map((status) => ({
  value: status,
  label: status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng hoạt động',
}));

interface CarrierFormModalProps {
  open: boolean;
  onClose: () => void;
  carrier?: Carrier;
  isSubmitting: boolean;
  onSubmit: (values: CarrierFormValues) => Promise<void>;
}

export function CarrierFormModal({
  open,
  onClose,
  carrier,
  isSubmitting,
  onSubmit,
}: CarrierFormModalProps) {
  const isEditMode = carrier !== undefined;
  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<CarrierFormValues>({
    resolver: zodResolver(carrierSchema),
    defaultValues: {
      code: '',
      name: '',
      providerType: 'MANUAL',
      status: 'ACTIVE',
      logoUrl: null,
      logoStorageKey: null,
      description: null,
    },
  });

  const {
    clearErrors,
    formState: { errors },
    setError,
  } = form;

  useEffect(() => {
    if (!open) {
      return;
    }

    clearErrors();

    if (carrier) {
      form.reset({
        code: carrier.code,
        name: carrier.name,
        providerType: carrier.providerType,
        status: carrier.status,
        logoUrl: carrier.logoUrl,
        logoStorageKey: carrier.logoStorageKey ?? null,
        description: carrier.description,
      });
      return;
    }

    form.reset({
      code: '',
      name: '',
      providerType: 'MANUAL',
      status: 'ACTIVE',
      logoUrl: null,
      logoStorageKey: null,
      description: null,
    });
  }, [carrier, clearErrors, form, open]);

  const rootError = errors.root?.server?.message;

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    try {
      await onSubmit(values);
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<CarrierFormValues>, { message: getAdminFieldErrorMessage(message) });
          });
          return;
        }

        if (error.code === 'CONFLICT') {
          setError('code', { message: getAdminErrorMessage(error, 'Mã đối tác này đã tồn tại.') });
          return;
        }

        setError('root.server', { message: getAdminErrorMessage(error, 'Không thể lưu đối tác vận chuyển.') });
        return;
      }

      setError('root.server', { message: 'Không thể lưu đối tác. Vui lòng thử lại.' });
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditMode ? 'Sửa đối tác' : 'Thêm đối tác'}
      description="Thông tin đối tác sử dụng khi tạo vận đơn."
      size="lg"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting || isUploading}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="carrier-form"
            isLoading={isSubmitting}
            disabled={isSubmitting || isUploading}
          >
            {isSubmitting
              ? 'Đang lưu…'
              : isUploading
                ? 'Đang tải ảnh lên…'
                : isEditMode
                  ? 'Lưu thay đổi'
                  : 'Tạo đối tác'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="carrier-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-4">
            {rootError && (
              <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                {rootError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                name="code"
                label="Mã"
                required
                placeholder="Ví dụ GHN_MAIN"
                hint="Mã định danh cố định của đối tác."
                disabled={isSubmitting}
              />
              <FormField
                name="name"
                label="Tên"
                required
                placeholder="Ví dụ Giao Hàng Nhanh"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormSelect
                name="providerType"
                label="Loại đối tác"
                required
                options={PROVIDER_OPTIONS}
                disabled={isSubmitting}
              />
              <FormSelect
                name="status"
                label="Trạng thái"
                required
                options={STATUS_OPTIONS}
                disabled={isSubmitting}
              />
            </div>

            <ImageUploadField
              purpose="CARRIER_LOGO"
              label="Logo đối tác"
              url={form.watch('logoUrl')}
              storageKey={form.watch('logoStorageKey')}
              disabled={isSubmitting}
              onUploadingChange={setIsUploading}
              onChange={(asset) => {
                form.setValue('logoStorageKey', asset?.storageKey || null, { shouldDirty: true });
                form.setValue('logoUrl', asset ? (asset.storageKey ? null : asset.mediaUrl) : '', {
                  shouldDirty: true,
                });
              }}
            />

            <FormField
              name="description"
              label="Mô tả"
              multiline
              rows={4}
              placeholder="Ghi chú cho nhân viên (không bắt buộc)."
              disabled={isSubmitting}
            />
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
