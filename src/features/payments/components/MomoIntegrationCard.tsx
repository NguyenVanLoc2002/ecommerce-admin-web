import { useEffect } from 'react';
import { Controller, FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { Checkbox } from '@/shared/components/ui/Checkbox';
import { Toggle } from '@/shared/components/ui/Toggle';
import { ErrorCard } from '@/shared/components/feedback';
import { FormField } from '@/shared/components/form/FormField';
import { AppError } from '@/shared/types/api.types';
import { toast } from '@/shared/stores/uiStore';
import { getPhase3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';
import { useMomoPaymentIntegration } from '../hooks/useMomoPaymentIntegration';
import { useUpdateMomoPaymentIntegration } from '../hooks/useUpdateMomoPaymentIntegration';
import {
  momoPaymentIntegrationSchema,
  type MomoPaymentIntegrationFormValues,
} from '../schemas/paymentIntegrationSchema';
import {
  buildMomoIntegrationPayload,
  mapMomoIntegrationToFormValues,
} from '../utils/paymentIntegrationForm';
import {
  IntegrationCard,
  IntegrationCardSkeleton,
  IntegrationNotice,
  IntegrationSection,
  ProviderStateBadges,
  SecretStatusCard,
} from './PaymentIntegrationCommon';

const DEFAULT_VALUES: MomoPaymentIntegrationFormValues = {
  enabled: false,
  environment: '',
  partnerCode: '',
  clearPartnerCode: false,
  accessKey: '',
  clearAccessKey: false,
  secretKey: '',
  clearSecretKey: false,
  createUrl: '',
  redirectUrl: '',
  ipnUrl: '',
  requestType: '',
  lang: '',
  connectTimeoutMs: '',
  readTimeoutMs: '',
};

export function MomoIntegrationCard() {
  const form = useForm<MomoPaymentIntegrationFormValues>({
    resolver: zodResolver(momoPaymentIntegrationSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const integrationQuery = useMomoPaymentIntegration();
  const updateIntegration = useUpdateMomoPaymentIntegration();

  const {
    clearErrors,
    formState: { errors, isDirty },
    setError,
    setValue,
  } = form;

  useEffect(() => {
    if (!integrationQuery.data || isDirty || updateIntegration.isPending) {
      return;
    }

    form.reset(mapMomoIntegrationToFormValues(integrationQuery.data));
  }, [form, integrationQuery.data, isDirty, updateIntegration.isPending]);

  const integration = integrationQuery.data;
  const rootError = errors.root?.server?.message;
  const clearPartnerCode = form.watch('clearPartnerCode');
  const clearAccessKey = form.watch('clearAccessKey');
  const clearSecretKey = form.watch('clearSecretKey');

  const handleClearToggle = (
    secretField: 'partnerCode' | 'accessKey' | 'secretKey',
    clearField: 'clearPartnerCode' | 'clearAccessKey' | 'clearSecretKey',
    checked: boolean,
  ) => {
    setValue(clearField, checked, { shouldDirty: true });
    if (checked) {
      setValue(secretField, '', { shouldDirty: true });
      clearErrors(secretField);
    }
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    const payload = buildMomoIntegrationPayload(values, form.formState.dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast.info('Không có thay đổi nào trong cấu hình MoMo.');
      return;
    }

    try {
      const savedIntegration = await updateIntegration.mutateAsync(payload);
      form.reset(mapMomoIntegrationToFormValues(savedIntegration));
      toast.success('Đã lưu cấu hình MoMo.');
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<MomoPaymentIntegrationFormValues>, { message });
          });
          return;
        }

        setError('root.server', {
          message: getPhase3AdminErrorMessage(error, 'Không lưu được cấu hình MoMo.'),
        });
        return;
      }

      setError('root.server', { message: 'Không lưu được cấu hình MoMo.' });
    }
  });

  if (integrationQuery.isLoading && !integration) {
    return <IntegrationCardSkeleton />;
  }

  if (integrationQuery.isError || !integration) {
    return (
      <IntegrationCard
        title="MoMo"
        description="Cấu hình tạo giao dịch, chuyển hướng và thông báo giao dịch (IPN) của MoMo."
      >
        <ErrorCard
          message="Không tải được cấu hình tích hợp MoMo."
          onRetry={() => void integrationQuery.refetch()}
        />
      </IntegrationCard>
    );
  }

  return (
    <IntegrationCard
      title="MoMo"
      description="Cấu hình tạo giao dịch, chuyển hướng và thông báo giao dịch (IPN) của MoMo."
      badges={
        <ProviderStateBadges
          enabled={integration.enabled}
          managedInDatabase={integration.managedInDatabase}
        />
      }
    >
      {!integration.managedInDatabase ? (
        <IntegrationNotice>
          Đối tác đang dùng cấu hình từ biến môi trường máy chủ. Khi lưu, cấu hình trong cơ sở dữ liệu được ưu tiên; trường để trống vẫn có thể dùng giá trị từ biến môi trường.
        </IntegrationNotice>
      ) : (
        <IntegrationNotice variant="warning">
          Đối tác dùng cấu hình trong cơ sở dữ liệu. Để trống ô thông tin xác thực để giữ nguyên giá trị hiện tại. Xóa thông tin xác thực
          chỉ xóa giá trị trong cơ sở dữ liệu, không xóa giá trị từ biến môi trường.
        </IntegrationNotice>
      )}

      {rootError && (
        <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
          {rootError}
        </div>
      )}

      <FormProvider {...form}>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6" noValidate>
          <Controller
            control={form.control}
            name="enabled"
            render={({ field }) => (
              <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">Bật đối tác thanh toán</p>
                  <p className="text-xs text-gray-500">
                    Chỉ bật khi cấu hình từ cơ sở dữ liệu và biến môi trường đã có đủ thông tin bắt buộc.
                  </p>
                </div>
                <Toggle
                  checked={field.value}
                  onChange={field.onChange}
                  disabled={updateIntegration.isPending}
                  label={field.value ? 'Đang bật' : 'Đang tắt'}
                />
              </div>
            )}
          />

          <IntegrationSection
            title="Thông tin xác thực"
            description="Không hiển thị giá trị xác thực đã lưu. Để trống để giữ giá trị hiện tại."
          >
            <div className="grid gap-3 md:grid-cols-3">
              <SecretStatusCard label="Mã đối tác" configured={integration.hasPartnerCode} />
              <SecretStatusCard label="Khóa truy cập" configured={integration.hasAccessKey} />
              <SecretStatusCard label="Khóa bí mật" configured={integration.hasSecretKey} />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <FormField
                  name="partnerCode"
                  label="Mã đối tác"
                  type="password"
                  placeholder="Nhập mã đối tác mới"
                  hint={clearPartnerCode ? 'Giá trị trong cơ sở dữ liệu sẽ bị xóa khi lưu.' : 'Để trống để giữ giá trị hiện tại.'}
                  disabled={updateIntegration.isPending || clearPartnerCode}
                  autoComplete="new-password"
                />
                <Controller
                  control={form.control}
                  name="clearPartnerCode"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      onChange={(checked) => handleClearToggle('partnerCode', 'clearPartnerCode', checked)}
                      disabled={updateIntegration.isPending || !integration.managedInDatabase}
                      label="Xóa giá trị trong cơ sở dữ liệu khi lưu"
                    />
                  )}
                />
              </div>

              <div className="space-y-2">
                <FormField
                  name="accessKey"
                  label="Khóa truy cập"
                  type="password"
                  placeholder="Nhập khóa truy cập mới"
                  hint={clearAccessKey ? 'Giá trị trong cơ sở dữ liệu sẽ bị xóa khi lưu.' : 'Để trống để giữ giá trị hiện tại.'}
                  disabled={updateIntegration.isPending || clearAccessKey}
                  autoComplete="new-password"
                />
                <Controller
                  control={form.control}
                  name="clearAccessKey"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      onChange={(checked) => handleClearToggle('accessKey', 'clearAccessKey', checked)}
                      disabled={updateIntegration.isPending || !integration.managedInDatabase}
                      label="Xóa giá trị trong cơ sở dữ liệu khi lưu"
                    />
                  )}
                />
              </div>

              <div className="space-y-2">
                <FormField
                  name="secretKey"
                  label="Khóa bí mật"
                  type="password"
                  placeholder="Nhập khóa bí mật mới"
                  hint={clearSecretKey ? 'Giá trị trong cơ sở dữ liệu sẽ bị xóa khi lưu.' : 'Để trống để giữ giá trị hiện tại.'}
                  disabled={updateIntegration.isPending || clearSecretKey}
                  autoComplete="new-password"
                />
                <Controller
                  control={form.control}
                  name="clearSecretKey"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      onChange={(checked) => handleClearToggle('secretKey', 'clearSecretKey', checked)}
                      disabled={updateIntegration.isPending || !integration.managedInDatabase}
                      label="Xóa giá trị trong cơ sở dữ liệu khi lưu"
                    />
                  )}
                />
              </div>
            </div>
          </IntegrationSection>

          <IntegrationSection
            title="Cấu hình chính"
            description="Các trường hiển thị cấu hình đang được áp dụng."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="environment"
                label="Môi trường"
                placeholder="Ví dụ: test"
                hint="Nhập tên môi trường MoMo mà hệ thống hỗ trợ."
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="requestType"
                label="Loại yêu cầu"
                placeholder="captureWallet"
                disabled={updateIntegration.isPending}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="createUrl"
                label="URL tạo giao dịch"
                placeholder="https://test-payment.momo.vn/v2/gateway/api/create"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="redirectUrl"
                label="URL chuyển hướng"
                placeholder="https://admin.example.com/payments/momo/return"
                disabled={updateIntegration.isPending}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="ipnUrl"
                label="URL nhận thông báo IPN"
                placeholder="https://api.example.com/api/v1/payments/callback"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="lang"
                label="Ngôn ngữ"
                placeholder="vi"
                disabled={updateIntegration.isPending}
              />
            </div>
          </IntegrationSection>

          <IntegrationSection
            title="Thời gian chờ"
            description="Để trống để dùng thời gian chờ mặc định của máy chủ."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="connectTimeoutMs"
                label="Thời gian chờ kết nối (ms)"
                type="number"
                placeholder="15000"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="readTimeoutMs"
                label="Thời gian chờ đọc phản hồi (ms)"
                type="number"
                placeholder="15000"
                disabled={updateIntegration.isPending}
              />
            </div>
          </IntegrationSection>

          <div className="flex justify-end">
            <Button type="submit" isLoading={updateIntegration.isPending}>
              {updateIntegration.isPending ? 'Đang lưu…' : 'Lưu cấu hình MoMo'}
            </Button>
          </div>
        </form>
      </FormProvider>
    </IntegrationCard>
  );
}
