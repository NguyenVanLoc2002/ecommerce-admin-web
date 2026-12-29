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
import { useMomoPaymentIntegration } from '../hooks/useMomoPaymentIntegration';
import { useUpdateMomoPaymentIntegration } from '../hooks/useUpdateMomoPaymentIntegration';
import {
  momoPaymentIntegrationSchema,
  type MomoPaymentIntegrationFormValues,
} from '../schemas/paymentIntegrationSchema';
import {
  buildMomoIntegrationPayload,
  mapMomoIntegrationToFormValues,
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
  const formId = useId();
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
  } = form;

  useEffect(() => {
    if (!integrationQuery.data || isDirty || updateIntegration.isPending) {
      return;
    }

    form.reset(mapMomoIntegrationToFormValues(integrationQuery.data));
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
        integration && canRead ? mapMomoIntegrationToFormValues(integration) : DEFAULT_VALUES,
      );
    }
  }, [canWrite, canRead, form, integration]);

  const [uncertain, setUncertain] = useState(false);
  const credentials = {
    partnerCode: 'Mã đối tác',
    accessKey: 'Khóa truy cập',
    secretKey: 'Khóa bí mật',
  } as const;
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
    const payload = buildMomoIntegrationPayload(values, form.formState.dirtyFields);
    if (Object.keys(payload).length === 0) {
      toast.info('Không có thay đổi nào trong cấu hình MoMo.');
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
      form.reset(mapMomoIntegrationToFormValues(savedIntegration));
      setModes({});
      edit(false);
      toast.success('Đã lưu cấu hình MoMo.');
    } catch (error) {
      if (error instanceof AppError && error.fieldErrors?.length) {
        for (const { field } of error.fieldErrors)
          setError(field as Path<MomoPaymentIntegrationFormValues>, {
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

  const closeEditor = () => {
    if (busy.current) return;
    if (isDirty && !window.confirm('Bỏ thay đổi chưa lưu?')) return;
    form.reset(mapMomoIntegrationToFormValues(integration));
    setModes({});
    edit(false);
  };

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
          { label: 'Mã đối tác', configured: integration.hasPartnerCode },
          { label: 'Khóa truy cập', configured: integration.hasAccessKey },
          { label: 'Khóa bí mật', configured: integration.hasSecretKey },
        ]}
        connections={[
          { label: 'Tạo thanh toán', configured: Boolean(integration.createUrl?.trim()) },
          { label: 'Chuyển hướng', configured: Boolean(integration.redirectUrl?.trim()) },
          { label: 'Thông báo thanh toán (IPN)', configured: Boolean(integration.ipnUrl?.trim()) },
        ]}
        requirements={[
          { label: 'Loại yêu cầu', configured: Boolean(integration.requestType?.trim()) },
          { label: 'Ngôn ngữ', configured: Boolean(integration.lang?.trim()) },
        ]}
        settings={[
          { label: 'Loại yêu cầu', value: integration.requestType },
          { label: 'Ngôn ngữ', value: integration.lang },
        ]}
      />
      <Button onClick={() => edit(true)}>{canWrite ? 'Chỉnh cấu hình' : 'Xem cấu hình'}</Button>
      <Modal
        open={editing}
        size="full"
        title="Cấu hình MoMo"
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
                {updateIntegration.isPending ? 'Đang lưu…' : 'Lưu cấu hình MoMo'}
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
                <div className="grid gap-3 md:grid-cols-3">
                  <SecretStatusCard label="Mã đối tác" configured={integration.hasPartnerCode} />
                  <SecretStatusCard label="Khóa truy cập" configured={integration.hasAccessKey} />
                  <SecretStatusCard label="Khóa bí mật" configured={integration.hasSecretKey} />
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <CredentialField
                    name="partnerCode"
                    label="Mã đối tác"
                    mode={modes.partnerCode ?? 'keep'}
                    canClear={integration.managedInDatabase}
                    disabled={updateIntegration.isPending}
                    change={(mode) => setModes((prev) => ({ ...prev, partnerCode: mode }))}
                  />

                  <CredentialField
                    name="accessKey"
                    label="Khóa truy cập"
                    mode={modes.accessKey ?? 'keep'}
                    canClear={integration.managedInDatabase}
                    disabled={updateIntegration.isPending}
                    change={(mode) => setModes((prev) => ({ ...prev, accessKey: mode }))}
                  />

                  <CredentialField
                    name="secretKey"
                    label="Khóa bí mật"
                    mode={modes.secretKey ?? 'keep'}
                    canClear={integration.managedInDatabase}
                    disabled={updateIntegration.isPending}
                    change={(mode) => setModes((prev) => ({ ...prev, secretKey: mode }))}
                  />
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
                    placeholder="Ví dụ captureWallet"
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
                    label="Địa chỉ nhận thông báo thanh toán (IPN)"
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
            </fieldset>
          </form>
        </FormProvider>
      </Modal>
    </IntegrationCard>
  );
}
