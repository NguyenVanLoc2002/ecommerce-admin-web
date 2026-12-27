import { useState } from 'react';
import { ArrowLeft, PackageCheck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { toast } from '@/shared/stores/uiStore';
import { formatEnumLabel } from '@/shared/utils/formatEnumLabel';
import { AhamoveIntegrationDrawer } from '../components/AhamoveIntegrationDrawer';
import { CarrierConfigModal } from '../components/CarrierConfigModal';
import { CarrierConnectionBadge } from '../components/CarrierConnectionBadge';
import { CarrierOverview } from '../components/CarrierOverview';
import { useCarrier } from '../hooks/useCarrier';
import { useUpdateCarrierConfig } from '../hooks/useUpdateCarrierConfig';
import type { CarrierConfigFormValues } from '../schemas/carrierConfigSchema';

export function ShippingProviderDetailPage() {
  const { providerId } = useParams<{ providerId: string }>();
  const [editing, setEditing] = useState<string>();
  const navigate = useNavigate();
  const carrierId = providerId ?? '';
  const carrierQuery = useCarrier(carrierId);
  const updateCarrierConfig = useUpdateCarrierConfig();

  useBreadcrumbLabel(
    routes.integrations.shippingProviders.detail(carrierId),
    carrierQuery.data?.name,
  );

  const handleSubmitConfig = async (values: CarrierConfigFormValues) => {
    if (!carrierQuery.data) {
      return;
    }

    await updateCarrierConfig.mutateAsync({
      id: carrierQuery.data.id,
      body: values,
    });
    toast.success('Đã lưu cấu hình đối tác.');
    setEditing(undefined);
  };

  if (carrierQuery.isLoading && !carrierQuery.data) {
    return (
      <AdminLayout>
        <div className="p-6">
          <SkeletonDetail />
        </div>
      </AdminLayout>
    );
  }

  if (carrierQuery.isError) {
    return (
      <AdminLayout>
        <div className="p-6">
          <ErrorCard
            message="Không tải được thông tin tích hợp của đối tác vận chuyển."
            onRetry={() => void carrierQuery.refetch()}
          />
        </div>
      </AdminLayout>
    );
  }

  if (!carrierQuery.data) {
    return (
      <AdminLayout>
        <div className="p-6">
          <EmptyState
            icon={<PackageCheck className="h-10 w-10" />}
            title="Không tìm thấy đối tác vận chuyển"
            message="Đối tác này có thể đã bị gỡ hoặc đường dẫn đã thay đổi."
            action={{
              label: 'Quay lại danh sách đối tác vận chuyển',
              onClick: () => navigate(routes.integrations.shippingProviders.list),
            }}
          />
        </div>
      </AdminLayout>
    );
  }

  const carrier = carrierQuery.data;

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => navigate(routes.integrations.shippingProviders.list)}
            aria-label="Quay lại danh sách đối tác vận chuyển"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <PageHeader
            title={carrier.name}
            description={`Mã đối tác ${carrier.code}`}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{formatEnumLabel(carrier.providerType)}</Badge>
                <Badge variant={carrier.status === 'ACTIVE' ? 'success' : 'default'}>
                  {carrier.status === 'ACTIVE'
                    ? 'Danh mục đang hoạt động'
                    : 'Danh mục ngừng hoạt động'}
                </Badge>
                <Badge variant={carrier.configEnabled ? 'success' : 'default'}>
                  {carrier.configEnabled == null
                    ? 'Chưa thiết lập'
                    : carrier.configEnabled ? 'Cấu hình đang bật' : 'Cấu hình đang tắt'}
                </Badge>
                <CarrierConnectionBadge
                  status={carrier.connectionStatus}
                  hasConfiguration={carrier.configEnabled != null}
                />
              </div>
            }
          />
        </div>

        <Button onClick={() => setEditing(carrier.id)}>Mở cấu hình</Button>
        <CarrierOverview carrier={carrier} />
        {carrier.providerType === 'AHAMOVE' ? (
          <AhamoveIntegrationDrawer
            open={editing === carrier.id}
            onClose={() => setEditing(undefined)}
            carrier={carrier}
          />
        ) : (
          <CarrierConfigModal
            open={editing === carrier.id}
            onClose={() => setEditing(undefined)}
            carrier={carrier}
            isSubmitting={updateCarrierConfig.isPending}
            onSubmit={handleSubmitConfig}
          />
        )}
      </div>
    </AdminLayout>
  );
}
