import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Drawer } from '@/shared/components/ui/Drawer';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { formatDateTime } from '@/shared/utils/formatDate';
import { warehouseService } from '../services/warehouseService';
import { useNavigate } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useInventoryExcelAccess } from '../hooks/useInventoryExcelAccess';
import { SoftDeleteState } from '@/shared/types/api.types';
import { useWarehouses } from '../hooks/useWarehouses';
import { WarehouseTable } from '../components/WarehouseTable';
import type { WarehouseListParams } from '../types/inventory.types';

const DEFAULT_FILTERS: WarehouseListParams = {
  status: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function WarehouseListPage() {
  const navigate = useNavigate();
  const { canWriteWarehouse } = useInventoryExcelAccess(true);
  const [filters, setFilters] = useTableFilters<WarehouseListParams>(DEFAULT_FILTERS);

  const [detailId, setDetailId] = useState<string>();
  const detail = useQuery({
    queryKey: ['warehouses', 'detail', detailId],
    queryFn: () => warehouseService.getById(detailId!),
    enabled: Boolean(detailId),
  });
  const warehouse = detail.data;
  const { data, isLoading, isError, refetch } = useWarehouses(filters);
  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <PageHeader
          title="Kho hàng"
        />

        <WarehouseTable
          data={data}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
          filters={filters}
          onFiltersChange={setFilters}
          canWrite={canWriteWarehouse}
          onDetail={(warehouse) => setDetailId(warehouse.id)}
          onEdit={(warehouse) => navigate(routes.warehouses.edit(warehouse.id))}
          onCreateNew={() => navigate(routes.warehouses.create)}
        />
      </div>
      <Drawer open={Boolean(detailId)} onClose={() => setDetailId(undefined)} title="Chi tiết kho">
        {detail.isPending ? <SkeletonDetail /> : detail.isError || !warehouse ? (
          <ErrorCard onRetry={() => void detail.refetch()} />
        ) : (
          <dl className="space-y-4 text-sm">
            <div><dt className="text-gray-500">Tên kho</dt><dd>{warehouse.name}</dd></div>
            <div><dt className="text-gray-500">Mã kho</dt><dd>{warehouse.code}</dd></div>
            <div><dt className="text-gray-500">Trạng thái</dt><dd>{warehouse.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'}</dd></div>
            <div><dt className="text-gray-500">Địa chỉ kho</dt><dd>{warehouse.location ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Địa chỉ lấy hàng</dt><dd>{warehouse.pickupAddress ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Địa chỉ ngắn</dt><dd>{warehouse.pickupShortAddress ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Liên hệ lấy hàng</dt><dd>{warehouse.pickupContactName ?? '—'} · {warehouse.pickupContactPhone ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Tọa độ lấy hàng</dt><dd>{warehouse.pickupLat !== null && warehouse.pickupLng !== null ? `${warehouse.pickupLat}, ${warehouse.pickupLng}` : 'Chưa có tọa độ'}</dd></div>
            <div><dt className="text-gray-500">Cập nhật lúc</dt><dd>{formatDateTime(warehouse.updatedAt)}</dd></div>
          </dl>
        )}
      </Drawer>
    </AdminLayout>
  );
}
