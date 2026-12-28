import { paymentEnvironmentLabel } from '../utils/paymentIntegrationForm';
import { ChevronRight, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { IntegrationErrorAlert } from '@/shared/components/integrations/IntegrationErrorAlert';
import { IntegrationSummaryCards } from '@/shared/components/integrations/IntegrationSummaryCards';
import { useMomoPaymentIntegration } from '../hooks/useMomoPaymentIntegration';
import { usePaypalPaymentIntegration } from '../hooks/usePaypalPaymentIntegration';
import type { MomoPaymentIntegration, PaypalPaymentIntegration } from '../types/payment.types';

type PaymentProviderSummary = {
  providerCode: 'momo' | 'paypal';
  providerName: string;
  environment: string;
  enabled: boolean;
  secretsSaved: string;
  webhookReady: boolean;
  healthLabel: string;
  healthVariant: 'success' | 'warning' | 'default';
  lastHealthCheck: string;
};

function buildMomoSummary(integration: MomoPaymentIntegration): PaymentProviderSummary {
  const requiredFieldsReady = Boolean(
    integration.hasPartnerCode &&
    integration.hasAccessKey &&
    integration.hasSecretKey &&
    integration.createUrl &&
    integration.redirectUrl &&
    integration.ipnUrl,
  );
  const secretsSaved =
    Number(integration.hasPartnerCode) +
    Number(integration.hasAccessKey) +
    Number(integration.hasSecretKey);

  return {
    providerCode: 'momo',
    providerName: 'MoMo',
    environment: paymentEnvironmentLabel(integration.environment),
    enabled: integration.enabled,
    secretsSaved: `${secretsSaved} / 3`,
    webhookReady: Boolean(integration.ipnUrl),
    healthLabel: !integration.enabled
      ? 'Đang tắt'
      : requiredFieldsReady
        ? 'Đã cấu hình'
        : 'Cần bổ sung cấu hình',
    healthVariant: !integration.enabled ? 'default' : requiredFieldsReady ? 'success' : 'warning',
    lastHealthCheck: 'Chưa có dữ liệu',
  };
}

function buildPaypalSummary(integration: PaypalPaymentIntegration): PaymentProviderSummary {
  const requiredFieldsReady = Boolean(
    integration.hasClientId &&
    integration.hasClientSecret &&
    integration.baseUrl &&
    integration.returnUrl &&
    integration.cancelUrl,
  );
  const secretsSaved = Number(integration.hasClientId) + Number(integration.hasClientSecret);

  return {
    providerCode: 'paypal',
    providerName: 'PayPal',
    environment: paymentEnvironmentLabel(integration.environment),
    enabled: integration.enabled,
    secretsSaved: `${secretsSaved} / 2`,
    webhookReady: Boolean(integration.webhookId),
    healthLabel: !integration.enabled
      ? 'Đang tắt'
      : requiredFieldsReady
        ? 'Đã cấu hình'
        : 'Cần bổ sung cấu hình',
    healthVariant: !integration.enabled ? 'default' : requiredFieldsReady ? 'success' : 'warning',
    lastHealthCheck: 'Chưa có dữ liệu',
  };
}

function SummaryTable({
  providers,
  onManage,
}: {
  providers: PaymentProviderSummary[];
  onManage: (providerCode: PaymentProviderSummary['providerCode']) => void;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr className="whitespace-nowrap text-left text-xs font-medium uppercase tracking-[0.08em] text-gray-500">
              <th className="px-4 py-3">Đối tác</th>
              <th className="px-4 py-3">Môi trường</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Thông tin đã lưu</th>
              <th className="px-4 py-3">Thông báo tự động (Webhook/IPN)</th>
              <th className="px-4 py-3">Cấu hình</th>
              <th className="px-4 py-3">Lần kiểm tra kết nối gần nhất</th>
              <th className="px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {providers.map((provider) => (
              <tr key={provider.providerCode}>
                <td className="px-4 py-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{provider.providerName}</p>
                    <p className="mt-1 text-xs font-mono text-gray-500">{provider.providerCode}</p>
                  </div>
                </td>
                <td className="px-4 py-4 max-w-48 text-sm text-gray-600 [overflow-wrap:anywhere]">
                  {provider.environment}
                </td>
                <td className="px-4 py-4">
                  <Badge variant={provider.enabled ? 'success' : 'default'}>
                    {provider.enabled ? 'Đang bật' : 'Đang tắt'}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-4 py-4 text-sm text-gray-600">
                  {provider.secretsSaved}
                </td>
                <td className="px-4 py-4 text-sm text-gray-600">
                  {provider.webhookReady ? 'Đã cấu hình' : 'Chưa cấu hình'}
                </td>
                <td className="px-4 py-4">
                  <Badge variant={provider.healthVariant}>{provider.healthLabel}</Badge>
                </td>
                <td className="px-4 py-4 text-sm text-gray-500">{provider.lastHealthCheck}</td>
                <td className="px-4 py-4 text-right">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onManage(provider.providerCode)}
                    rightIcon={<ChevronRight className="h-4 w-4" />}
                  >
                    Quản lý
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PaymentProviderListPage() {
  const navigate = useNavigate();
  const momoQuery = useMomoPaymentIntegration();
  const paypalQuery = usePaypalPaymentIntegration();

  const isLoading =
    (momoQuery.isLoading && !momoQuery.data) || (paypalQuery.isLoading && !paypalQuery.data);
  const hasError = momoQuery.isError || paypalQuery.isError;

  const providers = [
    ...(momoQuery.isSuccess ? [buildMomoSummary(momoQuery.data)] : []),
    ...(paypalQuery.isSuccess ? [buildPaypalSummary(paypalQuery.data)] : []),
  ];

  const configuredProviders = providers.filter(
    (provider) => provider.healthVariant === 'success',
  ).length;
  const enabledProviders = providers.filter((provider) => provider.enabled).length;
  const webhookReadyProviders = providers.filter((provider) => provider.webhookReady).length;

  return (
    <AdminLayout>
      <div className="space-y-4 sm:space-y-6 sm:p-6">
        <PageHeader
          title="Đối tác thanh toán"
          description="Quản lý thông tin xác thực, cấu hình thanh toán, thông báo thanh toán tự động của đối tác."
        />

        {providers.length > 0 && !hasError && !isLoading && (
          <IntegrationSummaryCards
            items={[
              {
                label: 'Đối tác',
                value: String(providers.length),
                hint: 'Hiện hỗ trợ MoMo và PayPal.',
              },
              {
                label: 'Đang bật',
                value: String(enabledProviders),
                hint: 'Khách có thể sử dụng các đối tác đang bật khi thanh toán.',
              },
              {
                label: 'Đủ cấu hình',
                value: String(configuredProviders),
                hint: 'Đã có thông tin xác thực và các trường phản hồi bắt buộc.',
              },
              {
                label: 'Đã thiết lập nhận thông báo',
                value: String(webhookReadyProviders),
                hint: 'Dựa trên cấu hình đã lưu, không phải kết quả kiểm tra kết nối.',
              },
            ]}
          />
        )}

        {momoQuery.isError && (
          <IntegrationErrorAlert
            title="Không tải được cấu hình MoMo."
            message="Thử tải lại riêng MoMo."
            retryLabel="Thử lại"
            onRetry={() => void momoQuery.refetch()}
          />
        )}
        {paypalQuery.isError && (
          <IntegrationErrorAlert
            title="Không tải được cấu hình PayPal."
            message="Thử tải lại riêng PayPal."
            retryLabel="Thử lại"
            onRetry={() => void paypalQuery.refetch()}
          />
        )}
        {isLoading && <SkeletonTable rows={1} />}
        {providers.length === 0 ? (
          hasError || isLoading ? null : (
            <EmptyState
              icon={<CreditCard className="h-10 w-10" />}
              title="Chưa có đối tác thanh toán."
              message="Thiết lập đối tác trước khi dùng phương thức thanh toán qua đối tác."
            />
          )
        ) : (
          <SummaryTable
            providers={providers}
            onManage={(providerCode) =>
              navigate(routes.integrations.paymentProviders.detail(providerCode))
            }
          />
        )}
      </div>
    </AdminLayout>
  );
}
