import { getAdminErrorMessage, getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { customerGenderLabels } from './customerDisplay';
import { useUpdateCustomer } from '../hooks/useUpdateCustomer';
import { ImageUploadField } from '@/shared/media/ImageUploadField';
import {
  CUSTOMER_GENDER_VALUES,
  updateCustomerSchema,
  type UpdateCustomerFormValues,
} from '../schemas/customerSchema';
import type { AdminCustomer, UpdateCustomerRequest } from '../types/customer.types';

const GENDER_OPTIONS = [
  { value: '', label: 'Chưa cung cấp' },
  ...CUSTOMER_GENDER_VALUES.map((gender) => ({
    value: gender,
    label: customerGenderLabels[gender],
  })),
];

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  customer?: AdminCustomer;
  recheckWrite: () => Promise<boolean>;
}

export function CustomerFormModal({ open, onClose, customer, recheckWrite }: CustomerFormModalProps) {
  const [isUploading, setIsUploading] = useState(false);
  const held = useRef(false);
  const updateCustomer = useUpdateCustomer(customer?.id);

  const form = useForm<UpdateCustomerFormValues>({
    resolver: zodResolver(updateCustomerSchema),
    defaultValues: {
      firstName: '',
      lastName: undefined,
      phoneNumber: undefined,
      gender: undefined,
      birthDate: undefined,
      avatarUrl: undefined,
      avatarStorageKey: undefined,
    },
  });

  const isSubmitting = form.formState.isSubmitting || updateCustomer.isPending;

  useEffect(() => {
    if (!open || !customer) {
      return;
    }

    form.reset({
      firstName: customer.firstName,
      lastName: customer.lastName ?? undefined,
      phoneNumber: customer.phoneNumber ?? undefined,
      gender: customer.gender ?? undefined,
      birthDate: customer.birthDate ?? undefined,
      avatarUrl: customer.avatarUrl ?? undefined,
      avatarStorageKey: customer.avatarStorageKey ?? undefined,
    });
  }, [customer, form, open]);

  const handleServerError = (appError: AppError) => {
    if (appError.fieldErrors?.length) {
      appError.fieldErrors.forEach(({ field, message }) => {
        form.setError(field as keyof UpdateCustomerFormValues, { message: getAdminFieldErrorMessage(message) });
      });
      return;
    }

    switch (appError.code) {
      case 'PHONE_ALREADY_EXISTS':
        form.setError('phoneNumber', {
          message: 'Số điện thoại này đã được sử dụng.',
        });
        break;
      case 'CUSTOMER_NOT_FOUND':
      case 'USER_NOT_FOUND':
        toast.error('Không tìm thấy khách hàng.');
        break;
      case 'BAD_REQUEST':
      case 'VALIDATION_ERROR':
        toast.error(appError.message);
        break;
      case 'FORBIDDEN':
        toast.error(
          getAdminErrorMessage(appError, 'Bạn không có quyền sửa hồ sơ này.'),
        );
        break;
      default:
        toast.error(getAdminErrorMessage(appError, 'Không lưu được hồ sơ khách hàng.'));
    }
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    if (!customer || held.current) return;
    held.current = true;

    const payload: UpdateCustomerRequest = {
      firstName: values.firstName,
      lastName: values.lastName,
      phoneNumber: values.phoneNumber,
      gender: values.gender,
      birthDate: values.birthDate,
      avatarUrl: values.avatarStorageKey ? undefined : values.avatarUrl,
      avatarStorageKey: values.avatarStorageKey,
    };

    try {
      if (!await recheckWrite()) {
        toast.error('Không xác minh được quyền sửa hồ sơ khách hàng.');
        return;
      }
      await updateCustomer.mutateAsync(payload);
      toast.success('Đã cập nhật hồ sơ khách hàng.');
      onClose();
    } catch (error) {
      if (error instanceof AppError) {
        handleServerError(error);
      } else {
        toast.error('Không cập nhật được hồ sơ khách hàng.');
      }
    } finally {
      held.current = false;
    }
  });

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
      title="Sửa hồ sơ khách hàng"
      description="Chỉ sửa thông tin hồ sơ. Không đổi trạng thái, email hay quyền tại đây."
      size="lg"
      closeOnBackdropClick={!isSubmitting}
      footer={
        <>
          <Button variant="secondary" size="sm" onClick={handleClose} disabled={isSubmitting || isUploading}>
            Hủy
          </Button>
          <Button
            size="sm"
            isLoading={isSubmitting}
            onClick={() => void handleSubmit()}
            disabled={isSubmitting || !customer || isUploading}
          >
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <div className="space-y-4">
          {customer && <p className="text-sm text-gray-600 [overflow-wrap:anywhere]">Mã hồ sơ: {customer.id}</p>}
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              name="lastName"
              label="Họ"
              placeholder="Họ"
              autoComplete="family-name"
              disabled={isSubmitting}
            />
            <FormField
              name="firstName"
              label="Tên"
              required
              placeholder="Tên"
              autoComplete="given-name"
              disabled={isSubmitting}
            />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              name="phoneNumber"
              label="Điện thoại"
              placeholder="0912345678 hoặc +84912345678"
              autoComplete="tel"
              disabled={isSubmitting}
            />
            <FormSelect
              name="gender"
              label="Giới tính"
              options={GENDER_OPTIONS}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              name="birthDate"
              label="Ngày sinh"
              type="date"
              disabled={isSubmitting}
            />
            <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium text-ink">
              Email đăng nhập
              <Input value={customer?.email ?? ''} readOnly className="bg-gray-50 text-gray-600" />
            </label>
          </div>
          <div className="min-w-0">
            <ImageUploadField purpose="CUSTOMER_AVATAR" label="Ảnh đại diện" url={form.watch('avatarUrl')} storageKey={form.watch('avatarStorageKey')} disabled={isSubmitting} onUploadingChange={setIsUploading} onChange={(asset) => {
              form.setValue('avatarStorageKey', asset?.storageKey || undefined, { shouldDirty: true });
              form.setValue('avatarUrl', asset ? (asset.storageKey ? undefined : asset.mediaUrl) : '', { shouldDirty: true });
            }} />
          </div>
        </div>
      </FormProvider>
    </Modal>
  );
}
