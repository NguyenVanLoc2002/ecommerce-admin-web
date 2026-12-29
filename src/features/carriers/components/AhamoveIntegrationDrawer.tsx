import { getAdminFieldErrorMessage } from '@/shared/utils/adminErrorMessages';
import { CredentialField, type Mode } from '@/shared/components/integrations/CredentialField';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { useStaffSessionPermissions } from '@/features/users/hooks/useStaffPermissions';
import { useEffect, useRef, useState } from 'react';
import { Controller, FormProvider, useForm, type Path } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { routes } from '@/constants/routes';
import {
  CircleAlert,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  ShieldEllipsis,
  Webhook,
} from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { Drawer } from '@/shared/components/ui/Drawer';
import { Modal } from '@/shared/components/ui/Modal';
import { Spinner } from '@/shared/components/ui/Spinner';
import { Toggle } from '@/shared/components/ui/Toggle';
import { FormField } from '@/shared/components/form/FormField';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { useActiveWarehouseOptions } from '@/shared/hooks/useActiveWarehouseOptions';
import { IntegrationErrorAlert } from '@/shared/components/integrations/IntegrationErrorAlert';
import { cleanParams } from '@/shared/utils/cleanParams';
import { formatDateTime, formatDateTimeSeconds } from '@/shared/utils/formatDate';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { getPhase3AdminErrorMessage } from '@/shared/utils/adminPhase3Errors';
import { useAhamoveIntegration } from '../hooks/useAhamoveIntegration';
import { useAhamoveWebhookSetup } from '../hooks/useAhamoveWebhookSetup';
import { useGenerateAhamoveWebhookToken } from '../hooks/useGenerateAhamoveWebhookToken';
import { useTestAhamoveConnection } from '../hooks/useTestAhamoveConnection';
import { useUpdateAhamoveIntegration } from '../hooks/useUpdateAhamoveIntegration';
import {
  ahamoveIntegrationSchema,
  type AhamoveIntegrationFormValues,
} from '../schemas/ahamoveIntegrationSchema';
import type {
  AhamoveConnectionTestResponse,
  AhamoveIntegration,
  AhamoveWebhookTokenResponse,
  Carrier,
  TestAhamoveConnectionRequest,
  UpdateAhamoveIntegrationRequest,
} from '../types/carrier.types';
import {
  formatMissingQuoteFields,
  getAhamoveConnectionResultPresentation,
  getAhamoveQuoteHealthPresentation,
  normalizeMissingQuoteFields,
} from '../utils/ahamoveQuoteHealth';
import { CarrierConnectionBadge } from './CarrierConnectionBadge';

interface AhamoveIntegrationDrawerProps {
  open: boolean;
  onClose: () => void;
  carrier?: Carrier;
  inline?: boolean;
}

const DEFAULT_FORM_VALUES: AhamoveIntegrationFormValues = {
  apiKey: null,
  secretKey: null,
  webhookSecret: null,
  baseUrl: null,
  enabled: false,
  phone: null,
  brandName: null,
  pickupWarehouseId: null,
  defaultServiceCode: null,
  defaultPaymentMethod: null,
};

function mapIntegrationToFormValues(integration: AhamoveIntegration): AhamoveIntegrationFormValues {
  return {
    apiKey: null,
    secretKey: null,
    webhookSecret: null,
    baseUrl: integration.baseUrl ?? null,
    enabled: integration.enabled,
    phone: integration.phone ?? null,
    brandName: integration.brandName ?? null,
    pickupWarehouseId: integration.pickupWarehouseId ?? null,
    defaultServiceCode: integration.defaultServiceCode ?? null,
    defaultPaymentMethod: integration.defaultPaymentMethod ?? null,
  };
}

function buildSavePayload(values: AhamoveIntegrationFormValues): UpdateAhamoveIntegrationRequest {
  return cleanParams({
    apiKey: values.apiKey,
    secretKey: values.secretKey,
    webhookSecret: values.webhookSecret,
    baseUrl: values.baseUrl,
    enabled: values.enabled,
    phone: values.phone,
    brandName: values.brandName,
    pickupWarehouseId: values.pickupWarehouseId ?? undefined,
    defaultServiceCode: values.defaultServiceCode ?? undefined,
    defaultPaymentMethod: values.defaultPaymentMethod ?? undefined,
  }) as UpdateAhamoveIntegrationRequest;
}

function buildTestPayload(
  values: AhamoveIntegrationFormValues,
  integration: AhamoveIntegration | undefined,
): TestAhamoveConnectionRequest {
  const normalizedBaseUrl = values.baseUrl?.trim() || null;
  const normalizedPhone = values.phone?.trim() || null;

  return cleanParams({
    apiKey: values.apiKey,
    baseUrl:
      normalizedBaseUrl && normalizedBaseUrl !== (integration?.baseUrl ?? null)
        ? normalizedBaseUrl
        : undefined,
    phone:
      normalizedPhone && normalizedPhone !== (integration?.phone ?? null)
        ? normalizedPhone
        : undefined,
  }) as TestAhamoveConnectionRequest;
}

function Section({
  title,
  description,
  children,
  accent,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  accent?: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          <p className="mt-1 text-sm text-gray-500">{description}</p>
        </div>
        {accent}
      </div>
      <div className="space-y-4 px-5 py-4">{children}</div>
    </section>
  );
}

function SecretState({
  label,
  saved,
  detail,
}: {
  label: string;
  saved: boolean;
  detail?: string | null;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-800">{label}</p>
          {detail && <p className="mt-1 font-mono text-xs text-gray-500">{detail}</p>}
        </div>
        <Badge variant={saved ? 'success' : 'default'}>{saved ? 'Đã lưu' : 'Chưa lưu'}</Badge>
      </div>
    </div>
  );
}

function ValueRow({
  label,
  value,
  action,
}: {
  label: string;
  value: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-gray-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">{label}</p>
        <div className="mt-1 min-w-0 break-all text-sm text-gray-900">{value}</div>
      </div>
      {action}
    </div>
  );
}

function ResultPanel({ result }: { result: AhamoveConnectionTestResponse }) {
  const presentation = getAhamoveConnectionResultPresentation(result);
  const missingQuoteFields = normalizeMissingQuoteFields(result.missingQuoteFields);
  const panelClassName = {
    success: 'border-success-200 bg-success-50',
    warning: 'border-warning-200 bg-warning-50',
    danger: 'border-danger-200 bg-danger-50',
    info: 'border-info-200 bg-info-50',
    default: 'border-gray-200 bg-gray-50',
  }[presentation.variant];

  return (
    <div className={['rounded-xl border px-4 py-3', panelClassName].join(' ')}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={presentation.variant} dot>
          {presentation.title}
        </Badge>
        <Badge variant="default">{result.status}</Badge>
      </div>
      <p className="mt-3 text-sm text-gray-800">{result.message}</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Địa chỉ máy chủ API đã xác định
          </p>
          <p className="mt-1 break-all text-sm text-gray-800">
            {result.resolvedBaseUrl ?? 'Chưa xác định'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Điện thoại đã xác định
          </p>
          <p className="mt-1 text-sm text-gray-800">{result.resolvedPhone ?? 'Chưa xác định'}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Khả năng báo giá
          </p>
          <p className="mt-1 text-sm text-gray-800">
            {result.quoteReady === true
              ? 'Sẵn sàng'
              : result.quoteReady === false
                ? 'Chưa sẵn sàng'
                : 'Chưa có thông tin'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Xác minh báo giá
          </p>
          <p className="mt-1 text-sm text-gray-800">
            {result.quoteVerified === true
              ? 'Đã xác minh qua kiểm tra báo giá'
              : result.quoteReady === true
                ? 'Phản hồi chưa xác minh báo giá'
                : 'Chưa xác minh'}
          </p>
        </div>
      </div>
      {missingQuoteFields.length ? (
        <div className="mt-3 rounded-xl border border-warning-200 bg-white/70 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-warning-800">
            Trường báo giá còn thiếu
          </p>
          <p className="mt-1 text-sm text-warning-900">{missingQuoteFields.join(', ')}</p>
        </div>
      ) : null}
    </div>
  );
}

function QuoteHealthIndicator({
  quoteReady,
  quoteVerified,
  missingQuoteFields,
}: {
  quoteReady: boolean | null | undefined;
  quoteVerified: boolean | null | undefined;
  missingQuoteFields: string[] | null | undefined;
}) {
  const presentation = getAhamoveQuoteHealthPresentation({
    quoteReady,
    quoteVerified,
    missingQuoteFields,
  });

  return (
    <Badge variant={presentation.variant} dot>
      {presentation.label}
    </Badge>
  );
}

function getAhamoveLoadMessage(error: unknown) {
  if (error instanceof AppError) {
    if (error.code.includes('NOT_FOUND')) {
      return 'Không tải được cấu hình AhaMove. Kiểm tra liên kết với AhaMove rồi thử lại.';
    }

    if (error.code.includes('FORBIDDEN') || error.code.includes('ACCESS_DENIED')) {
      return 'Bạn không có quyền quản lý tích hợp.';
    }

    return 'Không tải được cấu hình đối tác.';
  }

  return 'Không tải được cấu hình đối tác.';
}

export function AhamoveIntegrationDrawer({
  open,
  onClose,
  carrier,
  inline = false,
}: AhamoveIntegrationDrawerProps) {
  const { confirm } = useConfirmDialog();
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const access = useStaffSessionPermissions({ refetchOnWindowFocus: true });
  const canWrite =
    access.isSuccess &&
    access.data.active &&
    access.data.permissions.some((g) => g.code === 'carrier.write' && g.allowed);
  const form = useForm<AhamoveIntegrationFormValues>({
    resolver: zodResolver(ahamoveIntegrationSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });
  const [testResult, setTestResult] = useState<AhamoveConnectionTestResponse | null>(null);
  const [showSetupInstructions, setShowSetupInstructions] = useState(false);
  const [tokenResponse, setTokenResponse] = useState<AhamoveWebhookTokenResponse | null>(null);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const initializedCarrierIdRef = useRef<string | null>(null);

  const integrationQuery = useAhamoveIntegration(
    carrier?.id,
    open && carrier?.providerType === 'AHAMOVE',
  );
  const webhookSetupQuery = useAhamoveWebhookSetup(
    carrier?.id,
    open && carrier?.providerType === 'AHAMOVE' && showSetupInstructions,
  );
  const updateAhamoveIntegration = useUpdateAhamoveIntegration();
  const warehouseOptionsQuery = useActiveWarehouseOptions();
  const testAhamoveConnection = useTestAhamoveConnection();
  const generateWebhookToken = useGenerateAhamoveWebhookToken();

  const {
    clearErrors,
    formState: { errors, isDirty },
    setError,
  } = form;

  useEffect(() => {
    if (open) {
      return;
    }

    initializedCarrierIdRef.current = null;
    setShowSetupInstructions(false);
    setTestResult(null);
    setTokenResponse(null);
    setTokenModalOpen(false);
    clearErrors();
    form.reset(DEFAULT_FORM_VALUES);
  }, [clearErrors, form, open]);

  useEffect(() => {
    const integration = integrationQuery.data;
    if (!open || !carrier || !integration) {
      return;
    }

    if (initializedCarrierIdRef.current === carrier.id) {
      return;
    }

    form.reset(mapIntegrationToFormValues(integration));
    initializedCarrierIdRef.current = carrier.id;
  }, [carrier, form, integrationQuery.data, open]);

  const rootError = errors.root?.server?.message;
  const integration = integrationQuery.data;
  const rawWebhookToken = tokenResponse?.token ?? null;
  const quoteHealth = getAhamoveQuoteHealthPresentation({
    quoteReady: integration?.quoteReady,
    quoteVerified: integration?.quoteVerified,
    missingQuoteFields: integration?.missingQuoteFields,
  });
  const missingQuoteFields = normalizeMissingQuoteFields(integration?.missingQuoteFields);
  const pickupWarehouseOptions = (warehouseOptionsQuery.data ?? []).map((warehouse) => ({
    value: warehouse.id,
    label: `${warehouse.name} (${warehouse.code})`,
  }));

  const handleSave = form.handleSubmit(async (values) => {
    if (!carrier) {
      return;
    }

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
      const savedIntegration = await updateAhamoveIntegration.mutateAsync({
        id: carrier.id,
        body: buildSavePayload(values),
      });
      form.reset(mapIntegrationToFormValues(savedIntegration));
      setModes({});
      initializedCarrierIdRef.current = carrier.id;
      setTestResult(null);
      toast.success('Đã lưu cấu hình AhaMove.');
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<AhamoveIntegrationFormValues>, { message: getAdminFieldErrorMessage(message) });
          });
          return;
        }

        setError('root.server', {
          message: getPhase3AdminErrorMessage(error, 'Không lưu được cấu hình AhaMove.'),
        });
        return;
      }

      setError('root.server', { message: 'Không lưu được cấu hình AhaMove.' });
    }
  });

  const handleTestConnection = async () => {
    if (!carrier) {
      return;
    }

    clearErrors('root.server');

    const validationPassed = await form.trigger(['apiKey', 'baseUrl', 'phone']);
    if (!validationPassed) {
      return;
    }

    try {
      const result = await testAhamoveConnection.mutateAsync({
        id: carrier.id,
        body: buildTestPayload(form.getValues(), integration),
      });
      setTestResult(result);
      toast.success(result.success ? 'Đã kiểm tra kết nối.' : 'Kiểm tra kết nối thất bại.');
    } catch (error) {
      const message =
        error instanceof AppError
          ? getPhase3AdminErrorMessage(error, 'Không kiểm tra được kết nối AhaMove.')
          : 'Không kiểm tra được kết nối AhaMove.';

      setTestResult({
        success: false,
        status: 'FAILED',
        message,
        resolvedBaseUrl: null,
        resolvedPhone: null,
        quoteReady: null,
        quoteVerified: null,
        missingQuoteFields: null,
      });
    }
  };

  const handleGenerateToken = async () => {
    if (!carrier) {
      return;
    }

    try {
      const nextToken = await generateWebhookToken.mutateAsync(carrier.id);
      setTokenResponse(nextToken);
      setTokenModalOpen(true);
      setShowSetupInstructions(true);
      toast.success('Đã tạo mã xác thực thông báo.');
    } catch (error) {
      const message =
        error instanceof AppError
          ? getPhase3AdminErrorMessage(error, 'Không tạo được mã xác thực thông báo.')
          : 'Không tạo được mã xác thực thông báo.';

      toast.error(message);
    }
  };

  const isBusy =
    updateAhamoveIntegration.isPending ||
    testAhamoveConnection.isPending ||
    generateWebhookToken.isPending;
  const canManageIntegration = Boolean(carrier && integration);
  const requestClose = () => {
    if (isBusy) return;
    if (isDirty && !window.confirm('Bỏ thay đổi cấu hình AhaMove chưa lưu?')) return;
    onClose();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={requestClose}
        title={carrier ? `Cấu hình ${carrier.name}` : 'Cấu hình AhaMove'}
        description="Thông tin xác thực, kho lấy hàng và mặc định vận chuyển được lưu cùng lúc. Không hiển thị lại khóa đã lưu."
        size="lg"
        inline={inline}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isBusy}>
              Đóng
            </Button>
            <Button
              onClick={() => void handleSave()}
              isLoading={updateAhamoveIntegration.isPending}
              disabled={!canWrite || !canManageIntegration || isBusy || form.formState.isSubmitting}
            >
              {updateAhamoveIntegration.isPending
                ? 'Đang lưu…'
                : isDirty
                  ? 'Lưu thay đổi'
                  : 'Đã lưu'}
            </Button>
          </>
        }
      >
        {!carrier ? null : (
          <FormProvider {...form}>
            <div className="space-y-5">
              <p
                role="status"
                aria-live="polite"
                className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-600"
              >
                {updateAhamoveIntegration.isPending
                  ? 'Đang lưu cấu hình…'
                  : isDirty
                    ? 'Có thay đổi chưa lưu. Khi lưu, hệ thống sẽ áp dụng tất cả thay đổi.'
                    : 'Đã lưu cấu hình.'}
              </p>

              {integrationQuery.isLoading && !integration ? (
                <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-4 text-sm text-gray-600">
                  <Spinner size="sm" />
                  Đang tải cấu hình AhaMove…
                </div>
              ) : null}

              {integrationQuery.isError && !integration ? (
                <IntegrationErrorAlert
                  title="Không tải được cấu hình AhaMove."
                  message={getAhamoveLoadMessage(integrationQuery.error)}
                  onRetry={() => void integrationQuery.refetch()}
                />
              ) : null}

              {rootError && (
                <div className="rounded-xl border border-danger-200 bg-danger-50 px-4 py-4 text-sm text-danger-700">
                  {rootError}
                </div>
              )}

              <div className="rounded-2xl border border-gray-200 bg-slate-950 px-5 py-5 text-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={carrier.status === 'ACTIVE' ? 'success' : 'default'} dot>
                    Danh mục {carrier.status === 'ACTIVE' ? 'đang bật' : 'đang tắt'}
                  </Badge>
                  <Badge variant={carrier.configEnabled ? 'success' : 'default'} dot>
                    {carrier.configEnabled == null
                      ? 'Chưa thiết lập'
                      : carrier.configEnabled ? 'Cấu hình đang bật' : 'Cấu hình đang tắt'}
                  </Badge>
                  <CarrierConnectionBadge
                    status={integration?.connectionStatus ?? carrier.connectionStatus}
                    hasConfiguration={carrier.configEnabled != null}
                  />
                  <QuoteHealthIndicator
                    quoteReady={integration?.quoteReady}
                    quoteVerified={integration?.quoteVerified}
                    missingQuoteFields={integration?.missingQuoteFields}
                  />
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-slate-400">
                      Trạng thái danh mục
                    </p>
                    <p className="mt-1 text-sm text-slate-100">
                      Quyết định nhân viên có thể chọn đối tác khi tạo vận đơn hay không.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-slate-400">
                      Bật cấu hình
                    </p>
                    <p className="mt-1 text-sm text-slate-100">
                      Cho phép dùng cấu hình AhaMove đã lưu khi gửi yêu cầu vận chuyển.
                    </p>
                  </div>
                </div>
              </div>

              <Section
                title="Thông tin xác thực"
                description="Hệ thống không hiển thị lại khóa đã lưu. Chọn Giữ nguyên nếu không cần thay khóa."
                accent={<ShieldEllipsis className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <SecretState
                    label="Khóa API"
                    saved={integration?.hasApiKey ?? carrier.hasApiKey}
                  />
                  <SecretState
                    label="Khóa bí mật"
                    saved={integration?.hasSecretKey ?? carrier.hasSecretKey}
                  />
                  <SecretState
                    label="Khóa xác thực thông báo"
                    saved={integration?.hasWebhookSecret ?? carrier.hasWebhookSecret}
                    detail={integration?.maskedWebhookToken}
                  />
                </div>

                <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                  Chỉ có thể thay thế khóa. Không hiển thị lại giá trị đã lưu.
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <CredentialField
                    name="apiKey"
                    label="Khóa API"
                    mode={modes.apiKey ?? 'keep'}
                    change={(mode) => setModes((prev) => ({ ...prev, apiKey: mode }))}
                    canClear={false}
                    disabled={!canWrite || isBusy}
                  />
                  <CredentialField
                    name="secretKey"
                    label="Khóa bí mật"
                    mode={modes.secretKey ?? 'keep'}
                    change={(mode) => setModes((prev) => ({ ...prev, secretKey: mode }))}
                    canClear={false}
                    disabled={!canWrite || isBusy}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <CredentialField
                    name="webhookSecret"
                    label="Khóa xác thực thông báo"
                    mode={modes.webhookSecret ?? 'keep'}
                    change={(mode) => setModes((prev) => ({ ...prev, webhookSecret: mode }))}
                    canClear={false}
                    disabled={!canWrite || isBusy}
                  />
                  <FormField
                    name="baseUrl"
                    label="Địa chỉ máy chủ API"
                    placeholder="https://partner-apistg.ahamove.com"
                    disabled={isBusy}
                    hint="Nhập địa chỉ máy chủ API AhaMove cho môi trường này."
                  />
                </div>

                <Controller
                  control={form.control}
                  name="enabled"
                  render={({ field }) => (
                    <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900">Bật giao hàng AhaMove</p>
                        <p className="mt-1 text-sm text-gray-500">
                          Tắt để giữ đối tác trong danh mục và ngừng gửi yêu cầu đến hãng.
                        </p>
                      </div>
                      <Toggle
                        checked={field.value}
                        onChange={field.onChange}
                        disabled={isBusy}
                        label={field.value ? 'Đang bật' : 'Đang tắt'}
                      />
                    </div>
                  )}
                />
              </Section>

              <Section
                title="Kho lấy hàng"
                description="Chọn kho đang hoạt động để lấy hàng và báo giá AhaMove."
                accent={<ShieldCheck className="mt-1 h-4 w-4 text-gray-400" />}
              >
                {warehouseOptionsQuery.isError ? (
                  <IntegrationErrorAlert
                    title="Không tải được kho đang hoạt động."
                    message="Thử lại trước khi chọn kho lấy hàng."
                    onRetry={() => void warehouseOptionsQuery.refetch()}
                  />
                ) : (
                  <FormSelect
                    name="pickupWarehouseId"
                    label="Kho lấy hàng"
                    placeholder={
                      warehouseOptionsQuery.isLoading ? 'Đang tải kho…' : 'Chọn kho đang hoạt động'
                    }
                    options={pickupWarehouseOptions}
                    disabled={isBusy || warehouseOptionsQuery.isLoading}
                    hint="Kho cần có địa chỉ, tên và số điện thoại người liên hệ, vĩ độ và kinh độ."
                  />
                )}
                {missingQuoteFields.includes('pickupWarehouse') ? (
                  <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
                    Kho lấy hàng đã lưu không hoạt động, không khả dụng hoặc thiếu địa chỉ, liên hệ
                    hay tọa độ đã xác minh. Chưa thể báo giá hoặc đặt giao hàng AhaMove.
                    {integration?.pickupWarehouseId && (
                      <>
                        {' '}
                        <a
                          className="font-medium underline"
                          href={routes.warehouses.edit(integration.pickupWarehouseId)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Kiểm tra kho lấy hàng
                        </a>
                      </>
                    )}
                  </div>
                ) : null}
              </Section>

              <Section
                title="Tài khoản AhaMove"
                description="Thông tin dùng để xác thực và kiểm tra kết nối AhaMove."
                accent={<CircleAlert className="mt-1 h-4 w-4 text-warning-600" />}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    name="phone"
                    label="Điện thoại tài khoản"
                    placeholder="84338710667"
                    disabled={isBusy}
                    hint="Số điện thoại tài khoản dùng để xác thực với AhaMove."
                  />
                  <FormField
                    name="brandName"
                    label="Tên thương hiệu"
                    placeholder="Locen Studio"
                    disabled={isBusy}
                  />
                </div>
              </Section>

              <Section
                title="Mặc định vận chuyển"
                description="Giá trị mặc định khi tạo vận đơn và yêu cầu báo giá AhaMove."
                accent={<CircleAlert className="mt-1 h-4 w-4 text-warning-600" />}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    name="defaultServiceCode"
                    label="Mã dịch vụ mặc định"
                    placeholder="Ví dụ BIKE"
                    disabled={isBusy}
                    hint="Bắt buộc khi bật giao hàng AhaMove."
                  />
                  <FormField
                    name="defaultPaymentMethod"
                    label="Phương thức thanh toán mặc định"
                    placeholder="Ví dụ CASH"
                    disabled={isBusy}
                  />
                </div>
              </Section>

              <Section
                title="Trạng thái kết nối"
                description="Kiểm tra kết nối bằng cấu hình đã lưu hoặc dùng khóa API, Địa chỉ máy chủ API và số điện thoại vừa nhập."
                accent={<RefreshCw className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <ValueRow
                    label="Trạng thái kết nối"
                    value={
                      <CarrierConnectionBadge
                        status={integration?.connectionStatus ?? carrier.connectionStatus}
                        hasConfiguration={carrier.configEnabled != null}
                      />
                    }
                  />
                  <ValueRow
                    label="Lần kiểm tra gần nhất"
                    value={
                      integration?.lastHealthCheckAt || carrier.lastHealthCheckAt
                        ? formatDateTime(
                            integration?.lastHealthCheckAt ?? carrier.lastHealthCheckAt ?? '',
                          )
                        : 'Chưa kiểm tra'
                    }
                  />
                  <ValueRow
                    label="Lỗi ghi nhận"
                    value={
                      integration?.lastHealthCheckError ??
                      carrier.lastHealthCheckError ??
                      'Chưa ghi nhận lỗi'
                    }
                  />
                </div>

                <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <QuoteHealthIndicator
                      quoteReady={integration?.quoteReady}
                      quoteVerified={integration?.quoteVerified}
                      missingQuoteFields={integration?.missingQuoteFields}
                    />
                  </div>
                  <p className="mt-2 text-sm text-gray-700">{quoteHealth.helper}</p>
                  {missingQuoteFields.length ? (
                    <p className="mt-2 text-sm text-warning-800">
                      Trường báo giá còn thiếu: {formatMissingQuoteFields(missingQuoteFields)}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleTestConnection()}
                    isLoading={testAhamoveConnection.isPending}
                    disabled={!canManageIntegration}
                    leftIcon={<RefreshCw className="h-4 w-4" />}
                  >
                    Kiểm tra kết nối
                  </Button>
                  <p className="text-sm text-gray-500">
                    Nếu để trống, hệ thống dùng khóa đã lưu khi kiểm tra.
                  </p>
                </div>

                {testResult && <ResultPanel result={testResult} />}
              </Section>

              <Section
                title="Thiết lập nhận thông báo (Webhook)"
                description="Tạo mã xác thực đối tác và sao chép cấu hình cho AhaMove."
                accent={<Webhook className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <SecretState
                    label="Mã xác thực thông báo"
                    saved={integration?.hasWebhookSecret ?? carrier.hasWebhookSecret}
                    detail={integration?.maskedWebhookToken}
                  />
                  <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
                    Mã xác thực thông báo phải trùng với giá trị tại cổng đối tác AhaMove.
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void handleGenerateToken()}
                    isLoading={generateWebhookToken.isPending}
                    disabled={!canManageIntegration}
                  >
                    Tạo mã xác thực
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowSetupInstructions((current) => !current)}
                    disabled={!canManageIntegration}
                  >
                    {showSetupInstructions ? 'Ẩn hướng dẫn cấu hình' : 'Xem hướng dẫn cấu hình'}
                  </Button>
                </div>

                {showSetupInstructions && webhookSetupQuery.isLoading && (
                  <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-4 text-sm text-gray-600">
                    <Spinner size="sm" />
                    Đang tải hướng dẫn cấu hình nhận thông báo…
                  </div>
                )}

                {showSetupInstructions && webhookSetupQuery.isError && (
                  <IntegrationErrorAlert
                    title="Không tải được cấu hình nhận thông báo."
                    message={getAhamoveLoadMessage(webhookSetupQuery.error)}
                    onRetry={() => void webhookSetupQuery.refetch()}
                  />
                )}

                {showSetupInstructions && webhookSetupQuery.data && (
                  <div className="space-y-3">
                    <ValueRow
                      label="Địa chỉ nhận thông báo (Webhook)"
                      value={webhookSetupQuery.data.webhookUrl}
                      action={
                        <CopyValueButton
                          value={webhookSetupQuery.data.webhookUrl}
                          label="Sao chép URL"
                        />
                      }
                    />
                    <ValueRow label="Tiêu đề xác thực" value={webhookSetupQuery.data.authHeader} />
                    {webhookSetupQuery.data.authScheme && (
                      <ValueRow label="Kiểu xác thực" value={webhookSetupQuery.data.authScheme} />
                    )}
                    <ValueRow
                      label="Mã xác thực đã che"
                      value={webhookSetupQuery.data.maskedWebhookToken ?? 'Chưa lưu mã xác thực'}
                      action={
                        rawWebhookToken ? (
                          <CopyValueButton value={rawWebhookToken} label="Sao chép mã" />
                        ) : undefined
                      }
                    />

                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                        <ExternalLink className="h-4 w-4 text-gray-400" />
                        Các bước cấu hình
                      </div>
                      <ol className="mt-3 space-y-2 text-sm text-gray-600">
                        {webhookSetupQuery.data.instructions.map((instruction, index) => (
                          <li key={instruction} className="flex gap-3">
                            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-gray-700">
                              {index + 1}
                            </span>
                            <span>{instruction}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </Section>
            </div>
          </FormProvider>
        )}
      </Drawer>

      <Modal
        open={tokenModalOpen}
        onClose={() => setTokenModalOpen(false)}
        title="Đã tạo mã xác thực thông báo"
        description="Sao chép mã ngay. Hệ thống chỉ hiển thị giá trị đầy đủ một lần."
        size="lg"
        footer={
          <>
            {rawWebhookToken && <CopyValueButton value={rawWebhookToken} label="Sao chép mã" />}
            <Button onClick={() => setTokenModalOpen(false)}>Đóng</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-4 text-sm text-warning-800">
            Sau khi đóng hoặc tải lại trang, bạn chỉ có thể xem mã đã che.
          </div>

          <div className="rounded-xl border border-gray-200 px-4 py-4">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
              Mã xác thực đầy đủ
            </p>
            <p className="mt-2 break-all font-mono text-sm text-gray-900">{rawWebhookToken}</p>
          </div>

          {tokenResponse && (
            <div className="grid gap-3 md:grid-cols-2">
              <ValueRow
                label="Mã xác thực đã che"
                value={tokenResponse.maskedToken ?? 'Chưa có dữ liệu'}
              />
              <ValueRow
                label="Thời điểm tạo"
                value={formatDateTimeSeconds(tokenResponse.generatedAt)}
              />
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
