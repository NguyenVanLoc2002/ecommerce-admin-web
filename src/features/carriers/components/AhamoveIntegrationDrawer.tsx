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
        <Badge variant={saved ? 'success' : 'default'}>{saved ? 'Đã lưu' : 'Not saved'}</Badge>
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
            Resolved base URL
          </p>
          <p className="mt-1 break-all text-sm text-gray-800">
            {result.resolvedBaseUrl ?? 'Not resolved'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Resolved phone
          </p>
          <p className="mt-1 text-sm text-gray-800">{result.resolvedPhone ?? 'Not resolved'}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Quote readiness
          </p>
          <p className="mt-1 text-sm text-gray-800">
            {result.quoteReady === true
              ? 'Ready'
              : result.quoteReady === false
                ? 'Not ready'
                : 'Not reported'}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
            Quote verification
          </p>
          <p className="mt-1 text-sm text-gray-800">
            {result.quoteVerified === true
              ? 'Verified by live quote test'
              : result.quoteReady === true
                ? 'No quote verification in this response'
                : 'Not verified'}
          </p>
        </div>
      </div>
      {missingQuoteFields.length ? (
        <div className="mt-3 rounded-xl border border-warning-200 bg-white/70 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-warning-800">
            Missing quote fields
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
      return 'Unable to load AhaMove settings. Check whether this carrier has an AhaMove provider mapping, then retry.';
    }

    if (error.code.includes('FORBIDDEN') || error.code.includes('ACCESS_DENIED')) {
      return 'You do not have permission to manage integrations.';
    }

    return 'Backend failed to load provider configuration.';
  }

  return 'Backend failed to load provider configuration.';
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
    const names = { apiKey: 'Khóa API', secretKey: 'Khóa bí mật', webhookSecret: 'Khóa webhook' };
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
      toast.success('AhaMove configuration saved.');
    } catch (error) {
      if (error instanceof AppError) {
        if (error.fieldErrors?.length) {
          error.fieldErrors.forEach(({ field, message }) => {
            setError(field as Path<AhamoveIntegrationFormValues>, { message });
          });
          return;
        }

        setError('root.server', {
          message: getPhase3AdminErrorMessage(error, 'Failed to save AhaMove configuration.'),
        });
        return;
      }

      setError('root.server', { message: 'Failed to save AhaMove configuration.' });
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
      toast.success(result.success ? 'Connection test finished.' : 'Connection test failed.');
    } catch (error) {
      const message =
        error instanceof AppError
          ? getPhase3AdminErrorMessage(error, 'Failed to test the AhaMove connection.')
          : 'Failed to test the AhaMove connection.';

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
      toast.success('Webhook token generated.');
    } catch (error) {
      const message =
        error instanceof AppError
          ? getPhase3AdminErrorMessage(error, 'Failed to generate a webhook token.')
          : 'Failed to generate a webhook token.';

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
    if (isDirty && !window.confirm('Discard unsaved AhaMove configuration changes?')) return;
    onClose();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={requestClose}
        title={carrier ? `Cấu hình ${carrier.name}` : 'Configure AhaMove'}
        description="Provider credentials, pickup source, and shipment defaults are saved together. Secrets remain write-only."
        size="lg"
        inline={inline}
        footer={
          <>
            <Button variant="secondary" onClick={requestClose} disabled={isBusy}>
              Close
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
                  ? 'Saving provider settings…'
                  : isDirty
                    ? 'Unsaved changes. Save applies all editable configuration sections.'
                    : 'Configuration is saved.'}
              </p>

              {integrationQuery.isLoading && !integration ? (
                <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-4 text-sm text-gray-600">
                  <Spinner size="sm" />
                  Loading AhaMove integration settings...
                </div>
              ) : null}

              {integrationQuery.isError && !integration ? (
                <IntegrationErrorAlert
                  title="Unable to load AhaMove settings."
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
                    Catalog {carrier.status === 'ACTIVE' ? 'active' : 'inactive'}
                  </Badge>
                  <Badge variant={integration?.enabled ? 'success' : 'warning'} dot>
                    Config {integration?.enabled ? 'enabled' : 'disabled'}
                  </Badge>
                  <CarrierConnectionBadge
                    status={integration?.connectionStatus ?? carrier.connectionStatus}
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
                      Catalog status
                    </p>
                    <p className="mt-1 text-sm text-slate-100">
                      Controls whether staff can select this provider in the shipping catalog.
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-slate-400">
                      Config enabled
                    </p>
                    <p className="mt-1 text-sm text-slate-100">
                      Controls whether provider-backed shipment calls may use the saved AhaMove
                      config.
                    </p>
                  </div>
                </div>
              </div>

              <Section
                title="Thông tin xác thực"
                description="Secrets stay write-only. Leave any secret blank to keep the saved backend value."
                accent={<ShieldEllipsis className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <SecretState
                    label="API key"
                    saved={integration?.hasApiKey ?? carrier.hasApiKey}
                  />
                  <SecretState
                    label="Secret key"
                    saved={integration?.hasSecretKey ?? carrier.hasSecretKey}
                  />
                  <SecretState
                    label="Webhook secret"
                    saved={integration?.hasWebhookSecret ?? carrier.hasWebhookSecret}
                    detail={integration?.maskedWebhookToken}
                  />
                </div>

                <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                  Secret values are never returned by the backend. This form can only replace them.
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
                    label="Khóa webhook"
                    mode={modes.webhookSecret ?? 'keep'}
                    change={(mode) => setModes((prev) => ({ ...prev, webhookSecret: mode }))}
                    canClear={false}
                    disabled={!canWrite || isBusy}
                  />
                  <FormField
                    name="baseUrl"
                    label="Base URL"
                    placeholder="https://partner-apistg.ahamove.com"
                    disabled={isBusy}
                    hint="Use the exact AhaMove API base URL configured for this environment."
                  />
                </div>

                <Controller
                  control={form.control}
                  name="enabled"
                  render={({ field }) => (
                    <div className="flex items-center justify-between rounded-xl border border-gray-200 px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          Enable AhaMove shipments
                        </p>
                        <p className="mt-1 text-sm text-gray-500">
                          Disable this if the catalog entry should remain visible while
                          provider-backed calls stay off.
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
                description="Select the active warehouse that owns the pickup profile used for AhaMove quotes and shipments."
                accent={<ShieldCheck className="mt-1 h-4 w-4 text-gray-400" />}
              >
                {warehouseOptionsQuery.isError ? (
                  <IntegrationErrorAlert
                    title="Unable to load active warehouses."
                    message="Retry before selecting the managed pickup source."
                    onRetry={() => void warehouseOptionsQuery.refetch()}
                  />
                ) : (
                  <FormSelect
                    name="pickupWarehouseId"
                    label="Pickup warehouse"
                    placeholder={
                      warehouseOptionsQuery.isLoading
                        ? 'Loading warehouses...'
                        : 'Select an active warehouse'
                    }
                    options={pickupWarehouseOptions}
                    disabled={isBusy || warehouseOptionsQuery.isLoading}
                    hint="The warehouse must have address, contact name, contact phone, latitude, and longitude."
                  />
                )}
                {missingQuoteFields.includes('pickupWarehouse') ? (
                  <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-900">
                    The saved pickup warehouse is inactive, unavailable, or missing an address,
                    contact, or verified pin. AhaMove quotes and booking are unavailable.
                    {integration?.pickupWarehouseId && (
                      <>
                        {' '}
                        <a
                          className="font-medium underline"
                          href={routes.warehouses.edit(integration.pickupWarehouseId)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Review warehouse pickup
                        </a>
                      </>
                    )}
                  </div>
                ) : null}
              </Section>

              <Section
                title="Tài khoản AhaMove"
                description="Account details used for AhaMove authentication and connection checks."
                accent={<CircleAlert className="mt-1 h-4 w-4 text-warning-600" />}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    name="phone"
                    label="Account phone"
                    placeholder="84338710667"
                    disabled={isBusy}
                    hint="Provider account phone used when AhaMove mints a bearer token."
                  />
                  <FormField
                    name="brandName"
                    label="Brand name"
                    placeholder="Locen Studio"
                    disabled={isBusy}
                  />
                </div>
              </Section>

              <Section
                title="Mặc định vận chuyển"
                description="Defaults sent with AhaMove shipment and quote requests."
                accent={<CircleAlert className="mt-1 h-4 w-4 text-warning-600" />}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    name="defaultServiceCode"
                    label="Default service code"
                    placeholder="BIKE"
                    disabled={isBusy}
                    hint="Required when AhaMove shipments are enabled."
                  />
                  <FormField
                    name="defaultPaymentMethod"
                    label="Default payment method"
                    placeholder="CASH"
                    disabled={isBusy}
                  />
                </div>
              </Section>

              <Section
                title="Trạng thái kết nối"
                description="Run a safe token-mint test against the saved config, or include current edits for API key, base URL, and account phone."
                accent={<RefreshCw className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-3">
                  <ValueRow
                    label="Connection status"
                    value={
                      <CarrierConnectionBadge
                        status={integration?.connectionStatus ?? carrier.connectionStatus}
                      />
                    }
                  />
                  <ValueRow
                    label="Last health check"
                    value={
                      integration?.lastHealthCheckAt || carrier.lastHealthCheckAt
                        ? formatDateTime(
                            integration?.lastHealthCheckAt ?? carrier.lastHealthCheckAt ?? '',
                          )
                        : 'Not checked yet'
                    }
                  />
                  <ValueRow
                    label="Resolved error"
                    value={
                      integration?.lastHealthCheckError ??
                      carrier.lastHealthCheckError ??
                      'No recent error'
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
                      Missing quote fields: {formatMissingQuoteFields(missingQuoteFields)}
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
                    Test connection
                  </Button>
                  <p className="text-sm text-gray-500">
                    Blank secret fields keep using the current saved credentials for the test.
                  </p>
                </div>

                {testResult && <ResultPanel result={testResult} />}
              </Section>

              <Section
                title="Thiết lập webhook"
                description="Generate the partner token and copy the exact setup values the AhaMove portal expects."
                accent={<Webhook className="mt-1 h-4 w-4 text-gray-400" />}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <SecretState
                    label="Webhook token"
                    saved={integration?.hasWebhookSecret ?? carrier.hasWebhookSecret}
                    detail={integration?.maskedWebhookToken}
                  />
                  <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-800">
                    The webhook token must match the value configured in the AhaMove partner portal.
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
                    Generate token
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowSetupInstructions((current) => !current)}
                    disabled={!canManageIntegration}
                  >
                    {showSetupInstructions ? 'Hide setup instructions' : 'View setup instructions'}
                  </Button>
                </div>

                {showSetupInstructions && webhookSetupQuery.isLoading && (
                  <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-4 text-sm text-gray-600">
                    <Spinner size="sm" />
                    Loading webhook setup instructions...
                  </div>
                )}

                {showSetupInstructions && webhookSetupQuery.isError && (
                  <IntegrationErrorAlert
                    title="Unable to load webhook setup."
                    message={getAhamoveLoadMessage(webhookSetupQuery.error)}
                    onRetry={() => void webhookSetupQuery.refetch()}
                  />
                )}

                {showSetupInstructions && webhookSetupQuery.data && (
                  <div className="space-y-3">
                    <ValueRow
                      label="Webhook URL"
                      value={webhookSetupQuery.data.webhookUrl}
                      action={
                        <CopyValueButton
                          value={webhookSetupQuery.data.webhookUrl}
                          label="Copy URL"
                        />
                      }
                    />
                    <ValueRow label="Auth header" value={webhookSetupQuery.data.authHeader} />
                    {webhookSetupQuery.data.authScheme && (
                      <ValueRow label="Auth scheme" value={webhookSetupQuery.data.authScheme} />
                    )}
                    <ValueRow
                      label="Masked token"
                      value={webhookSetupQuery.data.maskedWebhookToken ?? 'No token saved'}
                      action={
                        rawWebhookToken ? (
                          <CopyValueButton value={rawWebhookToken} label="Copy token" />
                        ) : undefined
                      }
                    />

                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-4">
                      <div className="flex items-center gap-2 text-sm font-medium text-gray-800">
                        <ExternalLink className="h-4 w-4 text-gray-400" />
                        Setup checklist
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
        title="Webhook token generated"
        description="Copy this token now. The backend will not return the raw value again."
        size="lg"
        footer={
          <>
            {rawWebhookToken && <CopyValueButton value={rawWebhookToken} label="Copy token" />}
            <Button onClick={() => setTokenModalOpen(false)}>Close</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-warning-200 bg-warning-50 px-4 py-4 text-sm text-warning-800">
            The raw webhook token is shown exactly once in this modal. Close the drawer or refresh
            the page and only the masked version will remain.
          </div>

          <div className="rounded-xl border border-gray-200 px-4 py-4">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
              Raw token
            </p>
            <p className="mt-2 break-all font-mono text-sm text-gray-900">{rawWebhookToken}</p>
          </div>

          {tokenResponse && (
            <div className="grid gap-3 md:grid-cols-2">
              <ValueRow label="Masked token" value={tokenResponse.maskedToken ?? 'Not available'} />
              <ValueRow
                label="Generated at"
                value={formatDateTimeSeconds(tokenResponse.generatedAt)}
              />
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
