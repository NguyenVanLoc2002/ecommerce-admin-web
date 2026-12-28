import { Modal } from '@/shared/components/ui/Modal';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { labels } from '@/shared/components/integrations/credentialLabels';
import { useEffect, useId, useState, useRef } from 'react';
import { Controller, FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/shared/components/ui/Button';
import { CredentialField, type Mode } from '@/shared/components/integrations/CredentialField';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { Toggle } from '@/shared/components/ui/Toggle';
import { ErrorCard } from '@/shared/components/feedback';
import { FormField } from '@/shared/components/form/FormField';
import { AppError } from '@/shared/types/api.types';
import { toast } from '@/shared/stores/uiStore';
import { usePaypalPaymentIntegration } from '../hooks/usePaypalPaymentIntegration';
import { useUpdatePaypalPaymentIntegration } from '../hooks/useUpdatePaypalPaymentIntegration';
import {
  paypalPaymentIntegrationSchema,
  type PaypalPaymentIntegrationFormValues,
} from '../schemas/paymentIntegrationSchema';
import {
  buildPaypalIntegrationPayload,
  mapPaypalIntegrationToFormValues,
  paymentEnvironmentLabel,
  paymentFieldLabel,
} from '../utils/paymentIntegrationForm';
import {
  IntegrationCard,
  IntegrationCardSkeleton,
  IntegrationNotice,
  IntegrationSection,
  PaymentConfigurationSummary,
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
  const formId = useId();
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
  } = form;

  useEffect(() => {
    if (!integrationQuery.data || isDirty || updateIntegration.isPending) {
      return;
    }

    form.reset(mapPaypalIntegrationToFormValues(integrationQuery.data));
  }, [form, integrationQuery.data, isDirty, updateIntegration.isPending]);

  const integration = integrationQuery.data;
  const rootError = errors.root?.server?.message;
  const { confirm } = useConfirmDialog();
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const busy = useRef(false);
  const [editing, edit] = useState(false);
  const access = useStaffSessionPermissions({
    refetchOnWindowFocus: true,
    refetchInterval: editing ? 15000 : undefined,
  });
  const allowed = (code: string) =>
    access.isSuccess &&
    access.data.active &&
    access.data.permissions.some((g) => g.code === code && g.allowed);
  const canWrite = allowed('payment.write');
  const canRead = allowed('payment.read');
  useEffect(() => {
    if (!canWrite || !canRead) {
      edit(false);
      setModes({});
      form.reset(
        integration && canRead ? mapPaypalIntegrationToFormValues(integration) : DEFAULT_VALUES,
      );
    }
  }, [canWrite, canRead, form, integration]);

  const [uncertain, setUncertain] = useState(false);
  const credentials = { clientId: 'Mã ứng dụng (Client ID)', clientSecret: 'Khóa bí mật ứng dụng' } as const;
  const handleSubmit = form.handleSubmit(async (values) => {
    clearErrors();

    if (!canWrite || !canRead || busy.current || uncertain || !integration) return;
    const names = Object.keys(credentials) as Array<keyof typeof credentials>;
    for (const name of names) {
      if (modes[name] === 'replace' && !values[name]?.trim()) {
        setError(
          name,
          { message: 'Nhập giá trị mới hoặc chọn Giữ nguyên.' },
          { shouldFocus: true },
        );
        return;
      }
    }
    const payload = buildPaypalIntegrationPayload(values, form.formState.dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast.info('Không có thay đổi nào trong cấu hình PayPal.');
      return;
    }

    busy.current = true;
    try {
      const actions = names.map(
        (name) => credentials[name] + ' — ' + labels[modes[name] ?? 'keep'],
      );
      const fields = Object.keys(payload).filter(
        (field) => !(field in credentials) && field !== 'environment' && field !== 'enabled',
      );
      if (
        !(await confirm({
          title: 'Xác nhận cấu hình thanh toán',
          description: [
            'Môi trường ' + paymentEnvironmentLabel(integration.environment) + ' → ' + paymentEnvironmentLabel(values.environment),
            values.enabled ? 'Bật thanh toán' : 'Tắt thanh toán',
            ...actions,
            ...(fields.length ? ['Trường thay đổi ' + fields.map(paymentFieldLabel).join(', ')] : []),
          ].join(' · '),
          confirmLabel: 'Xác nhận lưu',
          cancelLabel: 'Hủy',
        }))
      )
        return;

      const fresh = await access.refetch();
      if (
        !fresh.isSuccess ||
        !fresh.data.active ||
        !['payment.read', 'payment.write'].every((code) =>
          fresh.data.permissions.some((g) => g.allowed && g.code === code),
        )
      )
        return;
      const savedIntegration = await updateIntegration.mutateAsync(payload);
      form.reset(mapPaypalIntegrationToFormValues(savedIntegration));
      setModes({});
      edit(false);
      toast.success('Đã lưu cấu hình PayPal.');
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        for (const { field } of error.fieldErrors)
          setError(field as Path<PaypalPaymentIntegrationFormValues>, {
            message: 'Kiểm tra lại giá trị cấu hình.',
          });
      } else {
        setUncertain(true);
      }
    } finally {
      busy.current = false;
    }
  });

  if (access.isPending || (integrationQuery.isLoading && !integration)) {
    return <IntegrationCardSkeleton />;
  }

  if (!canRead)
    return (
      <ErrorCard
        message="Không thể xác minh quyền đọc cấu hình."
        onRetry={() => void access.refetch()}
      />
    );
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

  const closeEditor = () => {
    if (busy.current) return;
    if (isDirty && !window.confirm('Bỏ thay đổi chưa lưu?')) return;
    form.reset(mapPaypalIntegrationToFormValues(integration));
    setModes({});
    edit(false);
  };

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
          Đối tác đang dùng cấu hình từ biến môi trường máy chủ. Khi lưu, cấu hình trong cơ sở dữ
          liệu được ưu tiên; trường để trống vẫn có thể dùng giá trị từ biến môi trường.
        </IntegrationNotice>
      ) : (
        <IntegrationNotice variant="warning">
          Đối tác dùng cấu hình trong cơ sở dữ liệu. Để trống ô thông tin xác thực để giữ nguyên giá
          trị hiện tại. Xóa thông tin xác thực chỉ xóa giá trị trong cơ sở dữ liệu, không xóa giá
          trị từ biến môi trường.
        </IntegrationNotice>
      )}

      <PaymentConfigurationSummary
        enabled={integration.enabled}
        environment={integration.environment}
        connectTimeoutMs={integration.connectTimeoutMs}
        readTimeoutMs={integration.readTimeoutMs}
        credentials={[
          { label: 'Mã ứng dụng (Client ID)', configured: integration.hasClientId },
          { label: 'Khóa bí mật ứng dụng', configured: integration.hasClientSecret },
        ]}
        connections={[
          { label: 'Cấu hình nhận thông báo', configured: Boolean(integration.webhookId?.trim()) },
          { label: 'API PayPal', configured: Boolean(integration.baseUrl?.trim()) },
          { label: 'Chuyển hướng thành công', configured: Boolean(integration.returnUrl?.trim()) },
          { label: 'Chuyển hướng khi hủy', configured: Boolean(integration.cancelUrl?.trim()) },
        ]}
        requirements={[
          { label: 'Tỷ giá VND/USD', configured: (integration.conversionRateVndToUsd ?? 0) > 0 },
          { label: 'Tiền tệ USD', configured: integration.currency?.toUpperCase() === 'USD' },
        ]}
        settings={[
          { label: 'Tiền tệ', value: integration.currency },
          { label: 'Ngôn ngữ và khu vực', value: integration.locale },
          { label: 'Tên hiển thị', value: integration.brandName?.trim() ? 'Đã cấu hình' : null },
          { label: 'Tỷ giá VND/USD', value: integration.conversionRateVndToUsd },
          { label: 'Thao tác người dùng', value: integration.userAction },
          { label: 'Tùy chọn thanh toán', value: integration.paymentMethodPreference },
          { label: 'Tùy chọn giao hàng', value: integration.shippingPreference },
        ]}
      />
      <Button onClick={() => edit(true)}>{canWrite ? 'Chỉnh cấu hình' : 'Xem cấu hình'}</Button>
      <Modal
        open={editing}
        size="full"
        title="Cấu hình PayPal"
        closeDisabled={updateIntegration.isPending}
        onClose={closeEditor}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={closeEditor}
              disabled={updateIntegration.isPending}
            >
              {canWrite ? 'Hủy' : 'Đóng'}
            </Button>
            {canWrite && (
              <Button type="submit" form={formId} disabled={uncertain} isLoading={updateIntegration.isPending}>
                {updateIntegration.isPending ? 'Đang lưu…' : 'Lưu cấu hình PayPal'}
              </Button>
            )}
          </>
        }
      >
        {rootError && (
          <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700">
            {rootError}
          </div>
        )}

        {uncertain && (
          <div role="alert">
            Chưa xác minh được kết quả lưu.{' '}
            <Button type="button" onClick={() => window.location.reload()}>
              Tải lại cấu hình
            </Button>
          </div>
        )}
        <FormProvider {...form}>
          <form id={formId} onSubmit={(event) => void handleSubmit(event)} className="space-y-6" noValidate>
            <fieldset
              disabled={!canWrite || uncertain || updateIntegration.isPending}
              className="min-w-0 space-y-6"
            >
              <Controller
                control={form.control}
                name="enabled"
                render={({ field }) => (
                  <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-gray-900">Bật đối tác thanh toán</p>
                      <p className="text-xs text-gray-500">
                        Chỉ bật khi cấu hình từ cơ sở dữ liệu và biến môi trường đã có đủ thông tin
                        bắt buộc.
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
                  <SecretStatusCard label="Mã ứng dụng (Client ID)" configured={integration.hasClientId} />
                  <SecretStatusCard
                    label="Khóa bí mật ứng dụng"
                    configured={integration.hasClientSecret}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <CredentialField
                    name="clientId"
                    label="Mã ứng dụng (Client ID)"
                    mode={modes.clientId ?? 'keep'}
                    canClear={integration.managedInDatabase}
                    disabled={updateIntegration.isPending}
                    change={(mode) => setModes((prev) => ({ ...prev, clientId: mode }))}
                  />

                  <CredentialField
                    name="clientSecret"
                    label="Khóa bí mật ứng dụng"
                    mode={modes.clientSecret ?? 'keep'}
                    canClear={integration.managedInDatabase}
                    disabled={updateIntegration.isPending}
                    change={(mode) => setModes((prev) => ({ ...prev, clientSecret: mode }))}
                  />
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
                    label="Địa chỉ máy chủ API"
                    placeholder="https://api-m.sandbox.paypal.com"
                    disabled={updateIntegration.isPending}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    name="returnUrl"
                    label="Địa chỉ chuyển hướng khi thành công"
                    placeholder="https://admin.example.com/payments/paypal/return"
                    disabled={updateIntegration.isPending}
                  />
                  <FormField
                    name="cancelUrl"
                    label="Địa chỉ chuyển hướng khi hủy"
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
                    label="Mã cấu hình thông báo (Webhook ID)"
                    placeholder="Mã cấu hình thông báo (không bắt buộc)"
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
                    placeholder="Ví dụ Cửa hàng LOCEN"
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
                    hint="PAY_NOW hiển thị nút thanh toán ngay."
                    disabled={updateIntegration.isPending}
                  />
                  <FormField
                    name="paymentMethodPreference"
                    label="Tùy chọn phương thức thanh toán"
                    placeholder="IMMEDIATE_PAYMENT_REQUIRED"
                    hint="Giá trị này yêu cầu thanh toán ngay."
                    disabled={updateIntegration.isPending}
                  />
                  <FormField
                    name="shippingPreference"
                    label="Tùy chọn giao hàng"
                    placeholder="SET_PROVIDED_ADDRESS"
                    hint="Giá trị này dùng địa chỉ giao hàng đã cung cấp."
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
                      hint={integration.conversionRateSource === 'ADMIN_CONFIG'
                        ? 'Nguồn tỷ giá từ cấu hình quản trị. Bắt buộc nhập khi bật PayPal.'
                        : 'Nguồn tỷ giá từ cấu hình môi trường. Bắt buộc nhập khi bật PayPal.'}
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
            </fieldset>
          </form>
        </FormProvider>
      </Modal>
    </IntegrationCard>
  );
}
