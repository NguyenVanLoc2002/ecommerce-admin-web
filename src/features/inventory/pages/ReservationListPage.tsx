import { useEffect } from 'react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { SkeletonTable } from '@/shared/components/feedback/Skeleton';
import { AppError } from '@/shared/types/api.types';
import { useTableFilters } from '@/shared/hooks/useTableFilters';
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
    ? 'You do not have permission to view reservations for the selected warehouse.'
    : errorCode === 'BAD_REQUEST'
      ? 'Invalid reservation filters or page. Check the IDs and status, or clear the filters.'
      : reservations.error
        ? 'Unable to load reservations. Please try again.'
        : undefined;

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <PageHeader
          title="Reservations"
          description="View stock reservations and their current status."
        />

        {checkingAccess ? (
          <div role="status" aria-label="Checking reservation access">
            <SkeletonTable rows={8} />
          </div>
        ) : accessError ? (
          <ErrorCard
            message="Unable to verify reservation access."
            onRetry={() => void recheckAccess()}
          />
        ) : !canRead ? (
          <ErrorCard message="You do not have permission to view reservations." />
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
            allowUnknownWarehouse={access?.global ?? false}
          />
        )}
      </div>
    </AdminLayout>
  );
}
