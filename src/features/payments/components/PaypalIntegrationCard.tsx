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
import { usePaypalPaymentIntegration } from '../hooks/usePaypalPaymentIntegration';
import { useUpdatePaypalPaymentIntegration } from '../hooks/useUpdatePaypalPaymentIntegration';
import {
  paypalPaymentIntegrationSchema,
  type PaypalPaymentIntegrationFormValues,
} from '../schemas/paymentIntegrationSchema';
import {
  buildPaypalIntegrationPayload,
  mapPaypalIntegrationToFormValues,
} from '../utils/paymentIntegrationForm';
import {
  IntegrationCard,
  IntegrationCardSkeleton,
  IntegrationNotice,
  IntegrationSection,
  ProviderStateBadges,
  SecretStatusCard,
} from './PaymentIntegrationCommon';

const DEFAULT_VALUES: PaypalPaymentIntegrationFormValues = {
  enabled: false,
  environment: '',
  clientId: '',
  clearClientId: false,
  clientSecret: '',
  clearClientSecret: false,
  baseUrl: '',
  returnUrl: '',
  cancelUrl: '',
  webhookId: '',
  currency: '',
  brandName: '',
  locale: '',
  userAction: '',
  paymentMethodPreference: '',
  shippingPreference: '',
  conversionRateVndToUsd: '',
  connectTimeoutMs: '',
  readTimeoutMs: '',
};

export function PaypalIntegrationCard() {
  const form = useForm<PaypalPaymentIntegrationFormValues>({
    resolver: zodResolver(paypalPaymentIntegrationSchema),
    defaultValues: DEFAULT_VALUES,
  });
  const integrationQuery = usePaypalPaymentIntegration();
  const updateIntegration = useUpdatePaypalPaymentIntegration();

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

    form.reset(mapPaypalIntegrationToFormValues(integrationQuery.data));
  }, [form, integrationQuery.data, isDirty, updateIntegration.isPending]);

  const integration = integrationQuery.data;
  const rootError = errors.root?.server?.message;
  const clearClientId = form.watch('clearClientId');
  const clearClientSecret = form.watch('clearClientSecret');

  const handleClearToggle = (
    secretField: 'clientId' | 'clientSecret',
    clearField: 'clearClientId' | 'clearClientSecret',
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

    const payload = buildPaypalIntegrationPayload(values, form.formState.dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast.info('Không có thay đổi nào trong cấu hình PayPal.');
      return;
    }

    try {
      const savedIntegration = await updateIntegration.mutateAsync(payload);
      form.reset(mapPaypalIntegrationToFormValues(savedIntegration));
      toast.success('Đã lưu cấu hình PayPal.');
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<PaypalPaymentIntegrationFormValues>, { message });
          });
          return;
        }

        setError('root.server', {
          message: getPhase3AdminErrorMessage(error, 'Không lưu được cấu hình PayPal.'),
        });
        return;
      }

      setError('root.server', { message: 'Không lưu được cấu hình PayPal.' });
    }
  });

  if (integrationQuery.isLoading && !integration) {
    return <IntegrationCardSkeleton />;
  }

  if (integrationQuery.isError || !integration) {
    return (
      <IntegrationCard
        title="PayPal"
        description="Cấu hình thanh toán USD qua PayPal, chuyển hướng sau thanh toán và ghi nhận tỷ giá."
      >
        <ErrorCard
          message="Không tải được cấu hình tích hợp PayPal."
          onRetry={() => void integrationQuery.refetch()}
        />
      </IntegrationCard>
    );
  }

  return (
    <IntegrationCard
      title="PayPal"
      description="Cấu hình thanh toán USD qua PayPal, chuyển hướng sau thanh toán và ghi nhận tỷ giá."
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
            <div className="grid gap-3 md:grid-cols-2">
              <SecretStatusCard label="Client ID" configured={integration.hasClientId} />
              <SecretStatusCard label="Client Secret" configured={integration.hasClientSecret} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <FormField
                  name="clientId"
                  label="Client ID"
                  type="password"
                  placeholder="Nhập Client ID mới"
                  hint={clearClientId ? 'Giá trị trong cơ sở dữ liệu sẽ bị xóa khi lưu.' : 'Để trống để giữ giá trị hiện tại.'}
                  disabled={updateIntegration.isPending || clearClientId}
                  autoComplete="new-password"
                />
                <Controller
                  control={form.control}
                  name="clearClientId"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      onChange={(checked) => handleClearToggle('clientId', 'clearClientId', checked)}
                      disabled={updateIntegration.isPending || !integration.managedInDatabase}
                      label="Xóa giá trị trong cơ sở dữ liệu khi lưu"
                    />
                  )}
                />
              </div>

              <div className="space-y-2">
                <FormField
                  name="clientSecret"
                  label="Client Secret"
                  type="password"
                  placeholder="Nhập Client Secret mới"
                  hint={clearClientSecret ? 'Giá trị trong cơ sở dữ liệu sẽ bị xóa khi lưu.' : 'Để trống để giữ giá trị hiện tại.'}
                  disabled={updateIntegration.isPending || clearClientSecret}
                  autoComplete="new-password"
                />
                <Controller
                  control={form.control}
                  name="clearClientSecret"
                  render={({ field }) => (
                    <Checkbox
                      checked={field.value}
                      onChange={(checked) => handleClearToggle('clientSecret', 'clearClientSecret', checked)}
                      disabled={updateIntegration.isPending || !integration.managedInDatabase}
                      label="Xóa giá trị trong cơ sở dữ liệu khi lưu"
                    />
                  )}
                />
              </div>
            </div>
          </IntegrationSection>

          <IntegrationSection
            title="Cấu hình thanh toán"
            description="Các trường hiển thị cấu hình đang được áp dụng."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="environment"
                label="Môi trường"
                placeholder="Ví dụ: sandbox"
                hint="Nhập tên môi trường PayPal mà hệ thống hỗ trợ."
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="baseUrl"
                label="URL gốc"
                placeholder="https://api-m.sandbox.paypal.com"
                disabled={updateIntegration.isPending}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="returnUrl"
                label="URL quay lại"
                placeholder="https://admin.example.com/payments/paypal/return"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="cancelUrl"
                label="URL khi hủy"
                placeholder="https://admin.example.com/payments/paypal/cancel"
                disabled={updateIntegration.isPending}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="currency"
                label="Tiền tệ"
                placeholder="USD"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="webhookId"
                label="Webhook ID"
                placeholder="Mã webhook (không bắt buộc)"
                disabled={updateIntegration.isPending}
              />
            </div>
          </IntegrationSection>

          <IntegrationSection
            title="Giao diện thanh toán"
            description="Thông tin hiển thị cho người mua trên PayPal, không bắt buộc."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                name="brandName"
                label="Tên thương hiệu"
                placeholder="Fashion Shop"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="locale"
                label="Mã ngôn ngữ và vùng"
                placeholder="en-US"
                disabled={updateIntegration.isPending}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <FormField
                name="userAction"
                label="Hành động của người mua"
                placeholder="PAY_NOW"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="paymentMethodPreference"
                label="Tùy chọn phương thức thanh toán"
                placeholder="IMMEDIATE_PAYMENT_REQUIRED"
                disabled={updateIntegration.isPending}
              />
              <FormField
                name="shippingPreference"
                label="Tùy chọn giao hàng"
                placeholder="SET_PROVIDED_ADDRESS"
                disabled={updateIntegration.isPending}
              />
            </div>
          </IntegrationSection>

          <IntegrationSection
            title="Quy đổi tiền tệ"
            description="Đơn hàng vẫn tính bằng VND. Tỷ giá VND/USD được lưu cùng từng khoản thanh toán PayPal."
          >
            <div className="space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="grid gap-4 md:grid-cols-3">
                <FormField
                  name="conversionRateVndToUsd"
                  label="Số VND cho 1 USD"
                  type="number"
                  placeholder="26000"
                  hint={`Nguồn tỷ giá: ${integration.conversionRateSource}. Bắt buộc khi bật PayPal.`}
                  disabled={updateIntegration.isPending}
                />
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
            </div>
          </IntegrationSection>

          <div className="flex justify-end">
            <Button type="submit" isLoading={updateIntegration.isPending}>
              {updateIntegration.isPending ? 'Đang lưu…' : 'Lưu cấu hình PayPal'}
            </Button>
          </div>
        </form>
      </FormProvider>
    </IntegrationCard>
  );
}
