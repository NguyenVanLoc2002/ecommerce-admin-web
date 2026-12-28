import { CredentialField, type Mode } from '@/shared/components/integrations/CredentialField';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useEffect, useState } from 'react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { Toggle } from '@/shared/components/ui/Toggle';
import { FormField } from '@/shared/components/form/FormField';
import { AppError } from '@/shared/types/api.types';
import { carrierConfigSchema, type CarrierConfigFormValues } from '../schemas/carrierConfigSchema';
import type { Carrier } from '../types/carrier.types';

interface CarrierConfigModalProps {
  open: boolean;
  onClose: () => void;
  carrier?: Carrier;
  isSubmitting: boolean;
  onSubmit: (values: CarrierConfigFormValues) => Promise<void>;
  inline?: boolean;
}

function SecretState({ label, saved }: { label: string; saved: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 px-3 py-2">
      <span className="text-sm text-gray-600">{label}</span>
      <Badge variant={saved ? 'success' : 'default'}>{saved ? 'Đã lưu' : 'Chưa lưu'}</Badge>
    </div>
  );
}

export function CarrierConfigModal({
  open,
  onClose,
  carrier,
  isSubmitting,
  onSubmit,
  inline = false,
}: CarrierConfigModalProps) {
  const { confirm } = useConfirmDialog();
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const access = useStaffSessionPermissions();
  const canWrite =
    access.isSuccess &&
    access.data.active &&
    access.data.permissions.some((g) => g.code === 'carrier.write' && g.allowed);
  const form = useForm<CarrierConfigFormValues>({
    resolver: zodResolver(carrierConfigSchema),
    defaultValues: {
      apiKey: null,
      secretKey: null,
      webhookSecret: null,
      baseUrl: null,
      enabled: false,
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
    form.reset({
      apiKey: null,
      secretKey: null,
      webhookSecret: null,
      baseUrl: carrier?.baseUrl ?? null,
      enabled: carrier?.configEnabled ?? false,
    });
  }, [carrier, clearErrors, form, open]);

  const rootError = errors.root?.server?.message;

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    if (!canWrite || access.isFetching) return;
    const names = { apiKey: 'Khóa API', secretKey: 'Khóa bí mật', webhookSecret: 'Khóa xác thực thông báo' };
    const fields = Object.keys(names) as Array<keyof typeof names>;
    for (const key of fields)
      if (modes[key] === 'replace' && !values[key]?.trim()) {
        form.setError(key, { message: 'Nhập khóa mới hoặc chọn Giữ nguyên.' });
        return;
      }
    if (
      !(await confirm({
        title: 'Xác nhận cấu hình vận chuyển',
        description: fields
          .map((key) => names[key] + ' — ' + (values[key] ? 'Thay thế' : 'Giữ nguyên'))
          .join(' · '),
        confirmLabel: 'Xác nhận lưu',
      }))
    )
      return;
    const current = await access.refetch();
    if (
      !current.isSuccess ||
      !current.data.active ||
      !current.data.permissions.some((g) => g.code === 'carrier.write' && g.allowed)
    )
      return;
    try {
      await onSubmit(values);
      setModes({});
      form.reset({ ...values, apiKey: null, secretKey: null, webhookSecret: null });
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field }) => {
            setError(field as never, { message: 'Kiểm tra giá trị cấu hình.' });
          });
          return;
        }

        setError('root.server', { message: 'Chưa xác minh được kết quả. Hãy tải lại cấu hình.' });
        return;
      }

      setError('root.server', {
        message: 'Không thể lưu cấu hình đối tác. Vui lòng thử lại.',
      });
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={carrier ? `Cấu hình ${carrier.name}` : 'Cấu hình đối tác vận chuyển'}
      description="Thiết lập thông tin xác thực và cấu hình kết nối."
      size="xl"
      inline={inline}
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Hủy
          </Button>
          <Button
            type="submit"
            form="carrier-config-form"
            disabled={!canWrite || form.formState.isSubmitting}
            isLoading={isSubmitting}
          >
            {isSubmitting ? 'Đang lưu…' : 'Lưu cấu hình'}
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="carrier-config-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="space-y-5">
            {rootError && (
              <div className="rounded-md border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                {rootError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <SecretState label="Khóa API" saved={carrier?.hasApiKey ?? false} />
              <SecretState label="Khóa bí mật" saved={carrier?.hasSecretKey ?? false} />
              <SecretState label="Khóa xác thực thông báo" saved={carrier?.hasWebhookSecret ?? false} />
            </div>

            <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
              Để trống để giữ nguyên khóa. Hệ thống không hiển thị lại giá trị đã lưu.
            </div>

            <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
              Đối tác vẫn có thể hoạt động trong danh mục khi cấu hình kết nối đang tắt.
            </div>

            <div className="rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
              Chỉ có thể chỉnh sửa các trường hỗ trợ trong biểu mẫu này. Cấu hình cũ được ẩn.
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <CredentialField
                name="apiKey"
                label="Khóa API"
                mode={modes.apiKey ?? 'keep'}
                change={(mode) => setModes((prev) => ({ ...prev, apiKey: mode }))}
                canClear={false}
                disabled={!canWrite || isSubmitting}
              />
              <CredentialField
                name="secretKey"
                label="Khóa bí mật"
                mode={modes.secretKey ?? 'keep'}
                change={(mode) => setModes((prev) => ({ ...prev, secretKey: mode }))}
                canClear={false}
                disabled={!canWrite || isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <CredentialField
                name="webhookSecret"
                label="Khóa xác thực thông báo"
                mode={modes.webhookSecret ?? 'keep'}
                change={(mode) => setModes((prev) => ({ ...prev, webhookSecret: mode }))}
                canClear={false}
                disabled={!canWrite || isSubmitting}
              />
              <FormField
                name="baseUrl"
                label="Địa chỉ máy chủ API"
                placeholder="Ví dụ https://api.example.test"
                disabled={isSubmitting}
              />
            </div>

            <Controller
              control={form.control}
              name="enabled"
              render={({ field }) => (
                <div className="flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-gray-900">Bật cấu hình</p>
                    <p className="text-xs text-gray-500">
                      Bật cấu hình để sử dụng đối tác khi tạo vận đơn.
                    </p>
                  </div>
                  <Toggle
                    checked={field.value}
                    onChange={field.onChange}
                    disabled={isSubmitting}
                    label={field.value ? 'Đang bật' : 'Đang tắt'}
                  />
                </div>
              )}
            />
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}
