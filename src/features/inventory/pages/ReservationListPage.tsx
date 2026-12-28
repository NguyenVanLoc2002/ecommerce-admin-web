import { useEffect } from 'react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { AppError } from '@/shared/types/api.types';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
import { useInventoryExcelAccess } from '../hooks/useInventoryExcelAccess';
import { useReservationAccess } from '../hooks/useReservationAccess';
import { useReservations } from '../hooks/useReservations';
import { useWarehouseOptions } from '../hooks/useWarehouseOptions';
import { ReservationTable } from '../components/ReservationTable';
import type { ReservationParams } from '../types/inventory.types';

const DEFAULT_FILTERS: ReservationParams = {
  page: 0,
  size: 20,
  sort: 'createdAt,desc',
  orderId: undefined,
  variantId: undefined,
  warehouseId: undefined,
  status: undefined,
};

export function ReservationListPage() {
  const [filters, setFilters, resetFilters] = useTableFilters<ReservationParams>(DEFAULT_FILTERS);
  const {
    actor,
    data: access,
    isFetching: checkingAccess,
    isError: accessError,
    refetch: recheckAccess,
  } = useReservationAccess();
  const canRead = Boolean(access && !accessError);
  const { canReadInventory, canReadProducts } = useInventoryExcelAccess(canRead);
  const reservations = useReservations(filters, actor, accessError ? null : (access ?? null));
  const { data: warehouseData } = useWarehouseOptions(canRead);
  const denied = reservations.data === null;

  useEffect(() => {
    if (denied) void recheckAccess();
  }, [denied, recheckAccess]);

  const warehouseNames = new Map(warehouseData?.map(({ id, name }) => [String(id), name]));
  const warehouses =
    access?.warehouseIds.map((id) => ({ id, name: warehouseNames.get(id) ?? id })) ?? [];
  const errorCode = reservations.error instanceof AppError ? reservations.error.code : undefined;
  const errorMessage = denied
    ? 'Bạn không có quyền xem hàng giữ chỗ tại kho đã chọn.'
    : errorCode === 'BAD_REQUEST'
      ? 'Bộ lọc hoặc trang không hợp lệ. Kiểm tra ID và trạng thái hoặc đặt lại bộ lọc.'
      : reservations.error
        ? 'Không thể tải dữ liệu hàng giữ chỗ. Vui lòng thử lại.'
        : undefined;

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <PageHeader
          title="Hàng giữ chỗ"
        />

        {checkingAccess ? (
          <div role="status" aria-label="Đang kiểm tra quyền xem hàng giữ chỗ">
            <SkeletonTable rows={8} />
          </div>
        ) : accessError ? (
          <ErrorCard
            message="Không thể xác minh quyền xem hàng giữ chỗ."
            onRetry={() => void recheckAccess()}
          />
        ) : !canRead ? (
          <ErrorCard message="Bạn không có quyền xem hàng giữ chỗ." />
        ) : (
          <ReservationTable
            data={reservations.data ?? undefined}
            isLoading={reservations.isFetching}
            errorMessage={errorMessage}
            onRetry={
              denied || errorCode === 'BAD_REQUEST' ? undefined : () => void reservations.refetch()
            }
            onReset={resetFilters}
            filters={filters}
            onFiltersChange={setFilters}
            warehouses={warehouses}
            actor={actor}
            canReadInventory={canReadInventory}
            canReadProducts={canReadProducts}
            allowUnknownWarehouse={access?.global ?? false}
          />
        )}
      </div>
    </AdminLayout>
  );
}
