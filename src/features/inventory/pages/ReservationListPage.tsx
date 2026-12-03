import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { AppError } from '@/shared/types/api.types';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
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

  const { data, isLoading, error, refetch } = useReservations(filters);
  const { data: warehouseData } = useWarehouseOptions();

  const invalidQuery = error instanceof AppError && error.code === 'BAD_REQUEST';
  const errorMessage = invalidQuery
    ? 'Invalid reservation filters or page. Check the IDs and status, or clear the filters.'
    : error
      ? 'Unable to load reservations. Please try again.'
      : undefined;

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <PageHeader
          title="Reservations"
          description="View stock reservations and their current status."
        />

        <ReservationTable
          data={data}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onRetry={invalidQuery ? undefined : () => void refetch()}
          onReset={resetFilters}
          filters={filters}
          onFiltersChange={setFilters}
          warehouses={warehouseData ?? []}
        />
      </div>
    </AdminLayout>
  );
}
