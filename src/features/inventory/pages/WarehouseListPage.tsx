import { useQuery } from '@tanstack/react-query';
import { Drawer } from '@/shared/components/ui/Drawer';
import { SkeletonDetail } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { formatDateTime } from '@/shared/utils/formatDate';
import { warehouseService } from '../services/warehouseService';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useInventoryExcelAccess } from '../hooks/useInventoryExcelAccess';
import { SoftDeleteState } from '@/shared/types/api.types';
import { useWarehouses } from '../hooks/useWarehouses';
import { WarehouseTable, type WarehouseViewFilters } from '../components/WarehouseTable';
import { warehouseStatusLabel } from '../utils/warehouseStatus';

const DEFAULT_FILTERS: WarehouseViewFilters = {
  page: 0,
  size: 20,
  sort: 'name,asc',
  keyword: undefined,
  status: undefined,
  deletedState: SoftDeleteState.ACTIVE,
};

export function WarehouseListPage() {
  const navigate = useNavigate();
  const { canWriteWarehouse } = useInventoryExcelAccess(true);
  const [filters, setFilters] = useTableFilters(DEFAULT_FILTERS);
  const [searchParams, setSearchParams] = useSearchParams();
  const detailId = searchParams.get('warehouseId') ?? undefined;
  const setDetailId = (id?: string) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    if (id) next.set('warehouseId', id);
    else next.delete('warehouseId');
    return next;
  }, { replace: true });

  const { data, isLoading, isError, refetch } = useWarehouses({
    status: filters.status,
    deletedState: filters.deletedState,
  });
  const deletedSnapshot = data?.find(({ id, isDeleted }) => id === detailId && isDeleted);

  const detail = useQuery({
    queryKey: ['warehouses', 'detail', detailId],
    queryFn: () => warehouseService.getById(detailId!),
    enabled: Boolean(detailId && !isLoading && !deletedSnapshot),
  });
  const warehouse = deletedSnapshot ?? detail.data;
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
        {!warehouse && (isLoading || detail.isPending) ? <SkeletonDetail /> : !warehouse || (!deletedSnapshot && detail.isError) ? (
          <ErrorCard message="Không thể tải chi tiết kho." onRetry={() => void detail.refetch()} />
        ) : (
          <div className="space-y-6 text-sm">
            <section aria-labelledby="warehouse-overview" className="space-y-3">
              <h3 id="warehouse-overview" className="font-semibold text-gray-900">Thông tin kho</h3>
              <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <div><dt className="text-gray-500">Tên kho</dt><dd className="break-words font-medium">{warehouse.name}</dd></div>
                <div><dt className="text-gray-500">Mã kho</dt><dd className="break-all font-mono">{warehouse.code}</dd></div>
                <div><dt className="text-gray-500">Trạng thái hoạt động</dt><dd>{warehouseStatusLabel(warehouse.status)}</dd></div>
                <div><dt className="text-gray-500">Bản ghi</dt><dd>{warehouse.isDeleted ? 'Đã xóa' : warehouse.isDeleted === false ? 'Chưa xóa' : '—'}</dd></div>
                <div className="sm:col-span-2"><dt className="text-gray-500">Địa chỉ kho</dt><dd className="break-words">{warehouse.location ?? '—'}</dd></div>
                <div className="sm:col-span-2"><dt className="text-gray-500">Cập nhật lúc</dt><dd>{formatDateTime(warehouse.updatedAt)}</dd></div>
              </dl>
            </section>
            <section aria-labelledby="warehouse-pickup" className="space-y-3 rounded-lg border border-line bg-gray-50 p-4">
              <h3 id="warehouse-pickup" className="font-semibold text-gray-900">Thông tin lấy hàng</h3>
              <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><dt className="text-gray-500">Địa chỉ lấy hàng</dt><dd className="break-words">{warehouse.pickupAddress ?? '—'}</dd></div>
                <div className="sm:col-span-2"><dt className="text-gray-500">Địa chỉ ngắn</dt><dd className="break-words">{warehouse.pickupShortAddress ?? '—'}</dd></div>
                <div><dt className="text-gray-500">Người liên hệ</dt><dd className="break-words">{warehouse.pickupContactName ?? '—'}</dd></div>
                <div><dt className="text-gray-500">Điện thoại</dt><dd className="break-all">{warehouse.pickupContactPhone ?? '—'}</dd></div>
                <div className="sm:col-span-2"><dt className="text-gray-500">Tọa độ lấy hàng</dt><dd className="tabular-nums">{warehouse.pickupLat !== null && warehouse.pickupLng !== null ? `${warehouse.pickupLat}, ${warehouse.pickupLng}` : 'Chưa có tọa độ'}</dd></div>
              </dl>
            </section>
          </div>
        )}
      </Drawer>
    </AdminLayout>
  );
}
